import Foundation
@testable import MarsBankCore
import XCTest

final class PayIdAndLoanTests: XCTestCase {
    func testPayIdDirectoryResolution() {
        XCTAssertEqual(
            PayIdDirectory.lookup("@cursor"),
            .ok(ResolvedPayId(scheme: .cursor, id: "@cursor", displayName: "Cursor", institution: "Cursor"))
        )
        XCTAssertEqual(
            PayIdDirectory.lookup("spacexai@cursor.com"),
            .ok(ResolvedPayId(scheme: .cursor, id: "@spacexai", displayName: "SpaceXAI", institution: "Cursor"))
        )
        XCTAssertEqual(
            PayIdDirectory.lookup("@ben", ownerEmail: "cameron@marsbank.mars"),
            .ok(ResolvedPayId(scheme: .payid, id: "ben@marsbank.mars", displayName: "Ben", institution: "Mars Bank"))
        )
        XCTAssertEqual(PayIdDirectory.lookup("@cameron", ownerEmail: "cameron@marsbank.mars"), .own)
        XCTAssertEqual(PayIdDirectory.lookup("cameron@marsbank.mars", ownerEmail: "cameron@marsbank.mars"), .own)
        XCTAssertEqual(PayIdDirectory.lookup("not valid handle!!"), .invalid)
        XCTAssertEqual(PayIdDirectory.suggestedPayIds(ownerEmail: "cameron@marsbank.mars").count, 7)
    }

    func testHabitatLoanOffsetProjectionMatchesWebTerms() {
        let cameron = SeedResidents.snapshot(for: SeedResidents.cameron)
        let position = LedgerEngine.loanPosition(forLoan: "acc-habitat-loan", in: cameron)!
        XCTAssertEqual(position.remaining, TokenAmount(36_400_000_000))
        XCTAssertEqual(position.offset, TokenAmount(4_002_644_620))

        let baseline = LoanProjectionEngine.project(position: position)
        XCTAssertEqual(baseline.offsetCovers, position.offset)
        XCTAssertEqual(baseline.netPrincipal, TokenAmount(36_400_000_000 - 4_002_644_620))
        XCTAssertEqual(baseline.levySavedPerMarsYear, TokenAmount((4_002_644_620 * 520) / 10_000))

        let extraOffset = LoanProjectionEngine.project(
            position: position,
            whatIf: OffsetWhatIf(extraOffset: TokenAmount(2_000_000_000))
        )
        let saved = LoanProjectionEngine.solsSaved(baseline: baseline.payoff, planned: extraOffset.payoff)
        XCTAssertNotNil(saved)
        XCTAssertGreaterThan(saved ?? 0, 0)
    }

    func testHabitClassifierAndMultiFacetedActivitySearch() {
        let cameron = SeedResidents.snapshot(for: SeedResidents.cameron)

        // Searching "Expedition Credit" finds all 5 card movements (avoids MARS-25/MARS-32).
        let creditResults = HabitClassifier.filter(snapshot: cameron, query: "Expedition Credit")
        XCTAssertEqual(creditResults.count, 5)
        XCTAssertTrue(creditResults.allSatisfy { $0.transaction.accountId == "acc-credit" })

        // Searching by formatted or raw amount works.
        let amountResults = HabitClassifier.filter(snapshot: cameron, query: "8,960")
        XCTAssertEqual(amountResults.count, 1)
        XCTAssertEqual(amountResults.first?.transaction.description, "Valles Lift Transit")
        XCTAssertEqual(amountResults.first?.habit, .transit)

        // Comma-only query matches only movements containing a comma, not every movement.
        let commaResults = HabitClassifier.filter(snapshot: cameron, query: ",")
        XCTAssertLessThan(commaResults.count, cameron.transactions.count)
        XCTAssertTrue(commaResults.allSatisfy { $0.transaction.amount.grouped.contains(",") })

        // Habit filter works cleanly.
        let foodResults = HabitClassifier.filter(snapshot: cameron, habit: .food)
        XCTAssertFalse(foodResults.isEmpty)
        XCTAssertTrue(foodResults.allSatisfy { $0.habit == .food })
    }
}
