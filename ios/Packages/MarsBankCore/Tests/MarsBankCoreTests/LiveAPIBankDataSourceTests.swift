import Foundation
@testable import MarsBankCore
import XCTest

final class LiveAPIBankDataSourceTests: XCTestCase {
    private let baseURL = URL(string: "https://marsbank.example")!

    private func makeSession() -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [MockURLProtocol.self]
        return URLSession(configuration: config)
    }

    override func tearDown() {
        MockURLProtocol.reset()
        super.tearDown()
    }

    func testSignInAndLoadRegisterDecodesWebWireSnapshot() async throws {
        let cameronSnapshot = SeedResidents.snapshot(for: SeedResidents.cameron)
        let registerBody = try JSONEncoder().encode(["snapshot": cameronSnapshot])

        MockURLProtocol.setHandler { request in
            let path = request.url?.path ?? ""
            if path == "/api/session" && request.httpMethod == "POST" {
                let body = Self.bodyJSON(from: request)
                XCTAssertEqual(body?["email"] as? String, "cameron@marsbank.mars")
                XCTAssertEqual(body?["password"] as? String, "Olympus!2026")
                return (200, Data("{\"ok\":true}".utf8))
            }
            if path == "/api/register" && request.httpMethod == "GET" {
                return (200, registerBody)
            }
            XCTFail("Unexpected request: \(request.httpMethod ?? "") \(path)")
            return (500, Data())
        }

        let client = LiveAPIBankDataSource(baseURL: baseURL, session: makeSession())
        let snapshot = try await client.signIn(email: "cameron@marsbank.mars", password: "Olympus!2026")
        XCTAssertEqual(snapshot.customer.memberId, "MB-104821")
        XCTAssertEqual(snapshot.accounts.count, 5)
    }

    func testSignInUnauthorizedThrowsInvalidCredentials() async {
        MockURLProtocol.setHandler { _ in
            (401, Data("{\"error\":\"Bad credentials\"}".utf8))
        }
        let client = LiveAPIBankDataSource(baseURL: baseURL, session: makeSession())
        do {
            _ = try await client.signIn(email: "cameron@marsbank.mars", password: "wrong")
            XCTFail("Expected invalidCredentials error")
        } catch let error as BankDataSourceError {
            XCTAssertEqual(error, .invalidCredentials)
        } catch {
            XCTFail("Unexpected error: \(error)")
        }
    }

    func testOwnAndPayIdTransfersMatchNextJsWireContract() async throws {
        let updatedSnapshot = SeedResidents.snapshot(for: SeedResidents.cameron)
        let okPayload = try JSONEncoder().encode(OkTransferEnvelope(snapshot: updatedSnapshot))

        MockURLProtocol.setHandler { request in
            XCTAssertEqual(request.url?.path, "/api/transfers")
            XCTAssertEqual(request.httpMethod, "POST")
            let body = Self.bodyJSON(from: request)
            let kind = body?["kind"] as? String
            if kind == "own" {
                XCTAssertEqual(body?["requestId"] as? String, "req-own-12345678")
                XCTAssertEqual(body?["from"] as? String, "acc-everyday")
                XCTAssertEqual(body?["to"] as? String, "acc-reserve")
                XCTAssertEqual(body?["amount"] as? Int, 5_000)
                return (200, okPayload)
            }
            if kind == "payid" {
                XCTAssertEqual(body?["stepUpConfirmed"] as? Bool, false)
                return (409, Data("{\"kind\":\"step-up-required\"}".utf8))
            }
            return (400, Data())
        }

        let client = LiveAPIBankDataSource(baseURL: baseURL, session: makeSession())

        let ownResult = await client.transfer(
            TransferCommand(from: "acc-everyday", to: "acc-reserve", amount: TokenAmount(5_000), description: "Move"),
            requestId: "req-own-12345678"
        )
        XCTAssertEqual(ownResult, .ok(updatedSnapshot))

        let payIdResult = await client.sendPayId(
            PayIdTransferCommand(
                from: "acc-everyday",
                amount: TokenAmount(60_000),
                description: "Big send",
                payee: ResolvedPayId(scheme: .cursor, id: "@cursor", displayName: "Cursor", institution: "Cursor"),
                stepUpConfirmed: false
            ),
            requestId: "req-payid-12345678"
        )
        XCTAssertEqual(payIdResult, .failure(.stepUpRequired))
    }

    func testCardPatchPaymentRequestsAndResetEndpoints() async throws {
        let cameron = SeedResidents.snapshot(for: SeedResidents.cameron)
        let snapshotEnvelope = try JSONEncoder().encode(["snapshot": cameron])
        let sampleRequest = PaymentRequest(
            id: "req-1",
            requesterSlug: "cameron",
            requesterName: "Cameron",
            requesterEmail: "cameron@marsbank.mars",
            payerSlug: "ben",
            payerName: "Ben",
            payerEmail: "ben@marsbank.mars",
            amount: TokenAmount(2_500),
            description: "Lunch",
            createdAt: "2026-08-25T12:00:00.000Z",
            status: .open
        )
        let requestEnvelope = try JSONEncoder().encode(OkRequestEnvelope(snapshot: cameron, request: sampleRequest))

        MockURLProtocol.setHandler { request in
            switch (request.httpMethod, request.url?.path) {
            case ("PATCH", "/api/cards"):
                let body = Self.bodyJSON(from: request)
                XCTAssertEqual(body?["cardId"] as? String, "card-everyday")
                XCTAssertEqual(body?["status"] as? String, "frozen")
                return (200, snapshotEnvelope)
            case ("POST", "/api/requests"):
                let body = Self.bodyJSON(from: request)
                XCTAssertEqual(body?["action"] as? String, "create")
                XCTAssertEqual(body?["target"] as? String, "@ben")
                return (200, requestEnvelope)
            case ("POST", "/api/reset"):
                let body = Self.bodyJSON(from: request)
                XCTAssertEqual(body?["confirmation"] as? String, "RESET ALL REGISTERS")
                return (200, snapshotEnvelope)
            case ("DELETE", "/api/session"):
                return (200, Data("{\"ok\":true}".utf8))
            default:
                XCTFail("Unexpected \(request.httpMethod ?? "") \(request.url?.path ?? "")")
                return (500, Data())
            }
        }

        let client = LiveAPIBankDataSource(baseURL: baseURL, session: makeSession())
        _ = try await client.updateCardStatus(cardId: "card-everyday", status: .frozen)
        let reqResult = await client.createPaymentRequest(
            CreatePaymentRequestCommand(target: "@ben", amount: TokenAmount(2_500), description: "Lunch")
        )
        XCTAssertEqual(reqResult, .ok(snapshot: cameron, request: sampleRequest))
        _ = try await client.resetAllRegisters()
        try await client.signOut()
    }

    func testDecodesMinimalWebJSONWithoutOptionalFields() throws {
        // Mirrors exact Next.js `/api/register` JSON shape (no `controls` on Card, no `paymentRequests`).
        let json = """
        {
          "snapshot": {
            "customer": {
              "id": "customer-cameron",
              "email": "cameron@marsbank.mars",
              "displayName": "Cameron",
              "memberId": "MB-104821",
              "initials": "CH"
            },
            "revision": 3,
            "accounts": [
              {
                "kind": "offset",
                "id": "acc-everyday",
                "name": "Sol Account",
                "productName": "Mars Bank Sol Offset Account",
                "branch": "MARS-001",
                "number": "1038 4821",
                "openedOn": "2024-02-12",
                "available": 1000184220,
                "current": 1000184220,
                "linkedLoanId": "acc-habitat-loan"
              },
              {
                "kind": "credit",
                "id": "acc-credit",
                "name": "Expedition Credit",
                "productName": "Mars Bank Expedition Credit Line",
                "branch": "MARS-001",
                "number": "•••• 9072",
                "openedOn": "2025-03-01",
                "limit": 50000000,
                "owed": 82640
              }
            ],
            "cards": [
              {
                "id": "card-everyday",
                "accountId": "acc-everyday",
                "last4": "4821",
                "holderName": "CAMERON HUYSMANS",
                "expiry": "09/30",
                "status": "active",
                "form": "physical"
              }
            ],
            "transactions": []
          }
        }
        """
        struct Envelope: Decodable { let snapshot: BankSnapshot }
        let decoded = try JSONDecoder().decode(Envelope.self, from: Data(json.utf8)).snapshot
        XCTAssertEqual(decoded.accounts.count, 2)
        XCTAssertEqual(decoded.cards.first?.controls, .default)
        XCTAssertTrue(decoded.paymentRequests.isEmpty)
    }

    // MARK: - Helpers

    private struct OkTransferEnvelope: Encodable {
        let kind = "ok"
        let snapshot: BankSnapshot
    }

    private struct OkRequestEnvelope: Encodable {
        let kind = "ok"
        let snapshot: BankSnapshot
        let request: PaymentRequest
    }

    private static func bodyJSON(from request: URLRequest) -> [String: Any]? {
        let data: Data?
        if let direct = request.httpBody {
            data = direct
        } else if let stream = request.httpBodyStream {
            stream.open()
            defer { stream.close() }
            var buffer = [UInt8](repeating: 0, count: 4096)
            var collected = Data()
            while stream.hasBytesAvailable {
                let read = stream.read(&buffer, maxLength: buffer.count)
                if read > 0 { collected.append(buffer, count: read) } else { break }
            }
            data = collected
        } else {
            data = nil
        }
        guard let data else { return nil }
        return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    }
}

private final class MockURLProtocol: URLProtocol, @unchecked Sendable {
    private final class HandlerBox: @unchecked Sendable {
        private let lock = NSLock()
        private var current: (@Sendable (URLRequest) throws -> (Int, Data))?

        func set(_ handler: (@Sendable (URLRequest) throws -> (Int, Data))?) {
            lock.lock()
            defer { lock.unlock() }
            current = handler
        }

        func get() -> (@Sendable (URLRequest) throws -> (Int, Data))? {
            lock.lock()
            defer { lock.unlock() }
            return current
        }
    }

    private static let box = HandlerBox()

    static func setHandler(_ newHandler: @escaping @Sendable (URLRequest) throws -> (Int, Data)) {
        box.set(newHandler)
    }

    static func reset() {
        box.set(nil)
    }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let activeHandler = MockURLProtocol.box.get() else {
            client?.urlProtocol(self, didFailWithError: URLError(.badServerResponse))
            return
        }
        do {
            let (statusCode, data) = try activeHandler(request)
            let response = HTTPURLResponse(
                url: request.url ?? URL(string: "https://marsbank.example")!,
                statusCode: statusCode,
                httpVersion: "HTTP/1.1",
                headerFields: ["Content-Type": "application/json"]
            )!
            client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: data)
            client?.urlProtocolDidFinishLoading(self)
        } catch {
            client?.urlProtocol(self, didFailWithError: error)
        }
    }

    override func stopLoading() {}
}
