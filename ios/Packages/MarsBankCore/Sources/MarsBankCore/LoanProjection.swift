import Foundation

/// Habitat loan offset & payoff projection mirroring `lib/loan-projection.ts`.
public enum LoanProjectionEngine {
    public static let marsYearSols: Int64 = 669
    public static let maxPayoffSols: Int64 = 100 * marsYearSols
    public static let basisPoints: Int64 = 10_000

    public static let habitatLoanTerms = LoanTerms(
        levyBasisPoints: 520,
        repaymentPerSol: TokenAmount(6_000_000)
    )

    public static func project(
        position: LoanPosition,
        whatIf: OffsetWhatIf = .none,
        terms: LoanTerms = habitatLoanTerms
    ) -> LoanProjection {
        let remaining = TokenAmount(max(0, position.remaining.rawValue - whatIf.repaidFromOffset.rawValue))
        let offset = TokenAmount(max(0, position.offset.rawValue + whatIf.extraOffset.rawValue - whatIf.repaidFromOffset.rawValue))
        let offsetCovers = TokenAmount(min(offset.rawValue, remaining.rawValue))
        let netPrincipal = remaining - offsetCovers
        let levySavedPerMarsYear = TokenAmount((offsetCovers.rawValue * terms.levyBasisPoints) / basisPoints)
        return LoanProjection(
            offsetCovers: offsetCovers,
            netPrincipal: netPrincipal,
            levySavedPerMarsYear: levySavedPerMarsYear,
            payoff: payoff(remaining: remaining.rawValue, offset: offset.rawValue, terms: terms)
        )
    }

    public static func solsSaved(baseline: LoanPayoff, planned: LoanPayoff) -> Int64? {
        guard case .sols(let baseSols) = baseline,
              case .sols(let planSols) = planned
        else { return nil }
        return baseSols - planSols
    }

    private static func levyPerSol(net: Int64, terms: LoanTerms) -> Int64 {
        (net * terms.levyBasisPoints) / (basisPoints * marsYearSols)
    }

    private static func payoff(remaining: Int64, offset: Int64, terms: LoanTerms) -> LoanPayoff {
        if remaining == 0 { return .sols(0) }
        let initialNet = max(0, remaining - offset)
        if levyPerSol(net: initialNet, terms: terms) >= terms.repaymentPerSol.rawValue {
            return .never
        }
        var balance = remaining
        for sol in 1...maxPayoffSols {
            let net = max(0, balance - offset)
            balance += levyPerSol(net: net, terms: terms) - terms.repaymentPerSol.rawValue
            if balance <= 0 {
                return .sols(sol)
            }
        }
        return .never
    }
}

public struct LoanTerms: Equatable, Hashable, Sendable {
    public let levyBasisPoints: Int64
    public let repaymentPerSol: TokenAmount

    public init(levyBasisPoints: Int64, repaymentPerSol: TokenAmount) {
        self.levyBasisPoints = levyBasisPoints
        self.repaymentPerSol = repaymentPerSol
    }
}

public struct LoanPosition: Equatable, Hashable, Sendable {
    public let remaining: TokenAmount
    public let offset: TokenAmount

    public init(remaining: TokenAmount, offset: TokenAmount) {
        self.remaining = remaining
        self.offset = offset
    }
}

public struct OffsetWhatIf: Equatable, Hashable, Sendable {
    public let extraOffset: TokenAmount
    public let repaidFromOffset: TokenAmount

    public static let none = OffsetWhatIf(extraOffset: .zero, repaidFromOffset: .zero)

    public init(extraOffset: TokenAmount = .zero, repaidFromOffset: TokenAmount = .zero) {
        self.extraOffset = extraOffset
        self.repaidFromOffset = repaidFromOffset
    }
}

public enum LoanPayoff: Equatable, Hashable, Sendable {
    case sols(Int64)
    case never
}

public struct LoanProjection: Equatable, Hashable, Sendable {
    public let offsetCovers: TokenAmount
    public let netPrincipal: TokenAmount
    public let levySavedPerMarsYear: TokenAmount
    public let payoff: LoanPayoff
}
