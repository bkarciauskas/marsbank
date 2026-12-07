import type {
  Account,
  BankSnapshot,
  CardStatus,
  CreditAccount,
  DepositAccount,
  OffsetAccount,
  PayIdCredit,
  PayIdTransferCommand,
  Transaction,
  TransferCommand,
  TransferResult,
} from "./domain";
import type { AccountId, CardId } from "./ids";
import { txnId } from "./ids";
import type { LoanPosition } from "./loan-projection";
import {
  addTokens,
  parseTokenInput,
  subtractTokens,
  tokens,
  type TokenAmount,
} from "./money";
import { payIdLabel } from "./payid";
import { solIndex } from "./sol";

export const SOL_SEND_LIMIT = tokens(250_000);
export const PAYID_STEP_UP_THRESHOLD = tokens(50_000);
export const TRANSFER_NOTE_MAX_LENGTH = 60;

export function needsStepUp(amount: TokenAmount): boolean {
  return amount > PAYID_STEP_UP_THRESHOLD;
}

export function isPayIdCredit(
  transaction: Transaction,
): transaction is PayIdCredit {
  return transaction.direction === "credit" && transaction.payee !== undefined;
}

export function sentThisSol(snapshot: BankSnapshot, now: Date): TokenAmount {
  const sol = solIndex(now.getTime());
  return snapshot.transactions.reduce(
    (total, transaction) =>
      transaction.payee &&
      solIndex(Date.parse(transaction.postedOn)) === sol
        ? addTokens(total, transaction.amount)
        : total,
    tokens(0),
  );
}

export function solSendRemaining(
  snapshot: BankSnapshot,
  now: Date,
): TokenAmount {
  return tokens(Math.max(0, SOL_SEND_LIMIT - sentThisSol(snapshot, now)));
}

export type RegisterPosition = {
  onHand: TokenAmount;
  owing: TokenAmount;
  net: TokenAmount;
};

export function registerPosition(accounts: readonly Account[]): RegisterPosition {
  let onHand = tokens(0);
  let owing = tokens(0);
  for (const account of accounts) {
    switch (account.kind) {
      case "transaction":
      case "savings":
      case "offset":
        onHand = addTokens(onHand, account.current);
        break;
      case "credit":
        owing = addTokens(owing, account.owed);
        break;
      case "loan":
        owing = addTokens(owing, account.remaining);
        break;
    }
  }
  return { onHand, owing, net: subtractTokens(onHand, owing) };
}

export function availableBalance(account: Account): TokenAmount {
  switch (account.kind) {
    case "transaction":
    case "savings":
    case "offset":
      return account.available;
    case "credit":
      return subtractTokens(account.limit, account.owed);
    case "loan":
      return tokens(0);
  }
}

export type CreditUtilisation = {
  owed: TokenAmount;
  available: TokenAmount;
  limit: TokenAmount;
  basisPoints: number;
};

export function creditUtilisation(account: CreditAccount): CreditUtilisation {
  return {
    owed: account.owed,
    available: availableBalance(account),
    limit: account.limit,
    basisPoints:
      account.limit > 0
        ? Math.round((account.owed * 10_000) / account.limit)
        : 0,
  };
}

export type FundingAccount = DepositAccount | OffsetAccount;

export function settlementSource(
  accounts: readonly Account[],
  owed: TokenAmount,
): FundingAccount | null {
  const funding = accounts.filter(
    (account): account is FundingAccount =>
      account.kind === "transaction" ||
      account.kind === "savings" ||
      account.kind === "offset",
  );
  if (owed > 0) {
    const covering = funding.find((account) => account.available >= owed);
    if (covering) return covering;
  }
  let best: FundingAccount | null = null;
  for (const account of funding) {
    if (account.available > 0 && (!best || account.available > best.available)) {
      best = account;
    }
  }
  return best;
}

export function canClearBalance(
  source: FundingAccount | null,
  owed: TokenAmount,
): boolean {
  return owed > 0 && source !== null && source.available >= owed;
}

export type TransferPrefill = {
  destination: "own" | "payid";
  from: AccountId;
  to: AccountId;
  amountInput: string;
  description: string;
};

export function resolveTransferPrefill(
  accounts: readonly Account[],
  query: {
    from?: string | null;
    to?: string | null;
    amount?: string | null;
    note?: string | null;
  },
): TransferPrefill {
  const sources = accounts.filter((account) => account.kind !== "loan");
  const fallbackSource = sources[0];
  if (!fallbackSource) {
    throw new Error("This register has no account that can send tokens.");
  }

  const validTo = accounts.find((account) => account.id === query.to);
  const validFrom = sources.find((account) => account.id === query.from);
  const from =
    validFrom && validFrom.id !== validTo?.id
      ? validFrom.id
      : (sources.find((account) => account.id !== validTo?.id)?.id ??
        fallbackSource.id);
  const to =
    validTo && validTo.id !== from
      ? validTo.id
      : (accounts.find((account) => account.id !== from)?.id ??
        fallbackSource.id);
  const parsedAmount = parseTokenInput(query.amount ?? "");
  const amountInput =
    parsedAmount !== null && parsedAmount > 0 ? String(parsedAmount) : "";
  const description = (query.note ?? "")
    .trim()
    .slice(0, TRANSFER_NOTE_MAX_LENGTH);

  return {
    destination: validTo ? "own" : "payid",
    from,
    to,
    amountInput,
    description,
  };
}

export function displayBalance(account: Account): TokenAmount {
  switch (account.kind) {
    case "transaction":
    case "savings":
    case "offset":
      return account.current;
    case "credit":
      return account.owed;
    case "loan":
      return account.remaining;
  }
}

function debit(account: Account, amount: TokenAmount): Account | null {
  switch (account.kind) {
    case "transaction":
    case "savings":
      if (account.available < amount) return null;
      return {
        ...account,
        available: subtractTokens(account.available, amount),
        current: subtractTokens(account.current, amount),
      };
    case "offset":
      if (account.available < amount) return null;
      return {
        ...account,
        available: subtractTokens(account.available, amount),
        current: subtractTokens(account.current, amount),
      };
    case "credit":
      if (addTokens(account.owed, amount) > account.limit) return null;
      return { ...account, owed: addTokens(account.owed, amount) };
    case "loan":
      return null;
  }
}

function credit(account: Account, amount: TokenAmount): Account {
  switch (account.kind) {
    case "transaction":
    case "savings":
      return {
        ...account,
        available: addTokens(account.available, amount),
        current: addTokens(account.current, amount),
      };
    case "offset":
      return {
        ...account,
        available: addTokens(account.available, amount),
        current: addTokens(account.current, amount),
      };
    case "credit":
      return { ...account, owed: tokens(Math.max(0, account.owed - amount)) };
    case "loan":
      return {
        ...account,
        remaining: tokens(Math.max(0, account.remaining - amount)),
      };
  }
}

export function applyTransfer(
  snapshot: BankSnapshot,
  command: TransferCommand,
  now = new Date(),
): TransferResult {
  if (command.from === command.to) return { kind: "same-account" };
  if (command.amount <= 0) return { kind: "amount-not-positive" };

  const source = snapshot.accounts.find((account) => account.id === command.from);
  const destination = snapshot.accounts.find(
    (account) => account.id === command.to,
  );
  if (!source || !destination) return { kind: "unknown-account" };
  if (source.kind === "loan") return { kind: "loan-not-source" };

  const debited = debit(source, command.amount);
  if (!debited) {
    return source.kind === "credit"
      ? { kind: "credit-limit" }
      : { kind: "insufficient-funds" };
  }

  const credited = credit(destination, command.amount);
  const transferId = `${now.getTime()}-${command.from}-${command.to}`;
  const description = command.description.trim() || `Transfer to ${destination.name}`;

  return {
    kind: "ok",
    snapshot: {
      ...snapshot,
      revision: snapshot.revision + 1,
      accounts: snapshot.accounts.map((account) => {
        if (account.id === debited.id) return debited;
        if (account.id === credited.id) return credited;
        return account;
      }),
      transactions: [
        {
          id: txnId(`${transferId}-out`),
          accountId: source.id,
          postedOn: now.toISOString(),
          description,
          amount: command.amount,
          direction: "debit",
          counterpartyAccountId: destination.id,
        },
        {
          id: txnId(`${transferId}-in`),
          accountId: destination.id,
          postedOn: now.toISOString(),
          description: `Transfer from ${source.name}`,
          amount: command.amount,
          direction: "credit",
          counterpartyAccountId: source.id,
        },
        ...snapshot.transactions,
      ],
    },
  };
}

export function applyPayIdTransfer(
  snapshot: BankSnapshot,
  command: PayIdTransferCommand,
  now = new Date(),
): TransferResult {
  if (!command.payee.id) return { kind: "invalid-payid" };
  if (command.amount <= 0) return { kind: "amount-not-positive" };

  const source = snapshot.accounts.find((account) => account.id === command.from);
  if (!source) return { kind: "unknown-account" };
  if (source.kind === "loan") return { kind: "loan-not-source" };
  if (command.amount > solSendRemaining(snapshot, now)) {
    return { kind: "sol-limit" };
  }
  if (needsStepUp(command.amount) && !command.stepUpConfirmed) {
    return { kind: "step-up-required" };
  }

  const debited = debit(source, command.amount);
  if (!debited) {
    return source.kind === "credit"
      ? { kind: "credit-limit" }
      : { kind: "insufficient-funds" };
  }

  const transferId = `${now.getTime()}-${command.from}-${command.payee.id}`;
  const description =
    command.description.trim() ||
    `${payIdLabel(command.payee)} · ${command.payee.displayName}`;

  return {
    kind: "ok",
    snapshot: {
      ...snapshot,
      revision: snapshot.revision + 1,
      accounts: snapshot.accounts.map((account) =>
        account.id === debited.id ? debited : account,
      ),
      transactions: [
        {
          id: txnId(`${transferId}-out`),
          accountId: source.id,
          postedOn: now.toISOString(),
          description,
          amount: command.amount,
          direction: "debit",
          payee: command.payee,
        },
        ...snapshot.transactions,
      ],
    },
  };
}

export function applyIncomingResidentTransfer(
  snapshot: BankSnapshot,
  {
    amount,
    description,
    requestId,
    senderEmail,
    senderName,
  }: {
    amount: TokenAmount;
    description: string;
    requestId: string;
    senderEmail: string;
    senderName: string;
  },
  now = new Date(),
): BankSnapshot {
  const destination = snapshot.accounts.find(
    (account) => account.id === "acc-everyday",
  );
  if (!destination || destination.kind === "loan") {
    return snapshot;
  }

  const credited = credit(destination, amount);
  const received: PayIdCredit = {
    id: txnId(`${requestId}-in`),
    accountId: destination.id,
    postedOn: now.toISOString(),
    description: description.trim() || `Transfer from ${senderName}`,
    amount,
    direction: "credit",
    payee: {
      scheme: "payid",
      id: senderEmail,
      displayName: senderName,
      institution: "Mars Bank",
    },
  };
  return {
    ...snapshot,
    revision: snapshot.revision + 1,
    accounts: snapshot.accounts.map((account) =>
      account.id === credited.id ? credited : account,
    ),
    transactions: [received, ...snapshot.transactions],
  };
}

export function setCardStatus(
  snapshot: BankSnapshot,
  cardId: CardId,
  status: CardStatus,
): BankSnapshot {
  return {
    ...snapshot,
    revision: snapshot.revision + 1,
    cards: snapshot.cards.map((card) =>
      card.id === cardId ? { ...card, status } : card,
    ),
  };
}

export function accountById(
  snapshot: BankSnapshot,
  accountId: AccountId,
): Account | undefined {
  return snapshot.accounts.find((account) => account.id === accountId);
}

export function offsetAccounts(
  snapshot: BankSnapshot,
  loanId: AccountId,
): OffsetAccount[] {
  return snapshot.accounts.filter(
    (account): account is OffsetAccount =>
      account.kind === "offset" && account.linkedLoanId === loanId,
  );
}

export function offsetTotal(
  snapshot: BankSnapshot,
  loanId: AccountId,
): TokenAmount {
  return tokens(
    offsetAccounts(snapshot, loanId).reduce(
      (total, account) => total + account.current,
      0,
    ),
  );
}

export function loanPosition(
  snapshot: BankSnapshot,
  loanId: AccountId,
): LoanPosition | undefined {
  const loan = accountById(snapshot, loanId);
  if (loan?.kind !== "loan") return undefined;
  return { remaining: loan.remaining, offset: offsetTotal(snapshot, loanId) };
}
