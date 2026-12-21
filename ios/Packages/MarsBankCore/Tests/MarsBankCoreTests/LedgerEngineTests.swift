import Foundation
@testable import MarsBankCore
import XCTest

final class LedgerEngineTests: XCTestCase {
    private let fixedDate = SolClock.parseISO8601("2026-08-25T12:00:00.000Z")!

    func testOwnAccountTransferUpdatesBothSidesAndPostsPairedMovements() {
        let seed = SeedResidents.snapshot(for: SeedResidents.cameron)
        let command = TransferCommand(
            from: "acc-everyday",
            to: "acc-reserve",
            amount: TokenAmount(10_000),
            description: "Cargo buffer"
        )
        let result = LedgerEngine.applyTransfer(snapshot: seed, command: command, now: fixedDate)
        guard case .ok(let updated) = result else {
            return XCTFail("Expected ok, got \(result)")
        }

        XCTAssertEqual(updated.revision, seed.revision + 1)
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: updated)!),
            TokenAmount(1_000_174_220)
        )
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-reserve", in: updated)!),
            TokenAmount(2_001_850_000)
        )
        XCTAssertEqual(updated.transactions.count, seed.transactions.count + 2)
        XCTAssertEqual(updated.transactions[0].direction, .debit)
        XCTAssertEqual(updated.transactions[0].description, "Cargo buffer")
        XCTAssertEqual(updated.transactions[1].direction, .credit)
        XCTAssertEqual(updated.transactions[1].counterpartyAccountId, "acc-everyday")
    }

    func testOwnAccountValidationAndOverpaymentGuard() {
        let seed = SeedResidents.snapshot(for: SeedResidents.cameron)

        XCTAssertEqual(
            LedgerEngine.applyTransfer(
                snapshot: seed,
                command: TransferCommand(from: "acc-everyday", to: "acc-everyday", amount: TokenAmount(100), description: "")
            ),
            .failure(.sameAccount)
        )
        XCTAssertEqual(
            LedgerEngine.applyTransfer(
                snapshot: seed,
                command: TransferCommand(from: "acc-everyday", to: "acc-reserve", amount: .zero, description: "")
            ),
            .failure(.amountNotPositive)
        )
        XCTAssertEqual(
            LedgerEngine.applyTransfer(
                snapshot: seed,
                command: TransferCommand(from: "acc-habitat-loan", to: "acc-everyday", amount: TokenAmount(100), description: "")
            ),
            .failure(.loanNotSource)
        )
        // Credit owed for Cameron is 82,640 MT — paying 90,000 MT must fail with `.overpayment` (avoids MARS-23).
        XCTAssertEqual(
            LedgerEngine.applyTransfer(
                snapshot: seed,
                command: TransferCommand(from: "acc-everyday", to: "acc-credit", amount: TokenAmount(90_000), description: "")
            ),
            .failure(.overpayment)
        )
        // Paying exact 82,640 MT succeeds and clears credit owed to 0.
        let exactPay = LedgerEngine.applyTransfer(
            snapshot: seed,
            command: TransferCommand(from: "acc-everyday", to: "acc-credit", amount: TokenAmount(82_640), description: "Clear card")
        )
        guard case .ok(let cleared) = exactPay,
              case .credit(let cardAccount) = LedgerEngine.account(id: "acc-credit", in: cleared)
        else {
            return XCTFail("Expected exact credit settlement to succeed")
        }
        XCTAssertEqual(cardAccount.owed, .zero)
        XCTAssertEqual(LedgerEngine.creditUtilisation(for: cardAccount).basisPoints, 0)
    }

    func testPayIdStepUpSolCapAndOutboundOnlyCounting() {
        var cameron = SeedResidents.snapshot(for: SeedResidents.cameron)
        let benPayee = ResolvedPayId(
            scheme: .payid,
            id: "ben@marsbank.mars",
            displayName: "Ben",
            institution: "Mars Bank"
        )

        // Incoming 200,000 MT PayID credit today must NOT consume outbound 250,000 MT sol cap (avoids MARS-26).
        cameron = LedgerEngine.applyIncomingResidentTransfer(
            snapshot: cameron,
            amount: TokenAmount(200_000),
            description: "Incoming split",
            requestId: "req-in-1",
            senderEmail: "ben@marsbank.mars",
            senderName: "Ben",
            now: fixedDate
        )
        XCTAssertEqual(LedgerEngine.sentThisSol(in: cameron, now: fixedDate), .zero)
        XCTAssertEqual(LedgerEngine.solSendRemaining(in: cameron, now: fixedDate), TokenAmount(250_000))

        // 60,000 MT requires step-up confirmation.
        let unconfirmed = LedgerEngine.applyPayIdTransfer(
            snapshot: cameron,
            command: PayIdTransferCommand(
                from: "acc-everyday",
                amount: TokenAmount(60_000),
                description: "Rover deposit",
                payee: benPayee,
                stepUpConfirmed: false
            ),
            now: fixedDate
        )
        XCTAssertEqual(unconfirmed, .failure(.stepUpRequired))

        // Confirmed 60,000 MT succeeds and consumes 60,000 MT of today's cap.
        let confirmed = LedgerEngine.applyPayIdTransfer(
            snapshot: cameron,
            command: PayIdTransferCommand(
                from: "acc-everyday",
                amount: TokenAmount(60_000),
                description: "Rover deposit",
                payee: benPayee,
                stepUpConfirmed: true
            ),
            now: fixedDate
        )
        guard case .ok(let afterFirst) = confirmed else {
            return XCTFail("Expected confirmed PayID transfer to succeed")
        }
        XCTAssertEqual(LedgerEngine.sentThisSol(in: afterFirst, now: fixedDate), TokenAmount(60_000))
        XCTAssertEqual(LedgerEngine.solSendRemaining(in: afterFirst, now: fixedDate), TokenAmount(190_000))

        // Sending another 200,000 MT same sol exceeds remaining 190,000 MT -> .solLimit.
        let overLimit = LedgerEngine.applyPayIdTransfer(
            snapshot: afterFirst,
            command: PayIdTransferCommand(
                from: "acc-everyday",
                amount: TokenAmount(200_000),
                description: "Second send",
                payee: benPayee,
                stepUpConfirmed: true
            ),
            now: fixedDate
        )
        XCTAssertEqual(overLimit, .failure(.solLimit))
    }

    func testSharedResidentTransferCreditsRecipientSolAccount() {
        let cameron = SeedResidents.snapshot(for: SeedResidents.cameron)
        let ben = SeedResidents.snapshot(for: SeedResidents.resident(forSlug: "ben")!)
        let command = PayIdTransferCommand(
            from: "acc-everyday",
            amount: TokenAmount(12_500),
            description: "Arc Canteen",
            payee: ResolvedPayId(scheme: .payid, id: "ben@marsbank.mars", displayName: "Ben", institution: "Mars Bank")
        )

        let shared = LedgerEngine.applySharedPayIdTransfer(
            sender: cameron,
            senderSlug: "cameron",
            recipient: ben,
            recipientSlug: "ben",
            command: command,
            requestId: "req-shared-1",
            now: fixedDate
        )

        guard case .ok(let outcome) = shared, let updatedBen = outcome.recipient else {
            return XCTFail("Expected shared resident transfer to credit recipient")
        }
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: updatedBen)!),
            TokenAmount(1_000_312_750 + 12_500)
        )
        XCTAssertTrue(updatedBen.transactions.first?.isPayIdCredit == true)
    }

    func testDepositAvailableTotalExcludesUnusedCreditAndLoan() {
        let cameron = SeedResidents.snapshot(for: SeedResidents.cameron)
        let depositOnly = LedgerEngine.depositAvailableTotal(accounts: cameron.accounts)
        let creditAvail = LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-credit", in: cameron)!)
        XCTAssertEqual(creditAvail, TokenAmount(50_000_000 - 82_640))
        XCTAssertEqual(depositOnly, TokenAmount(4_002_644_620))
    }
}
