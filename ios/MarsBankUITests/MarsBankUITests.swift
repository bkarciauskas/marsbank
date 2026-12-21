import XCTest

final class MarsBankUITests: XCTestCase {
    @MainActor
    func testBootstrapLaunches() {
        let app = XCUIApplication()
        app.launch()
        XCTAssertTrue(app.staticTexts["MARS BANK"].waitForExistence(timeout: 5))
    }
}
