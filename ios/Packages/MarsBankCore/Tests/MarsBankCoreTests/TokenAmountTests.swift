import Foundation
@testable import MarsBankCore
import XCTest

final class TokenAmountTests: XCTestCase {
    func testFormattingMatchesEnAUWholeTokens() {
        XCTAssertEqual(TokenAmount(0).grouped, "0")
        XCTAssertEqual(TokenAmount(1_240).grouped, "1,240")
        XCTAssertEqual(TokenAmount(1_000_184_220).formattedTokens, "1,000,184,220 tokens")
        XCTAssertEqual(TokenAmount(36_400_000_000).formattedShort, "36,400,000,000 MT")
    }

    func testParseAcceptsWholeTokensAndCommas() {
        XCTAssertEqual(TokenAmount.parse("0"), TokenAmount(0))
        XCTAssertEqual(TokenAmount.parse("10,000"), TokenAmount(10_000))
        XCTAssertEqual(TokenAmount.parse("  250,000  "), TokenAmount(250_000))
        XCTAssertEqual(TokenAmount.parse("42000000000"), TokenAmount(42_000_000_000))
    }

    func testParseRejectsDecimalsSignsAndInvalidText() {
        XCTAssertNil(TokenAmount.parse(""))
        XCTAssertNil(TokenAmount.parse("   "))
        XCTAssertNil(TokenAmount.parse("12.5"))
        XCTAssertNil(TokenAmount.parse("100.00"))
        XCTAssertNil(TokenAmount.parse("-5"))
        XCTAssertNil(TokenAmount.parse("+5"))
        XCTAssertNil(TokenAmount.parse("100 tokens"))
        XCTAssertNil(TokenAmount.parse("99999999999999999999999999"))
    }

    func testArithmeticAndCodableRoundTrip() throws {
        let sum = TokenAmount(1_000_184_220) + TokenAmount(48_000)
        XCTAssertEqual(sum, TokenAmount(1_000_232_220))
        XCTAssertEqual(sum - TokenAmount(48_000), TokenAmount(1_000_184_220))

        let encoded = try JSONEncoder().encode(sum)
        XCTAssertEqual(String(data: encoded, encoding: .utf8), "1000232220")
        let decoded = try JSONDecoder().decode(TokenAmount.self, from: encoded)
        XCTAssertEqual(decoded, sum)

        let fractionalJSON = Data("12.5".utf8)
        XCTAssertThrowsError(try JSONDecoder().decode(TokenAmount.self, from: fractionalJSON))
    }
}
