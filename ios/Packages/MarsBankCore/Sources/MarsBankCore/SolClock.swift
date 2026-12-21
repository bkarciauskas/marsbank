import Foundation

/// Stable calendar UTC sol clock avoiding negative sol regressions (`MARS-24`).
/// Seed epoch `2026-08-05` maps to `Sol 1`, so `2026-08-25` maps to `Sol 21` (`LEDGER_SOL`),
/// and newer transfers advance cleanly forward (`Sol 22`, `Sol 23`, ...).
public enum SolClock {
    public static let earthDaySeconds: TimeInterval = 86_400
    public static let ledgerSeedSol = 21

    /// UTC midnight of `2026-08-05`, defined as Sol 1.
    public static let epochSolIndex: Int = {
        let components = DateComponents(
            calendar: Calendar(identifier: .gregorian),
            timeZone: TimeZone(secondsFromGMT: 0),
            year: 2026,
            month: 8,
            day: 5
        )
        let date = components.date ?? Date(timeIntervalSince1970: 1_785_888_000)
        return solIndex(for: date)
    }()

    public static func solIndex(for date: Date) -> Int {
        Int(floor(date.timeIntervalSince1970 / earthDaySeconds))
    }

    public static func solNumber(for date: Date) -> Int {
        max(1, (solIndex(for: date) - epochSolIndex) + 1)
    }

    public static func solNumber(forISO8601 string: String) -> Int? {
        guard let date = parseISO8601(string) else { return nil }
        return solNumber(for: date)
    }

    public static func parseISO8601(_ string: String) -> Date? {
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let parsed = fractional.date(from: string) {
            return parsed
        }
        let standard = ISO8601DateFormatter()
        standard.formatOptions = [.withInternetDateTime]
        return standard.date(from: string)
    }

    public static func formatISO8601(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter.string(from: date)
    }
}

public enum Daypart: String, Equatable, Sendable {
    case morning
    case afternoon
    case evening

    public static func forHour(_ localCivilHour: Int) -> Daypart {
        let clamped = max(0, min(23, localCivilHour))
        switch clamped {
        case 0...11: return .morning
        case 12...16: return .afternoon
        default: return .evening
        }
    }

    public static func greeting(firstName: String, localCivilHour: Int) -> String {
        "Good \(forHour(localCivilHour).rawValue), \(firstName)"
    }
}
