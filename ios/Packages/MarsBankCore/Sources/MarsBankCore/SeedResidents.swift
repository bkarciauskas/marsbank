import Foundation

public struct DemoResident: Equatable, Hashable, Sendable, Identifiable, Codable {
    public var id: String { slug }
    public let slug: String
    public let givenName: String
    public let familyName: String
    public let email: String
    public let password: String
    public let memberId: String
    public let initials: String
    public let habitat: String
    public let everyday: TokenAmount
    public let reserve: TokenAmount
    public let offset: TokenAmount
    public let creditOwed: TokenAmount
    public let loanPrincipal: TokenAmount
    public let loanRemaining: TokenAmount
    public let everydayNumber: String
    public let reserveNumber: String
    public let offsetNumber: String
    public let loanNumber: String
    public let everydayLast4: String
    public let creditLast4: String

    public var fullName: String {
        "\(givenName) \(familyName)"
    }

    public var handle: String {
        "@\(slug)"
    }
}

public enum SeedResidents {
    public static let demoCreditLimit = TokenAmount(50_000_000)
    public static let branchCode = "MARS-001"

    private static let billion: Int64 = 1_000_000_000

    private static func addBillions(_ base: Int64, billions: Int64 = 1) -> TokenAmount {
        TokenAmount(billions * billion + base)
    }

    public static let cameron = DemoResident(
        slug: "cameron",
        givenName: "Cameron",
        familyName: "Huysmans",
        email: "cameron@marsbank.mars",
        password: "Olympus!2026",
        memberId: "MB-104821",
        initials: "CH",
        habitat: "Olympus Arc Habitat",
        everyday: addBillions(184_220),
        reserve: addBillions(1_840_000, billions: 2),
        offset: addBillions(620_400),
        creditOwed: TokenAmount(82_640),
        loanPrincipal: TokenAmount(42_000_000_000),
        loanRemaining: TokenAmount(36_400_000_000),
        everydayNumber: "1038 4821",
        reserveNumber: "2047 1903",
        offsetNumber: "4410 8732",
        loanNumber: "7702 0418",
        everydayLast4: "4821",
        creditLast4: "9072"
    )

    public static let all: [DemoResident] = [
        cameron,
        DemoResident(
            slug: "aaron",
            givenName: "Aaron",
            familyName: "Vale",
            email: "aaron@marsbank.mars",
            password: "Tharsis!2026",
            memberId: "MB-110274",
            initials: "AV",
            habitat: "Tharsis Rise Habitat",
            everyday: addBillions(96_410),
            reserve: addBillions(2_410_000, billions: 2),
            offset: addBillions(880_200),
            creditOwed: TokenAmount(24_180),
            loanPrincipal: TokenAmount(38_500_000_000),
            loanRemaining: TokenAmount(31_200_000_000),
            everydayNumber: "1184 2209",
            reserveNumber: "3301 7740",
            offsetNumber: "5528 0194",
            loanNumber: "7611 3088",
            everydayLast4: "2209",
            creditLast4: "4418"
        ),
        DemoResident(
            slug: "ben",
            givenName: "Ben",
            familyName: "Kite",
            email: "ben@marsbank.mars",
            password: "Jezero!2026",
            memberId: "MB-118903",
            initials: "BK",
            habitat: "Jezero Rim Habitat",
            everyday: addBillions(312_750),
            reserve: addBillions(940_000, billions: 2),
            offset: addBillions(410_600),
            creditOwed: TokenAmount(118_440),
            loanPrincipal: TokenAmount(29_800_000_000),
            loanRemaining: TokenAmount(24_150_000_000),
            everydayNumber: "2091 5563",
            reserveNumber: "4012 8831",
            offsetNumber: "6104 2290",
            loanNumber: "7904 6612",
            everydayLast4: "5563",
            creditLast4: "7721"
        ),
        DemoResident(
            slug: "richard",
            givenName: "Richard",
            familyName: "Shaw",
            email: "richard@marsbank.mars",
            password: "Valles!2026",
            memberId: "MB-102447",
            initials: "RS",
            habitat: "Valles Lift Habitat",
            everyday: addBillions(54_880),
            reserve: addBillions(3_260_000, billions: 2),
            offset: addBillions(1_120_000),
            creditOwed: TokenAmount(9_320),
            loanPrincipal: TokenAmount(51_000_000_000),
            loanRemaining: TokenAmount(44_800_000_000),
            everydayNumber: "1440 9082",
            reserveNumber: "2771 6405",
            offsetNumber: "4882 1157",
            loanNumber: "7019 3340",
            everydayLast4: "9082",
            creditLast4: "2264"
        ),
        DemoResident(
            slug: "robin",
            givenName: "Robin",
            familyName: "Hale",
            email: "robin@marsbank.mars",
            password: "Hellas!2026",
            memberId: "MB-125610",
            initials: "RH",
            habitat: "Hellas Basin Habitat",
            everyday: addBillions(221_040),
            reserve: addBillions(1_150_000, billions: 2),
            offset: addBillions(505_900),
            creditOwed: TokenAmount(67_200),
            loanPrincipal: TokenAmount(33_400_000_000),
            loanRemaining: TokenAmount(27_960_000_000),
            everydayNumber: "1755 3018",
            reserveNumber: "2980 4471",
            offsetNumber: "5233 8602",
            loanNumber: "7488 1906",
            everydayLast4: "3018",
            creditLast4: "5590"
        ),
        DemoResident(
            slug: "blake",
            givenName: "Blake",
            familyName: "Quinn",
            email: "blake@marsbank.mars",
            password: "Elysium!2026",
            memberId: "MB-131082",
            initials: "BQ",
            habitat: "Elysium Court Habitat",
            everyday: addBillions(148_660),
            reserve: addBillions(760_500, billions: 2),
            offset: addBillions(2_040_000),
            creditOwed: TokenAmount(41_070),
            loanPrincipal: TokenAmount(46_200_000_000),
            loanRemaining: TokenAmount(39_100_000_000),
            everydayNumber: "1902 7745",
            reserveNumber: "3644 0188",
            offsetNumber: "5801 2263",
            loanNumber: "7126 4491",
            everydayLast4: "7745",
            creditLast4: "3187"
        ),
    ]

    public static func resident(forSlug slug: String) -> DemoResident? {
        let normalized = slug.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return all.first { $0.slug == normalized }
    }

    public static func resident(forEmail email: String) -> DemoResident? {
        let normalized = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return all.first { $0.email.lowercased() == normalized }
    }

    public static func authenticate(email: String, password: String) -> DemoResident? {
        all.first { $0.email == email && $0.password == password }
    }

    public static func snapshot(forSlug slug: String) -> BankSnapshot {
        snapshot(for: resident(forSlug: slug) ?? cameron)
    }

    public static func allSeedSnapshots() -> [String: BankSnapshot] {
        Dictionary(uniqueKeysWithValues: all.map { ($0.slug, snapshot(for: $0)) })
    }

    public static func snapshot(for resident: DemoResident) -> BankSnapshot {
        let everydayId = "acc-everyday"
        let reserveId = "acc-reserve"
        let offsetId = "acc-offset"
        let creditId = "acc-credit"
        let loanId = "acc-habitat-loan"
        let holderName = resident.fullName.uppercased()

        let accountMap: [SeedAccount: String] = [
            .everyday: everydayId,
            .reserve: reserveId,
            .offset: offsetId,
            .credit: creditId,
        ]

        return BankSnapshot(
            customer: Customer(
                id: "customer-\(resident.slug)",
                email: resident.email,
                displayName: resident.givenName,
                memberId: resident.memberId,
                initials: resident.initials
            ),
            accounts: [
                .loan(LoanAccount(
                    id: loanId,
                    name: resident.habitat,
                    productName: "Mars Bank Horizon Habitat Loan",
                    branch: branchCode,
                    number: resident.loanNumber,
                    openedOn: "2025-01-19",
                    principal: resident.loanPrincipal,
                    remaining: resident.loanRemaining
                )),
                .offset(OffsetAccount(
                    id: everydayId,
                    name: "Sol Account",
                    productName: "Mars Bank Sol Offset Account",
                    branch: branchCode,
                    number: resident.everydayNumber,
                    openedOn: "2024-02-12",
                    available: resident.everyday,
                    current: resident.everyday,
                    linkedLoanId: loanId
                )),
                .offset(OffsetAccount(
                    id: reserveId,
                    name: "Long Horizon Reserve",
                    productName: "Mars Bank Long Horizon Offset Reserve",
                    branch: branchCode,
                    number: resident.reserveNumber,
                    openedOn: "2024-05-04",
                    available: resident.reserve,
                    current: resident.reserve,
                    linkedLoanId: loanId
                )),
                .offset(OffsetAccount(
                    id: offsetId,
                    name: "Habitat Offset",
                    productName: "Mars Bank Habitat Offset Reserve",
                    branch: branchCode,
                    number: resident.offsetNumber,
                    openedOn: "2025-01-19",
                    available: resident.offset,
                    current: resident.offset,
                    linkedLoanId: loanId
                )),
                .credit(CreditAccount(
                    id: creditId,
                    name: "Expedition Credit",
                    productName: "Mars Bank Expedition Credit Line",
                    branch: branchCode,
                    number: "•••• \(resident.creditLast4)",
                    openedOn: "2025-03-01",
                    limit: demoCreditLimit,
                    owed: resident.creditOwed
                )),
            ],
            cards: [
                Card(
                    id: "card-everyday",
                    accountId: everydayId,
                    last4: resident.everydayLast4,
                    holderName: holderName,
                    expiry: "09/30",
                    status: .active,
                    form: .physical
                ),
                Card(
                    id: "card-credit",
                    accountId: creditId,
                    last4: resident.creditLast4,
                    holderName: holderName,
                    expiry: "03/31",
                    status: .active,
                    form: .virtual
                ),
            ],
            transactions: postedTransactions(for: resident, accounts: accountMap),
            paymentRequests: [],
            revision: 3
        )
    }

    // MARK: - Seed Movements (30 movements mirroring `lib/fixtures.ts`)

    private enum SeedAccount: Hashable {
        case everyday, reserve, offset, credit
    }

    private struct SeedMovement {
        let id: String
        let account: SeedAccount
        let postedOn: String
        let description: String
        let amount: Int64
        let direction: TxnDirection
        let counterparty: SeedAccount?

        init(
            id: String,
            account: SeedAccount,
            postedOn: String,
            description: String,
            amount: Int64,
            direction: TxnDirection,
            counterparty: SeedAccount? = nil
        ) {
            self.id = id
            self.account = account
            self.postedOn = postedOn
            self.description = description
            self.amount = amount
            self.direction = direction
            self.counterparty = counterparty
        }
    }

    private static let seedMovements: [SeedMovement] = [
        SeedMovement(id: "txn-001", account: .everyday, postedOn: "2026-08-25T11:20:00.000Z", description: "Areology Coffee · {habitat} Concourse", amount: 1_240, direction: .debit),
        SeedMovement(id: "txn-002", account: .everyday, postedOn: "2026-08-24T08:00:00.000Z", description: "Terraform Cooperative Payroll", amount: 48_000, direction: .credit),
        SeedMovement(id: "txn-003", account: .credit, postedOn: "2026-08-23T18:42:00.000Z", description: "Valles Lift Transit", amount: 8_960, direction: .debit),
        SeedMovement(id: "txn-004", account: .offset, postedOn: "2026-08-22T04:15:00.000Z", description: "Habitat 12 · Air and Water", amount: 12_400, direction: .debit),
        SeedMovement(id: "txn-007", account: .everyday, postedOn: "2026-08-21T10:15:00.000Z", description: "South Gate Rover", amount: 4_500, direction: .debit),
        SeedMovement(id: "txn-005", account: .reserve, postedOn: "2026-08-20T07:30:00.000Z", description: "Transfer from Sol Account", amount: 35_000, direction: .credit, counterparty: .everyday),
        SeedMovement(id: "txn-006", account: .everyday, postedOn: "2026-08-20T07:30:00.000Z", description: "Transfer to Long Horizon Reserve", amount: 35_000, direction: .debit, counterparty: .reserve),
        SeedMovement(id: "txn-008", account: .everyday, postedOn: "2026-08-19T09:10:00.000Z", description: "Arc Canteen · midday tray", amount: 2_180, direction: .debit),
        SeedMovement(id: "txn-009", account: .everyday, postedOn: "2026-08-18T07:00:00.000Z", description: "Cooperative field bonus", amount: 6_000, direction: .credit),
        SeedMovement(id: "txn-010", account: .credit, postedOn: "2026-08-17T16:40:00.000Z", description: "Rim tram day pass", amount: 640, direction: .debit),
        SeedMovement(id: "txn-011", account: .offset, postedOn: "2026-08-16T05:00:00.000Z", description: "Power levy · habitat ring", amount: 9_800, direction: .debit),
        SeedMovement(id: "txn-012", account: .everyday, postedOn: "2026-08-15T12:22:00.000Z", description: "Greenhouse greens share", amount: 1_540, direction: .debit),
        SeedMovement(id: "txn-013", account: .everyday, postedOn: "2026-08-14T08:00:00.000Z", description: "Terraform Cooperative Payroll", amount: 48_000, direction: .credit),
        SeedMovement(id: "txn-014", account: .credit, postedOn: "2026-08-13T19:05:00.000Z", description: "North ridge rover hire", amount: 3_200, direction: .debit),
        SeedMovement(id: "txn-015", account: .offset, postedOn: "2026-08-12T04:15:00.000Z", description: "Habitat 12 · Air and Water", amount: 12_400, direction: .debit),
        SeedMovement(id: "txn-016", account: .everyday, postedOn: "2026-08-10T14:30:00.000Z", description: "Survey pin replacement", amount: 890, direction: .debit),
        SeedMovement(id: "txn-017", account: .everyday, postedOn: "2026-08-09T08:00:00.000Z", description: "Night-shift bonus", amount: 4_500, direction: .credit),
        SeedMovement(id: "txn-018", account: .everyday, postedOn: "2026-08-08T09:40:00.000Z", description: "Areology Coffee · lock antechamber", amount: 1_180, direction: .debit),
        SeedMovement(id: "txn-019", account: .reserve, postedOn: "2026-08-06T07:30:00.000Z", description: "Transfer from Sol Account", amount: 20_000, direction: .credit, counterparty: .everyday),
        SeedMovement(id: "txn-020", account: .everyday, postedOn: "2026-08-06T07:30:00.000Z", description: "Transfer to Long Horizon Reserve", amount: 20_000, direction: .debit, counterparty: .reserve),
        SeedMovement(id: "txn-021", account: .everyday, postedOn: "2026-08-11T08:00:00.000Z", description: "Terraform Cooperative Payroll", amount: 48_000, direction: .credit),
        SeedMovement(id: "txn-022", account: .everyday, postedOn: "2026-08-07T15:40:00.000Z", description: "Areology Coffee · night watch", amount: 980, direction: .debit),
        SeedMovement(id: "txn-023", account: .credit, postedOn: "2026-08-05T17:18:00.000Z", description: "Valles Lift Transit", amount: 2_100, direction: .debit),
        SeedMovement(id: "txn-024", account: .offset, postedOn: "2026-08-05T05:10:00.000Z", description: "Power levy · habitat ring", amount: 9_800, direction: .debit),
        SeedMovement(id: "txn-025", account: .offset, postedOn: "2026-08-07T06:00:00.000Z", description: "Habitat 9 · Air and Water", amount: 12_400, direction: .debit),
        SeedMovement(id: "txn-026", account: .everyday, postedOn: "2026-08-11T11:05:00.000Z", description: "Arc Canteen · night tray", amount: 1_760, direction: .debit),
        SeedMovement(id: "txn-027", account: .everyday, postedOn: "2026-08-07T13:20:00.000Z", description: "Greenhouse greens share", amount: 2_100, direction: .debit),
        SeedMovement(id: "txn-028", account: .everyday, postedOn: "2026-08-05T08:00:00.000Z", description: "Terraform Cooperative Payroll", amount: 48_000, direction: .credit),
        SeedMovement(id: "txn-029", account: .credit, postedOn: "2026-08-05T18:00:00.000Z", description: "Rim tram night pass", amount: 720, direction: .debit),
        SeedMovement(id: "txn-030", account: .offset, postedOn: "2026-08-05T04:15:00.000Z", description: "Habitat ring dust seal", amount: 3_640, direction: .debit),
    ]

    private static func postedTransactions(
        for resident: DemoResident,
        accounts: [SeedAccount: String]
    ) -> [Transaction] {
        let habitatWord = resident.habitat.split(separator: " ").first.map(String.init) ?? resident.habitat
        return seedMovements
            .map { row in
                Transaction(
                    id: row.id,
                    accountId: accounts[row.account] ?? "acc-everyday",
                    postedOn: row.postedOn,
                    description: row.description.replacingOccurrences(of: "{habitat}", with: habitatWord),
                    amount: TokenAmount(row.amount),
                    direction: row.direction,
                    counterpartyAccountId: row.counterparty.flatMap { accounts[$0] },
                    payee: nil
                )
            }
            .sorted { lhs, rhs in
                let leftTime = SolClock.parseISO8601(lhs.postedOn)?.timeIntervalSince1970 ?? 0
                let rightTime = SolClock.parseISO8601(rhs.postedOn)?.timeIntervalSince1970 ?? 0
                if leftTime != rightTime {
                    return rightTime < leftTime
                }
                return lhs.id < rhs.id
            }
    }
}
