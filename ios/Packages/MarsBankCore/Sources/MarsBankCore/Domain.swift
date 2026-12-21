import Foundation

// MARK: - Accounts

public enum AccountKind: String, Equatable, Hashable, Sendable, Codable {
    case transaction
    case savings
    case offset
    case credit
    case loan
}

public struct DepositAccount: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let name: String
    public let productName: String
    public let branch: String
    public let number: String
    public let openedOn: String
    public let kind: AccountKind
    public var available: TokenAmount
    public var current: TokenAmount

    public init(
        id: String,
        name: String,
        productName: String,
        branch: String,
        number: String,
        openedOn: String,
        kind: AccountKind,
        available: TokenAmount,
        current: TokenAmount
    ) {
        precondition(kind == .transaction || kind == .savings)
        self.id = id
        self.name = name
        self.productName = productName
        self.branch = branch
        self.number = number
        self.openedOn = openedOn
        self.kind = kind
        self.available = available
        self.current = current
    }
}

public struct OffsetAccount: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let name: String
    public let productName: String
    public let branch: String
    public let number: String
    public let openedOn: String
    public let kind: AccountKind
    public var available: TokenAmount
    public var current: TokenAmount
    public let linkedLoanId: String

    public init(
        id: String,
        name: String,
        productName: String,
        branch: String,
        number: String,
        openedOn: String,
        available: TokenAmount,
        current: TokenAmount,
        linkedLoanId: String
    ) {
        self.id = id
        self.name = name
        self.productName = productName
        self.branch = branch
        self.number = number
        self.openedOn = openedOn
        self.kind = .offset
        self.available = available
        self.current = current
        self.linkedLoanId = linkedLoanId
    }
}

public struct CreditAccount: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let name: String
    public let productName: String
    public let branch: String
    public let number: String
    public let openedOn: String
    public let kind: AccountKind
    public let limit: TokenAmount
    public var owed: TokenAmount

    public init(
        id: String,
        name: String,
        productName: String,
        branch: String,
        number: String,
        openedOn: String,
        limit: TokenAmount,
        owed: TokenAmount
    ) {
        self.id = id
        self.name = name
        self.productName = productName
        self.branch = branch
        self.number = number
        self.openedOn = openedOn
        self.kind = .credit
        self.limit = limit
        self.owed = owed
    }
}

public struct LoanAccount: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let name: String
    public let productName: String
    public let branch: String
    public let number: String
    public let openedOn: String
    public let kind: AccountKind
    public let principal: TokenAmount
    public var remaining: TokenAmount

    public init(
        id: String,
        name: String,
        productName: String,
        branch: String,
        number: String,
        openedOn: String,
        principal: TokenAmount,
        remaining: TokenAmount
    ) {
        self.id = id
        self.name = name
        self.productName = productName
        self.branch = branch
        self.number = number
        self.openedOn = openedOn
        self.kind = .loan
        self.principal = principal
        self.remaining = remaining
    }
}

public enum Account: Equatable, Hashable, Sendable, Identifiable, Codable {
    case deposit(DepositAccount)
    case offset(OffsetAccount)
    case credit(CreditAccount)
    case loan(LoanAccount)

    public var id: String {
        switch self {
        case .deposit(let account): account.id
        case .offset(let account): account.id
        case .credit(let account): account.id
        case .loan(let account): account.id
        }
    }

    public var name: String {
        switch self {
        case .deposit(let account): account.name
        case .offset(let account): account.name
        case .credit(let account): account.name
        case .loan(let account): account.name
        }
    }

    public var productName: String {
        switch self {
        case .deposit(let account): account.productName
        case .offset(let account): account.productName
        case .credit(let account): account.productName
        case .loan(let account): account.productName
        }
    }

    public var branch: String {
        switch self {
        case .deposit(let account): account.branch
        case .offset(let account): account.branch
        case .credit(let account): account.branch
        case .loan(let account): account.branch
        }
    }

    public var number: String {
        switch self {
        case .deposit(let account): account.number
        case .offset(let account): account.number
        case .credit(let account): account.number
        case .loan(let account): account.number
        }
    }

    public var openedOn: String {
        switch self {
        case .deposit(let account): account.openedOn
        case .offset(let account): account.openedOn
        case .credit(let account): account.openedOn
        case .loan(let account): account.openedOn
        }
    }

    public var kind: AccountKind {
        switch self {
        case .deposit(let account): account.kind
        case .offset: .offset
        case .credit: .credit
        case .loan: .loan
        }
    }

    public var coordinates: String {
        "\(branch) · \(number)"
    }

    private enum DiscriminatorKeys: String, CodingKey {
        case kind
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: DiscriminatorKeys.self)
        let kind = try container.decode(AccountKind.self, forKey: .kind)
        let single = try decoder.singleValueContainer()
        switch kind {
        case .transaction, .savings:
            self = .deposit(try single.decode(DepositAccount.self))
        case .offset:
            self = .offset(try single.decode(OffsetAccount.self))
        case .credit:
            self = .credit(try single.decode(CreditAccount.self))
        case .loan:
            self = .loan(try single.decode(LoanAccount.self))
        }
    }

    public func encode(to encoder: Encoder) throws {
        var single = encoder.singleValueContainer()
        switch self {
        case .deposit(let account):
            try single.encode(account)
        case .offset(let account):
            try single.encode(account)
        case .credit(let account):
            try single.encode(account)
        case .loan(let account):
            try single.encode(account)
        }
    }
}

// MARK: - Cards

public enum CardStatus: String, Equatable, Hashable, Sendable, Codable {
    case active
    case frozen
}

public enum CardForm: String, Equatable, Hashable, Sendable, Codable {
    case physical
    case virtual
}

public struct CardControls: Equatable, Hashable, Sendable, Codable {
    public var airlockTapEnabled: Bool
    public var remoteMerchantsEnabled: Bool
    public var orbitalOnlineEnabled: Bool
    public var solSpendCap: TokenAmount?

    public static let `default` = CardControls(
        airlockTapEnabled: true,
        remoteMerchantsEnabled: true,
        orbitalOnlineEnabled: true,
        solSpendCap: nil
    )

    public init(
        airlockTapEnabled: Bool = true,
        remoteMerchantsEnabled: Bool = true,
        orbitalOnlineEnabled: Bool = true,
        solSpendCap: TokenAmount? = nil
    ) {
        self.airlockTapEnabled = airlockTapEnabled
        self.remoteMerchantsEnabled = remoteMerchantsEnabled
        self.orbitalOnlineEnabled = orbitalOnlineEnabled
        self.solSpendCap = solSpendCap
    }
}

public struct Card: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let accountId: String
    public let last4: String
    public let holderName: String
    public let expiry: String
    public var status: CardStatus
    public let form: CardForm
    public var controls: CardControls

    public init(
        id: String,
        accountId: String,
        last4: String,
        holderName: String,
        expiry: String,
        status: CardStatus,
        form: CardForm,
        controls: CardControls = .default
    ) {
        self.id = id
        self.accountId = accountId
        self.last4 = last4
        self.holderName = holderName
        self.expiry = expiry
        self.status = status
        self.form = form
        self.controls = controls
    }

    private enum CodingKeys: String, CodingKey {
        case id, accountId, last4, holderName, expiry, status, form, controls
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(String.self, forKey: .id)
        accountId = try container.decode(String.self, forKey: .accountId)
        last4 = try container.decode(String.self, forKey: .last4)
        holderName = try container.decode(String.self, forKey: .holderName)
        expiry = try container.decode(String.self, forKey: .expiry)
        status = try container.decode(CardStatus.self, forKey: .status)
        form = try container.decode(CardForm.self, forKey: .form)
        controls = try container.decodeIfPresent(CardControls.self, forKey: .controls) ?? .default
    }
}

// MARK: - Transactions & PayID

public enum TxnDirection: String, Equatable, Hashable, Sendable, Codable {
    case debit
    case credit
}

public enum PayIdScheme: String, Equatable, Hashable, Sendable, Codable {
    case cursor
    case payid
}

public struct ResolvedPayId: Equatable, Hashable, Sendable, Codable {
    public let scheme: PayIdScheme
    public let id: String
    public let displayName: String
    public let institution: String

    public init(scheme: PayIdScheme, id: String, displayName: String, institution: String) {
        self.scheme = scheme
        self.id = id
        self.displayName = displayName
        self.institution = institution
    }
}

public struct Transaction: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let accountId: String
    public let postedOn: String
    public let description: String
    public let amount: TokenAmount
    public let direction: TxnDirection
    public let counterpartyAccountId: String?
    public let payee: ResolvedPayId?

    public init(
        id: String,
        accountId: String,
        postedOn: String,
        description: String,
        amount: TokenAmount,
        direction: TxnDirection,
        counterpartyAccountId: String? = nil,
        payee: ResolvedPayId? = nil
    ) {
        self.id = id
        self.accountId = accountId
        self.postedOn = postedOn
        self.description = description
        self.amount = amount
        self.direction = direction
        self.counterpartyAccountId = counterpartyAccountId
        self.payee = payee
    }

    public var isPayIdCredit: Bool {
        direction == .credit && payee != nil
    }
}

// MARK: - Customer & Payment Requests

public struct Customer: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let email: String
    public let displayName: String
    public let memberId: String
    public let initials: String

    public init(
        id: String,
        email: String,
        displayName: String,
        memberId: String,
        initials: String
    ) {
        self.id = id
        self.email = email
        self.displayName = displayName
        self.memberId = memberId
        self.initials = initials
    }
}

public enum PaymentRequestStatus: String, Equatable, Hashable, Sendable, Codable {
    case open
    case paid
    case declined
    case cancelled
}

public struct PaymentRequest: Equatable, Hashable, Sendable, Identifiable, Codable {
    public let id: String
    public let requesterSlug: String
    public let requesterName: String
    public let requesterEmail: String
    public let payerSlug: String
    public let payerName: String
    public let payerEmail: String
    public let amount: TokenAmount
    public let description: String
    public let createdAt: String
    public var status: PaymentRequestStatus
    public var resolvedAt: String?

    public init(
        id: String,
        requesterSlug: String,
        requesterName: String,
        requesterEmail: String,
        payerSlug: String,
        payerName: String,
        payerEmail: String,
        amount: TokenAmount,
        description: String,
        createdAt: String,
        status: PaymentRequestStatus,
        resolvedAt: String? = nil
    ) {
        self.id = id
        self.requesterSlug = requesterSlug
        self.requesterName = requesterName
        self.requesterEmail = requesterEmail
        self.payerSlug = payerSlug
        self.payerName = payerName
        self.payerEmail = payerEmail
        self.amount = amount
        self.description = description
        self.createdAt = createdAt
        self.status = status
        self.resolvedAt = resolvedAt
    }
}

// MARK: - Snapshot

public struct BankSnapshot: Equatable, Hashable, Sendable, Codable {
    public var customer: Customer
    public var accounts: [Account]
    public var cards: [Card]
    public var transactions: [Transaction]
    public var paymentRequests: [PaymentRequest]
    public var revision: Int

    public init(
        customer: Customer,
        accounts: [Account],
        cards: [Card],
        transactions: [Transaction],
        paymentRequests: [PaymentRequest] = [],
        revision: Int
    ) {
        self.customer = customer
        self.accounts = accounts
        self.cards = cards
        self.transactions = transactions
        self.paymentRequests = paymentRequests
        self.revision = revision
    }

    private enum CodingKeys: String, CodingKey {
        case customer, accounts, cards, transactions, paymentRequests, revision
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        customer = try container.decode(Customer.self, forKey: .customer)
        accounts = try container.decode([Account].self, forKey: .accounts)
        cards = try container.decode([Card].self, forKey: .cards)
        transactions = try container.decode([Transaction].self, forKey: .transactions)
        paymentRequests = try container.decodeIfPresent([PaymentRequest].self, forKey: .paymentRequests) ?? []
        revision = try container.decode(Int.self, forKey: .revision)
    }
}

// MARK: - Commands & Results

public enum TransferFailure: String, Error, Equatable, Hashable, Sendable, Codable {
    case sameAccount = "same-account"
    case unknownAccount = "unknown-account"
    case amountNotPositive = "amount-not-positive"
    case insufficientFunds = "insufficient-funds"
    case creditLimit = "credit-limit"
    case loanNotSource = "loan-not-source"
    case overpayment = "overpayment"
    case invalidPayId = "invalid-payid"
    case ownPayId = "own-payid"
    case solLimit = "sol-limit"
    case stepUpRequired = "step-up-required"
    case network = "network"
}

public struct TransferCommand: Equatable, Hashable, Sendable, Codable {
    public let from: String
    public let to: String
    public let amount: TokenAmount
    public let description: String

    public init(from: String, to: String, amount: TokenAmount, description: String) {
        self.from = from
        self.to = to
        self.amount = amount
        self.description = description
    }
}

public struct PayIdTransferCommand: Equatable, Hashable, Sendable, Codable {
    public let from: String
    public let amount: TokenAmount
    public let description: String
    public let payee: ResolvedPayId
    public let stepUpConfirmed: Bool

    public init(
        from: String,
        amount: TokenAmount,
        description: String,
        payee: ResolvedPayId,
        stepUpConfirmed: Bool = false
    ) {
        self.from = from
        self.amount = amount
        self.description = description
        self.payee = payee
        self.stepUpConfirmed = stepUpConfirmed
    }
}

public enum TransferResult: Equatable, Sendable {
    case ok(BankSnapshot)
    case failure(TransferFailure)
}

public enum PaymentRequestFailure: String, Error, Equatable, Hashable, Sendable, Codable {
    case sameAccount = "same-account"
    case unknownAccount = "unknown-account"
    case amountNotPositive = "amount-not-positive"
    case insufficientFunds = "insufficient-funds"
    case creditLimit = "credit-limit"
    case loanNotSource = "loan-not-source"
    case overpayment = "overpayment"
    case invalidPayId = "invalid-payid"
    case ownPayId = "own-payid"
    case solLimit = "sol-limit"
    case stepUpRequired = "step-up-required"
    case network = "network"
    case unknownResident = "unknown-resident"
    case unknownRequest = "unknown-request"
    case requestNotOpen = "request-not-open"

    public init(from transferFailure: TransferFailure) {
        self = PaymentRequestFailure(rawValue: transferFailure.rawValue) ?? .network
    }
}

public struct CreatePaymentRequestCommand: Equatable, Hashable, Sendable, Codable {
    public let target: String
    public let amount: TokenAmount
    public let description: String

    public init(target: String, amount: TokenAmount, description: String) {
        self.target = target
        self.amount = amount
        self.description = description
    }
}

public struct ApprovePaymentRequestCommand: Equatable, Hashable, Sendable, Codable {
    public let paymentRequestId: String
    public let from: String
    public let stepUpConfirmed: Bool

    public init(paymentRequestId: String, from: String, stepUpConfirmed: Bool = false) {
        self.paymentRequestId = paymentRequestId
        self.from = from
        self.stepUpConfirmed = stepUpConfirmed
    }
}

public enum PaymentRequestResult: Equatable, Sendable {
    case ok(snapshot: BankSnapshot, request: PaymentRequest)
    case failure(PaymentRequestFailure)
}
