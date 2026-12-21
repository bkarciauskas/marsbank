import Foundation

/// Whole model token amount. Never fractional; mirrors `lib/money.ts`.
public struct TokenAmount: RawRepresentable, Equatable, Hashable, Comparable, Sendable, Codable, CustomStringConvertible {
    public let rawValue: Int64

    public static let zero = TokenAmount(0)

    public init(rawValue: Int64) {
        self.rawValue = rawValue
    }

    public init(_ value: Int64) {
        self.rawValue = value
    }

    public init(_ value: Int) {
        self.rawValue = Int64(value)
    }

    public static func < (lhs: TokenAmount, rhs: TokenAmount) -> Bool {
        lhs.rawValue < rhs.rawValue
    }

    public static func + (lhs: TokenAmount, rhs: TokenAmount) -> TokenAmount {
        TokenAmount(lhs.rawValue + rhs.rawValue)
    }

    public static func - (lhs: TokenAmount, rhs: TokenAmount) -> TokenAmount {
        TokenAmount(lhs.rawValue - rhs.rawValue)
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        let value = try container.decode(Int64.self)
        self.rawValue = value
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(rawValue)
    }

    /// Strict whole-token parser matching `parseTokenInput` in `lib/money.ts`.
    /// Trims whitespace, strips commas, and rejects signs, decimals, and non-ASCII digits.
    public static func parse(_ raw: String) -> TokenAmount? {
        let trimmed = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: "")
        guard !trimmed.isEmpty, trimmed.allSatisfy({ $0.isASCII && $0.isNumber }) else {
            return nil
        }
        guard let value = Int64(trimmed) else {
            return nil
        }
        return TokenAmount(value)
    }

    /// Grouped with `en_AU` thousands separators (e.g. `"1,000,184,220"`).
    public var grouped: String {
        TokenAmountFormatter.grouped(rawValue)
    }

    /// Full unit string matching `formatTokens` in `lib/money.ts` (e.g. `"1,000,184,220 tokens"`).
    public var formattedTokens: String {
        "\(grouped) tokens"
    }

    /// Compact unit string (e.g. `"1,000,184,220 MT"`).
    public var formattedShort: String {
        "\(grouped) MT"
    }

    public var description: String {
        formattedTokens
    }
}

private enum TokenAmountFormatter {
    static func grouped(_ value: Int64) -> String {
        let formatter = NumberFormatter()
        formatter.locale = Locale(identifier: "en_AU")
        formatter.numberStyle = .decimal
        formatter.usesGroupingSeparator = true
        formatter.maximumFractionDigits = 0
        formatter.minimumFractionDigits = 0
        return formatter.string(from: NSNumber(value: value)) ?? String(value)
    }
}
