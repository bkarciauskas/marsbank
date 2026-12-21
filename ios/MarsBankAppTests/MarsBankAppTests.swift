import MarsBankCore
import XCTest

final class MarsBankAppTests: XCTestCase {
    func testMarsBankCoreLinksInAppTarget() {
        let snapshot = SeedResidents.snapshot(for: SeedResidents.cameron)
        XCTAssertEqual(snapshot.customer.memberId, "MB-104821")
        XCTAssertEqual(snapshot.accounts.count, 5)
        XCTAssertEqual(snapshot.cards.count, 2)
        XCTAssertEqual(snapshot.transactions.count, 30)
    }
}
