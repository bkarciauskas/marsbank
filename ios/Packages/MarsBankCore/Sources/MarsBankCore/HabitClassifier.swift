import Foundation

public enum Habit: String, CaseIterable, Equatable, Hashable, Sendable, Codable, Identifiable {
    case habitat
    case food
    case transit
    case work
    case transfer
    case unclassified

    public var id: String { rawValue }

    public var label: String {
        switch self {
        case .habitat: "Habitat"
        case .food: "Food"
        case .transit: "Transit"
        case .work: "Work"
        case .transfer: "Transfers"
        case .unclassified: "Unclassified"
        }
    }
}

public enum FlowDirection: String, Equatable, Hashable, Sendable {
    case `in`
    case out
    case `internal`
}

public struct ClassifiedMovement: Equatable, Hashable, Sendable, Identifiable {
    public var id: String { transaction.id }
    public let flow: FlowDirection
    public let habit: Habit
    public let transaction: Transaction
    public let accountName: String
}

/// Habit classification & multi-faceted activity search mirroring `lib/flow-report.ts`
/// while avoiding known web search gaps (`MARS-25`/`MARS-32`).
public enum HabitClassifier {
    private static let outgoingRules: [(habit: Habit, keyword: String)] = [
        (.food, "coffee"),
        (.food, "canteen"),
        (.food, "greenhouse"),
        (.transit, "transit"),
        (.transit, "tram"),
        (.transit, "rover"),
        (.habitat, "habitat"),
        (.habitat, "air and water"),
        (.habitat, "power levy"),
    ]

    private static let incomingRules: [(habit: Habit, keyword: String)] = [
        (.work, "payroll"),
        (.work, "bonus"),
    ]

    public static func classify(_ transaction: Transaction, accounts: [Account]) -> ClassifiedMovement {
        let accountName = accounts.first(where: { $0.id == transaction.accountId })?.name ?? "Unknown account"
        if transaction.counterpartyAccountId != nil {
            return ClassifiedMovement(flow: .internal, habit: .transfer, transaction: transaction, accountName: accountName)
        }
        let haystack = transaction.description.lowercased()
        if transaction.direction == .debit {
            let matched = outgoingRules.first { haystack.contains($0.keyword) }?.habit ?? .unclassified
            return ClassifiedMovement(flow: .out, habit: matched, transaction: transaction, accountName: accountName)
        } else {
            let matched = incomingRules.first { haystack.contains($0.keyword) }?.habit ?? .unclassified
            return ClassifiedMovement(flow: .in, habit: matched, transaction: transaction, accountName: accountName)
        }
    }

    public static func classifyAll(_ snapshot: BankSnapshot) -> [ClassifiedMovement] {
        snapshot.transactions.map { classify($0, accounts: snapshot.accounts) }
    }

    /// Searches description, linked account name/productName, payee displayName/id, and raw/grouped amount.
    public static func filter(
        snapshot: BankSnapshot,
        query: String = "",
        accountId: String? = nil,
        direction: TxnDirection? = nil,
        habit: Habit? = nil
    ) -> [ClassifiedMovement] {
        let trimmedQuery = query.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        let digitsQuery = trimmedQuery.replacingOccurrences(of: ",", with: "")
        let accountsById = Dictionary(uniqueKeysWithValues: snapshot.accounts.map { ($0.id, $0) })

        return classifyAll(snapshot).filter { item in
            let txn = item.transaction
            if let accountId, txn.accountId != accountId {
                return false
            }
            if let direction, txn.direction != direction {
                return false
            }
            if let habit, item.habit != habit {
                return false
            }
            guard !trimmedQuery.isEmpty else { return true }

            if txn.description.lowercased().contains(trimmedQuery) { return true }
            if let account = accountsById[txn.accountId] {
                if account.name.lowercased().contains(trimmedQuery) { return true }
                if account.productName.lowercased().contains(trimmedQuery) { return true }
            }
            if let payee = txn.payee {
                if payee.displayName.lowercased().contains(trimmedQuery) { return true }
                if payee.id.lowercased().contains(trimmedQuery) { return true }
            }
            if txn.amount.grouped.lowercased().contains(trimmedQuery) { return true }
            if !digitsQuery.isEmpty && String(txn.amount.rawValue).contains(digitsQuery) { return true }
            return false
        }
    }
}
