import Foundation

public enum BankDataSourceMode: Equatable, Hashable, Sendable, Codable {
    case local
    case liveAPI(baseURL: URL)
}

public enum BankDataSourceError: Error, Equatable, Sendable {
    case unauthenticated
    case invalidCredentials
    case invalidResponse
    case serverError(statusCode: Int, message: String?)
    case network(String)
}

public protocol BankDataSource: Sendable {
    func signIn(email: String, password: String) async throws -> BankSnapshot
    func signOut() async throws
    func loadRegister() async throws -> BankSnapshot
    func transfer(_ command: TransferCommand, requestId: String) async -> TransferResult
    func sendPayId(_ command: PayIdTransferCommand, requestId: String) async -> TransferResult
    func updateCardStatus(cardId: String, status: CardStatus) async throws -> BankSnapshot
    func createPaymentRequest(_ command: CreatePaymentRequestCommand) async -> PaymentRequestResult
    func approvePaymentRequest(_ command: ApprovePaymentRequestCommand) async -> PaymentRequestResult
    func declinePaymentRequest(id: String) async -> PaymentRequestResult
    func cancelPaymentRequest(id: String) async -> PaymentRequestResult
    func resetAllRegisters() async throws -> BankSnapshot
}

public extension BankDataSource {
    func transfer(_ command: TransferCommand) async -> TransferResult {
        await transfer(command, requestId: UUID().uuidString)
    }

    func sendPayId(_ command: PayIdTransferCommand) async -> TransferResult {
        await sendPayId(command, requestId: UUID().uuidString)
    }
}

// MARK: - LocalBankDataSource (Offline-first multi-resident mock persisted to UserDefaults)

public actor LocalBankDataSource: BankDataSource {
    private static let registersStorageKey = "marsbank.local.registers.v1"
    private static let activeSlugStorageKey = "marsbank.local.activeSlug.v1"
    private static let processedTransfersStorageKey = "marsbank.local.processedTransfers.v1"

    private let defaults: UserDefaults?
    private let nowProvider: @Sendable () -> Date
    private var registers: [String: BankSnapshot]
    private var activeSlug: String
    private var processedTransfers: [String: [String: BankSnapshot]]

    public init(
        suiteName: String? = nil,
        persistToUserDefaults: Bool = true,
        initialSlug: String = SeedResidents.cameron.slug,
        nowProvider: @escaping @Sendable () -> Date = { Date() }
    ) {
        let resolvedDefaults: UserDefaults? = if !persistToUserDefaults {
            nil
        } else if let suiteName {
            UserDefaults(suiteName: suiteName)
        } else {
            .standard
        }
        self.defaults = resolvedDefaults
        self.nowProvider = nowProvider

        if let defaults = resolvedDefaults,
           let data = defaults.data(forKey: Self.registersStorageKey),
           let decoded = try? JSONDecoder().decode([String: BankSnapshot].self, from: data),
           !decoded.isEmpty {
            self.registers = decoded
            if let processedData = defaults.data(forKey: Self.processedTransfersStorageKey),
               let decodedProcessed = try? JSONDecoder().decode(
                   [String: [String: BankSnapshot]].self,
                   from: processedData
               ) {
                self.processedTransfers = decodedProcessed
            } else {
                self.processedTransfers = [:]
            }
        } else {
            self.registers = SeedResidents.allSeedSnapshots()
            self.processedTransfers = [:]
        }

        if let defaults = resolvedDefaults,
           let storedSlug = defaults.string(forKey: Self.activeSlugStorageKey),
           let storedResident = SeedResidents.resident(forSlug: storedSlug) {
            self.activeSlug = storedResident.slug
        } else if let initialResident = SeedResidents.resident(forSlug: initialSlug) {
            self.activeSlug = initialResident.slug
        } else {
            self.activeSlug = SeedResidents.cameron.slug
        }
    }

    public var currentResidentSlug: String {
        activeSlug
    }

    public func switchResident(slug: String) throws -> BankSnapshot {
        guard let resident = SeedResidents.resident(forSlug: slug) else {
            throw BankDataSourceError.invalidCredentials
        }
        activeSlug = resident.slug
        persist()
        return snapshotForActiveResident()
    }

    public func snapshot(forSlug slug: String) -> BankSnapshot {
        guard let resident = SeedResidents.resident(forSlug: slug) else {
            return SeedResidents.snapshot(for: SeedResidents.cameron)
        }
        if let existing = registers[resident.slug] {
            return existing
        }
        let seeded = SeedResidents.snapshot(for: resident)
        registers[resident.slug] = seeded
        return seeded
    }

    public func updateCardControls(cardId: String, controls: CardControls) -> BankSnapshot {
        let current = snapshotForActiveResident()
        let updated = LedgerEngine.updateCardControls(snapshot: current, cardId: cardId, controls: controls)
        registers[activeSlug] = updated
        persist()
        return updated
    }

    // MARK: BankDataSource

    public func signIn(email: String, password: String) async throws -> BankSnapshot {
        guard let resident = SeedResidents.authenticate(email: email, password: password) else {
            throw BankDataSourceError.invalidCredentials
        }
        activeSlug = resident.slug
        persist()
        return snapshotForActiveResident()
    }

    public func signOut() async throws {
        // Local mode keeps registers intact so demo switching stays frictionless.
    }

    public func loadRegister() async throws -> BankSnapshot {
        snapshotForActiveResident()
    }

    public func transfer(_ command: TransferCommand, requestId: String) async -> TransferResult {
        if let cached = processedTransfers[activeSlug]?[requestId] {
            return .ok(cached)
        }
        let current = snapshotForActiveResident()
        let result = LedgerEngine.applyTransfer(snapshot: current, command: command, now: nowProvider())
        if case .ok(let updated) = result {
            registers[activeSlug] = updated
            processedTransfers[activeSlug, default: [:]][requestId] = updated
            persist()
        }
        return result
    }

    public func sendPayId(_ command: PayIdTransferCommand, requestId: String) async -> TransferResult {
        if let cached = processedTransfers[activeSlug]?[requestId] {
            return .ok(cached)
        }
        let senderSnapshot = snapshotForActiveResident()
        let recipientResident = SeedResidents.resident(forEmail: command.payee.id)
        let recipientSlug = recipientResident.flatMap { $0.slug == activeSlug ? nil : $0.slug }
        let recipientSnapshot = recipientSlug.map { snapshot(forSlug: $0) }

        switch LedgerEngine.applySharedPayIdTransfer(
            sender: senderSnapshot,
            senderSlug: activeSlug,
            recipient: recipientSnapshot,
            recipientSlug: recipientSlug,
            command: command,
            requestId: requestId,
            now: nowProvider()
        ) {
        case .failure(let error):
            return .failure(error)
        case .ok(let outcome):
            registers[activeSlug] = outcome.sender
            if let rSlug = outcome.recipientSlug, let rSnapshot = outcome.recipient {
                registers[rSlug] = rSnapshot
            }
            processedTransfers[activeSlug, default: [:]][requestId] = outcome.sender
            persist()
            return .ok(outcome.sender)
        }
    }

    public func updateCardStatus(cardId: String, status: CardStatus) async throws -> BankSnapshot {
        let current = snapshotForActiveResident()
        let updated = LedgerEngine.setCardStatus(snapshot: current, cardId: cardId, status: status)
        registers[activeSlug] = updated
        persist()
        return updated
    }

    public func createPaymentRequest(_ command: CreatePaymentRequestCommand) async -> PaymentRequestResult {
        guard let requesterResident = SeedResidents.resident(forSlug: activeSlug) else {
            return .failure(.unknownResident)
        }
        let lookup = PayIdDirectory.lookupResident(command.target, ownerEmail: requesterResident.email)
        let payerResident: DemoResident
        switch lookup {
        case .ok(let resident, _):
            payerResident = resident
        case .own:
            return .failure(.ownPayId)
        case .unknownResident:
            return .failure(.unknownResident)
        case .invalid:
            return .failure(.invalidPayId)
        }

        let outcome = LedgerEngine.applyCreatePaymentRequest(
            id: "req-\(UUID().uuidString.lowercased())",
            requester: snapshot(forSlug: requesterResident.slug),
            requesterResident: requesterResident,
            payer: snapshot(forSlug: payerResident.slug),
            payerResident: payerResident,
            amount: command.amount,
            description: command.description,
            now: nowProvider()
        )
        return commitPaymentRequestOutcome(outcome, actorSlug: requesterResident.slug)
    }

    public func approvePaymentRequest(_ command: ApprovePaymentRequestCommand) async -> PaymentRequestResult {
        let payerSnapshot = snapshotForActiveResident()
        guard let existing = payerSnapshot.paymentRequests.first(where: { $0.id == command.paymentRequestId }),
              let requesterResident = SeedResidents.resident(forSlug: existing.requesterSlug)
        else {
            return .failure(.unknownRequest)
        }
        let outcome = LedgerEngine.applyApprovePaymentRequest(
            command: command,
            payer: payerSnapshot,
            payerSlug: activeSlug,
            requester: snapshot(forSlug: requesterResident.slug),
            requesterResident: requesterResident,
            now: nowProvider()
        )
        return commitPaymentRequestOutcome(outcome, actorSlug: activeSlug)
    }

    public func declinePaymentRequest(id: String) async -> PaymentRequestResult {
        let payerSnapshot = snapshotForActiveResident()
        guard let existing = payerSnapshot.paymentRequests.first(where: { $0.id == id }) else {
            return .failure(.unknownRequest)
        }
        let outcome = LedgerEngine.applyDeclinePaymentRequest(
            paymentRequestId: id,
            payer: payerSnapshot,
            payerSlug: activeSlug,
            requester: snapshot(forSlug: existing.requesterSlug),
            now: nowProvider()
        )
        return commitPaymentRequestOutcome(outcome, actorSlug: activeSlug)
    }

    public func cancelPaymentRequest(id: String) async -> PaymentRequestResult {
        let requesterSnapshot = snapshotForActiveResident()
        guard let existing = requesterSnapshot.paymentRequests.first(where: { $0.id == id }) else {
            return .failure(.unknownRequest)
        }
        let outcome = LedgerEngine.applyCancelPaymentRequest(
            paymentRequestId: id,
            requester: requesterSnapshot,
            requesterSlug: activeSlug,
            payer: snapshot(forSlug: existing.payerSlug),
            now: nowProvider()
        )
        return commitPaymentRequestOutcome(outcome, actorSlug: activeSlug)
    }

    public func resetAllRegisters() async throws -> BankSnapshot {
        registers = SeedResidents.allSeedSnapshots()
        processedTransfers.removeAll()
        persist()
        return snapshotForActiveResident()
    }

    // MARK: - Helpers

    private func snapshotForActiveResident() -> BankSnapshot {
        snapshot(forSlug: activeSlug)
    }

    private func commitPaymentRequestOutcome(
        _ result: SharedPaymentRequestResult,
        actorSlug: String
    ) -> PaymentRequestResult {
        switch result {
        case .failure(let error):
            return .failure(error)
        case .ok(let outcome):
            registers[actorSlug] = outcome.actor
            registers[outcome.counterpartySlug] = outcome.counterparty
            persist()
            return .ok(snapshot: outcome.actor, request: outcome.request)
        }
    }

    private func persist() {
        guard let defaults else { return }
        if let encoded = try? JSONEncoder().encode(registers) {
            defaults.set(encoded, forKey: Self.registersStorageKey)
        }
        if let encodedProcessed = try? JSONEncoder().encode(processedTransfers) {
            defaults.set(encodedProcessed, forKey: Self.processedTransfersStorageKey)
        }
        defaults.set(activeSlug, forKey: Self.activeSlugStorageKey)
    }
}

// MARK: - LiveAPIBankDataSource (Talks to Mars Bank Next.js `/api/*` via URLSession cookies)

public final class LiveAPIBankDataSource: BankDataSource, Sendable {
    public let baseURL: URL
    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder

    public init(baseURL: URL, session: URLSession? = nil) {
        self.baseURL = baseURL
        if let session {
            self.session = session
        } else {
            let configuration = URLSessionConfiguration.default
            configuration.httpShouldSetCookies = true
            configuration.httpCookieAcceptPolicy = .always
            configuration.httpCookieStorage = .shared
            configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
            self.session = URLSession(configuration: configuration)
        }
        self.decoder = JSONDecoder()
        self.encoder = JSONEncoder()
    }

    public func signIn(email: String, password: String) async throws -> BankSnapshot {
        struct SignInBody: Encodable {
            let email: String
            let password: String
        }
        let (data, response) = try await sendJSON(
            path: "/api/session",
            method: "POST",
            body: SignInBody(email: email, password: password)
        )
        switch response.statusCode {
        case 200...299:
            return try await loadRegister()
        case 401:
            throw BankDataSourceError.invalidCredentials
        default:
            throw BankDataSourceError.serverError(
                statusCode: response.statusCode,
                message: decodeErrorMessage(from: data)
            )
        }
    }

    public func signOut() async throws {
        var request = URLRequest(url: endpoint("/api/session"))
        request.httpMethod = "DELETE"
        let (data, response) = try await execute(request)
        guard (200...299).contains(response.statusCode) else {
            throw BankDataSourceError.serverError(
                statusCode: response.statusCode,
                message: decodeErrorMessage(from: data)
            )
        }
    }

    public func loadRegister() async throws -> BankSnapshot {
        var request = URLRequest(url: endpoint("/api/register"))
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData
        let (data, response) = try await execute(request)
        return try decodeSnapshotEnvelope(data: data, response: response)
    }

    public func transfer(_ command: TransferCommand, requestId: String) async -> TransferResult {
        struct OwnTransferPayload: Encodable {
            let requestId: String
            let kind = "own"
            let from: String
            let to: String
            let amount: TokenAmount
            let description: String
        }
        do {
            let (data, response) = try await sendJSON(
                path: "/api/transfers",
                method: "POST",
                body: OwnTransferPayload(
                    requestId: requestId,
                    from: command.from,
                    to: command.to,
                    amount: command.amount,
                    description: command.description
                )
            )
            return decodeTransferResult(data: data, statusCode: response.statusCode)
        } catch {
            return .failure(.network)
        }
    }

    public func sendPayId(_ command: PayIdTransferCommand, requestId: String) async -> TransferResult {
        struct PayIdTransferPayload: Encodable {
            let requestId: String
            let kind = "payid"
            let from: String
            let amount: TokenAmount
            let description: String
            let payee: ResolvedPayId
            let stepUpConfirmed: Bool
        }
        do {
            let (data, response) = try await sendJSON(
                path: "/api/transfers",
                method: "POST",
                body: PayIdTransferPayload(
                    requestId: requestId,
                    from: command.from,
                    amount: command.amount,
                    description: command.description,
                    payee: command.payee,
                    stepUpConfirmed: command.stepUpConfirmed
                )
            )
            return decodeTransferResult(data: data, statusCode: response.statusCode)
        } catch {
            return .failure(.network)
        }
    }

    public func updateCardStatus(cardId: String, status: CardStatus) async throws -> BankSnapshot {
        struct CardPatchPayload: Encodable {
            let cardId: String
            let status: CardStatus
        }
        let (data, response) = try await sendJSON(
            path: "/api/cards",
            method: "PATCH",
            body: CardPatchPayload(cardId: cardId, status: status)
        )
        return try decodeSnapshotEnvelope(data: data, response: response)
    }

    public func createPaymentRequest(_ command: CreatePaymentRequestCommand) async -> PaymentRequestResult {
        struct CreatePayload: Encodable {
            let action = "create"
            let target: String
            let amount: TokenAmount
            let description: String
        }
        return await postPaymentRequest(CreatePayload(
            target: command.target,
            amount: command.amount,
            description: command.description
        ))
    }

    public func approvePaymentRequest(_ command: ApprovePaymentRequestCommand) async -> PaymentRequestResult {
        struct ApprovePayload: Encodable {
            let action = "approve"
            let paymentRequestId: String
            let from: String
            let stepUpConfirmed: Bool
        }
        return await postPaymentRequest(ApprovePayload(
            paymentRequestId: command.paymentRequestId,
            from: command.from,
            stepUpConfirmed: command.stepUpConfirmed
        ))
    }

    public func declinePaymentRequest(id: String) async -> PaymentRequestResult {
        struct DeclinePayload: Encodable {
            let action = "decline"
            let paymentRequestId: String
        }
        return await postPaymentRequest(DeclinePayload(paymentRequestId: id))
    }

    public func cancelPaymentRequest(id: String) async -> PaymentRequestResult {
        struct CancelPayload: Encodable {
            let action = "cancel"
            let paymentRequestId: String
        }
        return await postPaymentRequest(CancelPayload(paymentRequestId: id))
    }

    public func resetAllRegisters() async throws -> BankSnapshot {
        struct ResetPayload: Encodable {
            let confirmation = "RESET ALL REGISTERS"
        }
        let (data, response) = try await sendJSON(
            path: "/api/reset",
            method: "POST",
            body: ResetPayload()
        )
        return try decodeSnapshotEnvelope(data: data, response: response)
    }

    // MARK: - HTTP Helpers

    private func endpoint(_ path: String) -> URL {
        let trimmed = path.hasPrefix("/") ? String(path.dropFirst()) : path
        return baseURL.appendingPathComponent(trimmed)
    }

    private func sendJSON<Body: Encodable>(
        path: String,
        method: String,
        body: Body
    ) async throws -> (Data, HTTPURLResponse) {
        var request = URLRequest(url: endpoint(path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try encoder.encode(body)
        return try await execute(request)
    }

    private func execute(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw BankDataSourceError.network(error.localizedDescription)
        }
        guard let http = response as? HTTPURLResponse else {
            throw BankDataSourceError.invalidResponse
        }
        return (data, http)
    }

    private func decodeSnapshotEnvelope(data: Data, response: HTTPURLResponse) throws -> BankSnapshot {
        struct Envelope: Decodable {
            let snapshot: BankSnapshot
        }
        if response.statusCode == 401 {
            throw BankDataSourceError.unauthenticated
        }
        guard (200...299).contains(response.statusCode) else {
            throw BankDataSourceError.serverError(
                statusCode: response.statusCode,
                message: decodeErrorMessage(from: data)
            )
        }
        do {
            return try decoder.decode(Envelope.self, from: data).snapshot
        } catch {
            throw BankDataSourceError.invalidResponse
        }
    }

    private func decodeTransferResult(data: Data, statusCode: Int) -> TransferResult {
        struct WireResult: Decodable {
            let kind: String
            let snapshot: BankSnapshot?
        }
        guard (200...299).contains(statusCode) || statusCode == 409,
              let wire = try? decoder.decode(WireResult.self, from: data)
        else {
            return .failure(.network)
        }
        if wire.kind == "ok", let snapshot = wire.snapshot {
            return .ok(snapshot)
        }
        if let failure = TransferFailure(rawValue: wire.kind) {
            return .failure(failure)
        }
        return .failure(.network)
    }

    private struct PaymentRequestWireResult: Decodable {
        let kind: String
        let snapshot: BankSnapshot?
        let request: PaymentRequest?
    }

    private func postPaymentRequest<Body: Encodable>(_ body: Body) async -> PaymentRequestResult {
        do {
            let (data, response) = try await sendJSON(path: "/api/requests", method: "POST", body: body)
            guard (200...299).contains(response.statusCode) || response.statusCode == 409,
                  let wire = try? decoder.decode(PaymentRequestWireResult.self, from: data)
            else {
                return .failure(.network)
            }
            if wire.kind == "ok", let snapshot = wire.snapshot, let req = wire.request {
                return .ok(snapshot: snapshot, request: req)
            }
            if let failure = PaymentRequestFailure(rawValue: wire.kind) {
                return .failure(failure)
            }
            return .failure(.network)
        } catch {
            return .failure(.network)
        }
    }

    private func decodeErrorMessage(from data: Data) -> String? {
        struct ErrorBody: Decodable {
            let error: String?
        }
        return try? decoder.decode(ErrorBody.self, from: data).error
    }
}
