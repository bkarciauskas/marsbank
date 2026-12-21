import Foundation
@testable import MarsBankCore
import XCTest

final class LocalBankDataSourceTests: XCTestCase {
    private var suiteName: String!

    override func setUp() {
        super.setUp()
        suiteName = "marsbank.tests.\(UUID().uuidString)"
    }

    override func tearDown() {
        if let suiteName {
            UserDefaults(suiteName: suiteName)?.removePersistentDomain(forName: suiteName)
        }
        suiteName = nil
        super.tearDown()
    }

    func testCrossResidentPayIdTransferPersistsAndResetsCleanly() async throws {
        let fixedNow = SolClock.parseISO8601("2026-08-25T15:00:00.000Z")!
        let store = LocalBankDataSource(suiteName: suiteName, nowProvider: { fixedNow })

        let sendCommand = PayIdTransferCommand(
            from: "acc-everyday",
            amount: TokenAmount(25_000),
            description: "Shared rover charter",
            payee: ResolvedPayId(scheme: .payid, id: "ben@marsbank.mars", displayName: "Ben", institution: "Mars Bank")
        )
        let firstResult = await store.sendPayId(sendCommand, requestId: "idem-req-001")
        guard case .ok(let cameronAfter) = firstResult else {
            return XCTFail("Expected PayID send to succeed")
        }
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: cameronAfter)!),
            TokenAmount(1_000_184_220 - 25_000)
        )

        // Duplicate requestId must be idempotent (no double debit).
        let replay = await store.sendPayId(sendCommand, requestId: "idem-req-001")
        XCTAssertEqual(replay, firstResult)

        // Reload from UserDefaults in a fresh instance and verify Ben received the 25,000 MT credit.
        let reloaded = LocalBankDataSource(suiteName: suiteName, nowProvider: { fixedNow })
        let benSnapshot = try await reloaded.switchResident(slug: "ben")
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: benSnapshot)!),
            TokenAmount(1_000_312_750 + 25_000)
        )

        // Reset restores all six registers cleanly.
        let resetBen = try await reloaded.resetAllRegisters()
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: resetBen)!),
            TokenAmount(1_000_312_750)
        )
        let resetCameron = await reloaded.snapshot(forSlug: "cameron")
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: resetCameron)!),
            TokenAmount(1_000_184_220)
        )
    }

    func testPaymentRequestCreateAndApproveAcrossResidents() async throws {
        let fixedNow = SolClock.parseISO8601("2026-08-25T16:00:00.000Z")!
        let store = LocalBankDataSource(suiteName: suiteName, nowProvider: { fixedNow })

        // Cameron requests 4,000 MT from Aaron.
        let createResult = await store.createPaymentRequest(
            CreatePaymentRequestCommand(target: "@aaron", amount: TokenAmount(4_000), description: "Canteen trays")
        )
        guard case .ok(_, let request) = createResult else {
            return XCTFail("Expected payment request creation to succeed")
        }
        XCTAssertEqual(request.status, .open)
        XCTAssertEqual(request.payerSlug, "aaron")

        // Switch to Aaron and approve the request.
        _ = try await store.switchResident(slug: "aaron")
        let approveResult = await store.approvePaymentRequest(
            ApprovePaymentRequestCommand(paymentRequestId: request.id, from: "acc-everyday")
        )
        guard case .ok(let aaronAfter, let paidRequest) = approveResult else {
            return XCTFail("Expected approval to succeed")
        }
        XCTAssertEqual(paidRequest.status, .paid)
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: aaronAfter)!),
            TokenAmount(1_000_096_410 - 4_000)
        )

        let cameronAfter = await store.snapshot(forSlug: "cameron")
        XCTAssertEqual(
            LedgerEngine.availableBalance(for: LedgerEngine.account(id: "acc-everyday", in: cameronAfter)!),
            TokenAmount(1_000_184_220 + 4_000)
        )
    }

    func testCardStatusAndControlsUpdatePersist() async throws {
        let store = LocalBankDataSource(suiteName: suiteName)
        let frozen = try await store.updateCardStatus(cardId: "card-everyday", status: .frozen)
        XCTAssertEqual(frozen.cards.first { $0.id == "card-everyday" }?.status, .frozen)

        let controls = CardControls(
            airlockTapEnabled: false,
            remoteMerchantsEnabled: true,
            orbitalOnlineEnabled: false,
            solSpendCap: TokenAmount(50_000)
        )
        let updated = await store.updateCardControls(cardId: "card-everyday", controls: controls)
        XCTAssertEqual(updated.cards.first { $0.id == "card-everyday" }?.controls, controls)
    }
}
