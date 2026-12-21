import Foundation

public struct RegisterPosition: Equatable, Hashable, Sendable {
    public let onHand: TokenAmount
    public let owing: TokenAmount
    public let net: TokenAmount
}

public struct CreditUtilisation: Equatable, Hashable, Sendable {
    public let owed: TokenAmount
    public let available: TokenAmount
    public let limit: TokenAmount
    public let basisPoints: Int
}

public struct SharedTransferOutcome: Equatable, Sendable {
    public let sender: BankSnapshot
    public let recipientSlug: String?
    public let recipient: BankSnapshot?
}

public enum SharedTransferResult: Equatable, Sendable {
    case ok(SharedTransferOutcome)
    case failure(TransferFailure)
}

public struct SharedPaymentRequestOutcome: Equatable, Sendable {
    public let actor: BankSnapshot
    public let counterpartySlug: String
    public let counterparty: BankSnapshot
    public let request: PaymentRequest
}

public enum SharedPaymentRequestResult: Equatable, Sendable {
    case ok(SharedPaymentRequestOutcome)
    case failure(PaymentRequestFailure)
}

/// Pure ledger calculations and mutations mirroring `lib/ledger.ts` and `lib/shared-ledger.ts`,
/// including fixes for known demo bugs (`MARS-23` overpayment guard, `MARS-26` outbound-only sol cap).
public enum LedgerEngine {
    public static let solSendLimit = TokenAmount(250_000)
    public static let payIdStepUpThreshold = TokenAmount(50_000)

    public static func needsStepUp(_ amount: TokenAmount) -> Bool {
        amount > payIdStepUpThreshold
    }

    /// Sums outbound PayID debits only for the current UTC sol (avoids `MARS-26`).
    public static func sentThisSol(in snapshot: BankSnapshot, now: Date) -> TokenAmount {
        let currentSol = SolClock.solIndex(for: now)
        let total = snapshot.transactions.reduce(Int64(0)) { partial, txn in
            guard txn.direction == .debit,
                  txn.payee != nil,
                  let posted = SolClock.parseISO8601(txn.postedOn),
                  SolClock.solIndex(for: posted) == currentSol
            else {
                return partial
            }
            return partial + txn.amount.rawValue
        }
        return TokenAmount(total)
    }

    public static func solSendRemaining(in snapshot: BankSnapshot, now: Date) -> TokenAmount {
        let sent = sentThisSol(in: snapshot, now: now)
        return TokenAmount(max(0, solSendLimit.rawValue - sent.rawValue))
    }

    public static func registerPosition(accounts: [Account]) -> RegisterPosition {
        var onHand: Int64 = 0
        var owing: Int64 = 0
        for account in accounts {
            switch account {
            case .deposit(let dep):
                onHand += dep.current.rawValue
            case .offset(let off):
                onHand += off.current.rawValue
            case .credit(let cred):
                owing += cred.owed.rawValue
            case .loan(let loan):
                owing += loan.remaining.rawValue
            }
        }
        return RegisterPosition(
            onHand: TokenAmount(onHand),
            owing: TokenAmount(owing),
            net: TokenAmount(onHand - owing)
        )
    }

    /// Spendable deposit available total (excludes unused credit and loans, per `AGENTS.md`).
    public static func depositAvailableTotal(accounts: [Account]) -> TokenAmount {
        let total = accounts.reduce(Int64(0)) { partial, account in
            switch account {
            case .deposit(let dep): partial + dep.available.rawValue
            case .offset(let off): partial + off.available.rawValue
            case .credit, .loan: partial
            }
        }
        return TokenAmount(total)
    }

    public static func availableBalance(for account: Account) -> TokenAmount {
        switch account {
        case .deposit(let dep): dep.available
        case .offset(let off): off.available
        case .credit(let cred): cred.limit - cred.owed
        case .loan: .zero
        }
    }

    public static func displayBalance(for account: Account) -> TokenAmount {
        switch account {
        case .deposit(let dep): dep.current
        case .offset(let off): off.current
        case .credit(let cred): cred.owed
        case .loan(let loan): loan.remaining
        }
    }

    public static func creditUtilisation(for account: CreditAccount) -> CreditUtilisation {
        let basisPoints: Int
        if account.limit.rawValue > 0 {
            basisPoints = Int((Double(account.owed.rawValue) * 10_000.0 / Double(account.limit.rawValue)).rounded())
        } else {
            basisPoints = 0
        }
        return CreditUtilisation(
            owed: account.owed,
            available: account.limit - account.owed,
            limit: account.limit,
            basisPoints: basisPoints
        )
    }

    public static func account(id: String, in snapshot: BankSnapshot) -> Account? {
        snapshot.accounts.first { $0.id == id }
    }

    public static func offsetAccounts(forLoan loanId: String, in snapshot: BankSnapshot) -> [OffsetAccount] {
        snapshot.accounts.compactMap { account in
            guard case .offset(let off) = account, off.linkedLoanId == loanId else { return nil }
            return off
        }
    }

    public static func offsetTotal(forLoan loanId: String, in snapshot: BankSnapshot) -> TokenAmount {
        let sum = offsetAccounts(forLoan: loanId, in: snapshot).reduce(Int64(0)) { $0 + $1.current.rawValue }
        return TokenAmount(sum)
    }

    public static func loanPosition(forLoan loanId: String, in snapshot: BankSnapshot) -> LoanPosition? {
        guard case .loan(let loan) = account(id: loanId, in: snapshot) else { return nil }
        return LoanPosition(remaining: loan.remaining, offset: offsetTotal(forLoan: loanId, in: snapshot))
    }

    // MARK: - Own-Account Transfer

    public static func applyTransfer(
        snapshot: BankSnapshot,
        command: TransferCommand,
        now: Date = Date()
    ) -> TransferResult {
        if command.from == command.to { return .failure(.sameAccount) }
        if command.amount <= .zero { return .failure(.amountNotPositive) }

        guard let source = account(id: command.from, in: snapshot),
              let destination = account(id: command.to, in: snapshot)
        else {
            return .failure(.unknownAccount)
        }

        if case .loan = source {
            return .failure(.loanNotSource)
        }

        // Prevent silent overpayment loss on credit or loan accounts (`MARS-23`).
        switch destination {
        case .credit(let cred) where command.amount > cred.owed:
            return .failure(.overpayment)
        case .loan(let loan) where command.amount > loan.remaining:
            return .failure(.overpayment)
        default:
            break
        }

        guard let debited = debit(source, by: command.amount) else {
            if case .credit = source {
                return .failure(.creditLimit)
            }
            return .failure(.insufficientFunds)
        }

        let credited = credit(destination, by: command.amount)
        let timestampMs = Int64((now.timeIntervalSince1970 * 1000.0).rounded())
        let transferId = "\(timestampMs)-\(command.from)-\(command.to)"
        let trimmedDescription = command.description.trimmingCharacters(in: .whitespacesAndNewlines)
        let outDescription = trimmedDescription.isEmpty ? "Transfer to \(destination.name)" : trimmedDescription
        let isoNow = SolClock.formatISO8601(now)

        var next = snapshot
        next.revision += 1
        next.accounts = snapshot.accounts.map { account in
            if account.id == debited.id { return debited }
            if account.id == credited.id { return credited }
            return account
        }
        next.transactions = [
            Transaction(
                id: "\(transferId)-out",
                accountId: source.id,
                postedOn: isoNow,
                description: outDescription,
                amount: command.amount,
                direction: .debit,
                counterpartyAccountId: destination.id
            ),
            Transaction(
                id: "\(transferId)-in",
                accountId: destination.id,
                postedOn: isoNow,
                description: "Transfer from \(source.name)",
                amount: command.amount,
                direction: .credit,
                counterpartyAccountId: source.id
            ),
        ] + snapshot.transactions

        return .ok(next)
    }

    // MARK: - PayID Transfer

    public static func applyPayIdTransfer(
        snapshot: BankSnapshot,
        command: PayIdTransferCommand,
        now: Date = Date()
    ) -> TransferResult {
        let payeeId = command.payee.id.trimmingCharacters(in: .whitespacesAndNewlines)
        if payeeId.isEmpty { return .failure(.invalidPayId) }
        if PayIdDirectory.normalize(payeeId) == PayIdDirectory.normalize(snapshot.customer.email) {
            return .failure(.ownPayId)
        }
        if command.amount <= .zero { return .failure(.amountNotPositive) }

        guard let source = account(id: command.from, in: snapshot) else {
            return .failure(.unknownAccount)
        }
        if case .loan = source {
            return .failure(.loanNotSource)
        }
        if command.amount > solSendRemaining(in: snapshot, now: now) {
            return .failure(.solLimit)
        }
        if needsStepUp(command.amount) && !command.stepUpConfirmed {
            return .failure(.stepUpRequired)
        }

        guard let debited = debit(source, by: command.amount) else {
            if case .credit = source {
                return .failure(.creditLimit)
            }
            return .failure(.insufficientFunds)
        }

        let timestampMs = Int64((now.timeIntervalSince1970 * 1000.0).rounded())
        let transferId = "\(timestampMs)-\(command.from)-\(command.payee.id)"
        let trimmedDescription = command.description.trimmingCharacters(in: .whitespacesAndNewlines)
        let outDescription = trimmedDescription.isEmpty
            ? "\(PayIdDirectory.label(for: command.payee)) · \(command.payee.displayName)"
            : trimmedDescription
        let isoNow = SolClock.formatISO8601(now)

        var next = snapshot
        next.revision += 1
        next.accounts = snapshot.accounts.map { $0.id == debited.id ? debited : $0 }
        next.transactions = [
            Transaction(
                id: "\(transferId)-out",
                accountId: source.id,
                postedOn: isoNow,
                description: outDescription,
                amount: command.amount,
                direction: .debit,
                payee: command.payee
            ),
        ] + snapshot.transactions

        return .ok(next)
    }

    public static func applyIncomingResidentTransfer(
        snapshot: BankSnapshot,
        amount: TokenAmount,
        description: String,
        requestId: String,
        senderEmail: String,
        senderName: String,
        now: Date = Date()
    ) -> BankSnapshot {
        guard let destination = account(id: "acc-everyday", in: snapshot) else { return snapshot }
        if case .loan = destination { return snapshot }

        let credited = credit(destination, by: amount)
        let trimmed = description.trimmingCharacters(in: .whitespacesAndNewlines)
        let received = Transaction(
            id: "\(requestId)-in",
            accountId: destination.id,
            postedOn: SolClock.formatISO8601(now),
            description: trimmed.isEmpty ? "Transfer from \(senderName)" : trimmed,
            amount: amount,
            direction: .credit,
            payee: ResolvedPayId(
                scheme: .payid,
                id: senderEmail,
                displayName: senderName,
                institution: "Mars Bank"
            )
        )

        var next = snapshot
        next.revision += 1
        next.accounts = snapshot.accounts.map { $0.id == credited.id ? credited : $0 }
        next.transactions = [received] + snapshot.transactions
        return next
    }

    public static func applySharedPayIdTransfer(
        sender: BankSnapshot,
        senderSlug: String,
        recipient: BankSnapshot?,
        recipientSlug: String?,
        command: PayIdTransferCommand,
        requestId: String,
        now: Date = Date()
    ) -> SharedTransferResult {
        if let recipientSlug, recipientSlug == senderSlug {
            return .failure(.ownPayId)
        }
        switch applyPayIdTransfer(snapshot: sender, command: command, now: now) {
        case .failure(let error):
            return .failure(error)
        case .ok(let updatedSender):
            guard let recipient, let recipientSlug else {
                return .ok(SharedTransferOutcome(sender: updatedSender, recipientSlug: nil, recipient: nil))
            }
            let updatedRecipient = applyIncomingResidentTransfer(
                snapshot: recipient,
                amount: command.amount,
                description: command.description,
                requestId: requestId,
                senderEmail: sender.customer.email,
                senderName: sender.customer.displayName,
                now: now
            )
            return .ok(SharedTransferOutcome(
                sender: updatedSender,
                recipientSlug: recipientSlug,
                recipient: updatedRecipient
            ))
        }
    }

    // MARK: - Cards

    public static func setCardStatus(
        snapshot: BankSnapshot,
        cardId: String,
        status: CardStatus
    ) -> BankSnapshot {
        var next = snapshot
        next.revision += 1
        next.cards = snapshot.cards.map { card in
            guard card.id == cardId else { return card }
            var updated = card
            updated.status = status
            return updated
        }
        return next
    }

    public static func updateCardControls(
        snapshot: BankSnapshot,
        cardId: String,
        controls: CardControls
    ) -> BankSnapshot {
        var next = snapshot
        next.revision += 1
        next.cards = snapshot.cards.map { card in
            guard card.id == cardId else { return card }
            var updated = card
            updated.controls = controls
            return updated
        }
        return next
    }

    // MARK: - Payment Requests (Mirrors `lib/shared-ledger.ts`)

    public static func applyCreatePaymentRequest(
        id: String,
        requester: BankSnapshot,
        requesterResident: DemoResident,
        payer: BankSnapshot,
        payerResident: DemoResident,
        amount: TokenAmount,
        description: String,
        now: Date = Date()
    ) -> SharedPaymentRequestResult {
        if amount <= .zero { return .failure(.amountNotPositive) }
        if requesterResident.slug == payerResident.slug { return .failure(.ownPayId) }

        let trimmed = String(description.trimmingCharacters(in: .whitespacesAndNewlines).prefix(60))
        let request = PaymentRequest(
            id: id,
            requesterSlug: requesterResident.slug,
            requesterName: requester.customer.displayName,
            requesterEmail: requester.customer.email,
            payerSlug: payerResident.slug,
            payerName: payer.customer.displayName,
            payerEmail: payer.customer.email,
            amount: amount,
            description: trimmed.isEmpty ? "Payment request from \(requester.customer.displayName)" : trimmed,
            createdAt: SolClock.formatISO8601(now),
            status: .open
        )

        var updatedRequester = requester
        updatedRequester.revision += 1
        updatedRequester.paymentRequests = upsert(request, into: requester.paymentRequests)

        var updatedPayer = payer
        updatedPayer.revision += 1
        updatedPayer.paymentRequests = upsert(request, into: payer.paymentRequests)

        return .ok(SharedPaymentRequestOutcome(
            actor: updatedRequester,
            counterpartySlug: payerResident.slug,
            counterparty: updatedPayer,
            request: request
        ))
    }

    public static func applyApprovePaymentRequest(
        command: ApprovePaymentRequestCommand,
        payer: BankSnapshot,
        payerSlug: String,
        requester: BankSnapshot,
        requesterResident: DemoResident,
        now: Date = Date()
    ) -> SharedPaymentRequestResult {
        guard let existing = payer.paymentRequests.first(where: {
            $0.id == command.paymentRequestId && $0.payerSlug == payerSlug
        }) else {
            return .failure(.unknownRequest)
        }
        guard existing.status == .open else {
            return .failure(.requestNotOpen)
        }

        let payIdCommand = PayIdTransferCommand(
            from: command.from,
            amount: existing.amount,
            description: existing.description,
            payee: ResolvedPayId(
                scheme: .payid,
                id: existing.requesterEmail,
                displayName: existing.requesterName,
                institution: "Mars Bank"
            ),
            stepUpConfirmed: command.stepUpConfirmed
        )

        switch applySharedPayIdTransfer(
            sender: payer,
            senderSlug: payerSlug,
            recipient: requester,
            recipientSlug: requesterResident.slug,
            command: payIdCommand,
            requestId: "payreq-\(existing.id)",
            now: now
        ) {
        case .failure(let error):
            return .failure(PaymentRequestFailure(from: error))
        case .ok(let outcome):
            var resolved = existing
            resolved.status = .paid
            resolved.resolvedAt = SolClock.formatISO8601(now)

            var updatedPayer = outcome.sender
            updatedPayer.paymentRequests = upsert(resolved, into: updatedPayer.paymentRequests)

            var updatedRequester = outcome.recipient ?? requester
            updatedRequester.paymentRequests = upsert(resolved, into: updatedRequester.paymentRequests)

            return .ok(SharedPaymentRequestOutcome(
                actor: updatedPayer,
                counterpartySlug: requesterResident.slug,
                counterparty: updatedRequester,
                request: resolved
            ))
        }
    }

    public static func applyDeclinePaymentRequest(
        paymentRequestId: String,
        payer: BankSnapshot,
        payerSlug: String,
        requester: BankSnapshot,
        now: Date = Date()
    ) -> SharedPaymentRequestResult {
        guard let existing = payer.paymentRequests.first(where: {
            $0.id == paymentRequestId && $0.payerSlug == payerSlug
        }) else {
            return .failure(.unknownRequest)
        }
        guard existing.status == .open else {
            return .failure(.requestNotOpen)
        }

        var resolved = existing
        resolved.status = .declined
        resolved.resolvedAt = SolClock.formatISO8601(now)

        var updatedPayer = payer
        updatedPayer.revision += 1
        updatedPayer.paymentRequests = upsert(resolved, into: payer.paymentRequests)

        var updatedRequester = requester
        updatedRequester.revision += 1
        updatedRequester.paymentRequests = upsert(resolved, into: requester.paymentRequests)

        return .ok(SharedPaymentRequestOutcome(
            actor: updatedPayer,
            counterpartySlug: existing.requesterSlug,
            counterparty: updatedRequester,
            request: resolved
        ))
    }

    public static func applyCancelPaymentRequest(
        paymentRequestId: String,
        requester: BankSnapshot,
        requesterSlug: String,
        payer: BankSnapshot,
        now: Date = Date()
    ) -> SharedPaymentRequestResult {
        guard let existing = requester.paymentRequests.first(where: {
            $0.id == paymentRequestId && $0.requesterSlug == requesterSlug
        }) else {
            return .failure(.unknownRequest)
        }
        guard existing.status == .open else {
            return .failure(.requestNotOpen)
        }

        var resolved = existing
        resolved.status = .cancelled
        resolved.resolvedAt = SolClock.formatISO8601(now)

        var updatedRequester = requester
        updatedRequester.revision += 1
        updatedRequester.paymentRequests = upsert(resolved, into: requester.paymentRequests)

        var updatedPayer = payer
        updatedPayer.revision += 1
        updatedPayer.paymentRequests = upsert(resolved, into: payer.paymentRequests)

        return .ok(SharedPaymentRequestOutcome(
            actor: updatedRequester,
            counterpartySlug: existing.payerSlug,
            counterparty: updatedPayer,
            request: resolved
        ))
    }

    // MARK: - Private Debit / Credit

    private static func debit(_ account: Account, by amount: TokenAmount) -> Account? {
        switch account {
        case .deposit(var dep):
            guard dep.available >= amount else { return nil }
            dep.available = dep.available - amount
            dep.current = dep.current - amount
            return .deposit(dep)
        case .offset(var off):
            guard off.available >= amount else { return nil }
            off.available = off.available - amount
            off.current = off.current - amount
            return .offset(off)
        case .credit(var cred):
            guard cred.owed + amount <= cred.limit else { return nil }
            cred.owed = cred.owed + amount
            return .credit(cred)
        case .loan:
            return nil
        }
    }

    private static func credit(_ account: Account, by amount: TokenAmount) -> Account {
        switch account {
        case .deposit(var dep):
            dep.available = dep.available + amount
            dep.current = dep.current + amount
            return .deposit(dep)
        case .offset(var off):
            off.available = off.available + amount
            off.current = off.current + amount
            return .offset(off)
        case .credit(var cred):
            cred.owed = TokenAmount(max(0, cred.owed.rawValue - amount.rawValue))
            return .credit(cred)
        case .loan(var loan):
            loan.remaining = TokenAmount(max(0, loan.remaining.rawValue - amount.rawValue))
            return .loan(loan)
        }
    }

    private static func upsert(_ request: PaymentRequest, into list: [PaymentRequest]) -> [PaymentRequest] {
        if list.contains(where: { $0.id == request.id }) {
            return list.map { $0.id == request.id ? request : $0 }
        }
        return [request] + list
    }
}
