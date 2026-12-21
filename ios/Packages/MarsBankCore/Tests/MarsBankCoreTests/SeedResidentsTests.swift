import Foundation
@testable import MarsBankCore
import XCTest

final class SeedResidentsTests: XCTestCase {
    func testAllSixResidentsSeedInvariantsMatchWebFixtures() {
        XCTAssertEqual(SeedResidents.all.count, 6)
        XCTAssertEqual(
            SeedResidents.all.map(\.slug),
            ["cameron", "aaron", "ben", "richard", "robin", "blake"]
        )

        for resident in SeedResidents.all {
            let snapshot = SeedResidents.snapshot(for: resident)
            XCTAssertEqual(snapshot.customer.id, "customer-\(resident.slug)")
            XCTAssertEqual(snapshot.customer.email, resident.email)
            XCTAssertEqual(snapshot.customer.memberId, resident.memberId)
            XCTAssertEqual(snapshot.accounts.count, 5)
            XCTAssertEqual(snapshot.cards.count, 2)
            XCTAssertEqual(snapshot.transactions.count, 30)
            XCTAssertEqual(snapshot.revision, 3)

            for account in snapshot.accounts {
                XCTAssertEqual(account.branch, "MARS-001")
            }

            let habitatWord = String(resident.habitat.split(separator: " ").first ?? "")
            let coffee = snapshot.transactions.first { $0.id == "txn-001" }
            XCTAssertEqual(coffee?.description, "Areology Coffee · \(habitatWord) Concourse")

            // Verify transactions are sorted newest-first.
            for idx in 0..<(snapshot.transactions.count - 1) {
                let lhs = SolClock.parseISO8601(snapshot.transactions[idx].postedOn)!
                let rhs = SolClock.parseISO8601(snapshot.transactions[idx + 1].postedOn)!
                XCTAssertGreaterThanOrEqual(lhs, rhs)
            }
        }
    }

    func testCameronExactBalancesAndCards() {
        let cameron = SeedResidents.snapshot(for: SeedResidents.cameron)
        XCTAssertEqual(
            LedgerEngine.depositAvailableTotal(accounts: cameron.accounts),
            TokenAmount(1_000_184_220 + 2_001_840_000 + 1_000_620_400)
        )
        let position = LedgerEngine.registerPosition(accounts: cameron.accounts)
        XCTAssertEqual(position.onHand, TokenAmount(4_002_644_620))
        XCTAssertEqual(position.owing, TokenAmount(36_400_082_640))
        XCTAssertEqual(cameron.cards.map(\.last4), ["4821", "9072"])
        XCTAssertEqual(cameron.cards.map(\.form), [.physical, .virtual])
    }

    func testSolClockNeverProducesNegativeSols() {
        XCTAssertEqual(SolClock.solNumber(forISO8601: "2026-08-05T04:15:00.000Z"), 1)
        XCTAssertEqual(SolClock.solNumber(forISO8601: "2026-08-25T11:20:00.000Z"), 21)
        XCTAssertEqual(SolClock.solNumber(forISO8601: "2026-08-26T00:01:00.000Z"), 22)
        // Future date far past August 2026 still increases monotonically without inverting older sols.
        let futureSol = SolClock.solNumber(forISO8601: "2026-12-22T10:00:00.000Z")!
        XCTAssertGreaterThan(futureSol, 21)
        // Pre-epoch date clamps safely to Sol 1 (never negative).
        XCTAssertEqual(SolClock.solNumber(forISO8601: "2025-01-01T00:00:00.000Z"), 1)
    }

    func testDaypartGreetings() {
        XCTAssertEqual(Daypart.greeting(firstName: "Cameron", localCivilHour: 9), "Good morning, Cameron")
        XCTAssertEqual(Daypart.greeting(firstName: "Ben", localCivilHour: 14), "Good afternoon, Ben")
        XCTAssertEqual(Daypart.greeting(firstName: "Aaron", localCivilHour: 20), "Good evening, Aaron")
    }
}
