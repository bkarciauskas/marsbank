import type {
  Account,
  BankSnapshot,
  CardStatus,
  CreditAccount,
  DepositAccount,
  OffsetAccount,
  PayIdTransferCommand,
  Transaction,
  TransferCommand,
  TransferResult,
} from "./domain";
import type { AccountId, CardId } from "./ids";
import { txnId } from "./ids";
import type { LoanPosition } from "./loan-projection";
import { addTokens, subtractTokens, tokens, type TokenAmount } from "./money";
import { payIdLabel } from "./payid";
import { latestPostedTime, LEDGER_SOL, solIndex } from "./sol";

/**
 * Risk controls on PayID sends. Only PayID sends leave the resident's register;
 * moves between a resident's own accounts are not limited.
 *
 * - SOL_SEND_LIMIT: 250,000 tokens of PayID sends per sol, about five of the
 *   seeded 48,000-token payrolls. Everyday sends fit; a hijacked session cannot
 *   drain a billion-token register in one sol.
 * - STEP_UP_THRESHOLD: a send above 50,000 tokens (about one payroll) needs an
 *   explicit confirmation on the review step. The ledger rejects it without one.
 *
 * A sol is one earth-day rolling over at 00:00 UTC (`solIndex` in lib/sol.ts).
 */
export const SOL_SEND_LIMIT = tokens(250_000);
export const STEP_UP_THRESHOLD = tokens(50_000);

export function needsStepUp(amount: TokenAmount): boolean {
  return amount > STEP_UP_THRESHOLD;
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

/** Deposit balances against habitat-loan remaining and credit owing. */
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
  /** Share of the limit owed, in hundredths of a percent, rounded half up. */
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

export type CreditSpendEntry = {
  id: Transaction["id"];
  description: string;
  amount: TokenAmount;
  postedOn: string;
  /** Share of current-sol spend in basis points (0..10_000), rounded half up. */
  shareBasisPoints: number;
};

export type CreditSolSpend = {
  sol: number;
  currentSolTotal: TokenAmount;
  entries: CreditSpendEntry[];
  earlierTotal: TokenAmount;
  earlierCount: number;
};

export function creditSolSpend(
  transactions: readonly Transaction[],
  accountId: AccountId,
): CreditSolSpend {
  const accountTxns = transactions.filter(
    (transaction) => transaction.accountId === accountId,
  );
  if (accountTxns.length === 0) {
    return {
      sol: LEDGER_SOL,
      currentSolTotal: tokens(0),
      entries: [],
      earlierTotal: tokens(0),
      earlierCount: 0,
    };
  }

  const latestPostedAt = latestPostedTime(
    accountTxns.map((transaction) => transaction.postedOn),
  );
  const currentSol = solIndex(latestPostedAt);

  const currentDebits: Transaction[] = [];
  let currentSolTotal = tokens(0);
  let earlierTotal = tokens(0);
  let earlierCount = 0;

  for (const transaction of accountTxns) {
    if (transaction.direction !== "debit") continue;
    if (solIndex(Date.parse(transaction.postedOn)) === currentSol) {
      currentDebits.push(transaction);
      currentSolTotal = addTokens(currentSolTotal, transaction.amount);
    } else {
      earlierTotal = addTokens(earlierTotal, transaction.amount);
      earlierCount += 1;
    }
  }

  currentDebits.sort(
    (left, right) => Date.parse(right.postedOn) - Date.parse(left.postedOn),
  );

  const entries: CreditSpendEntry[] = currentDebits.map((transaction) => ({
    id: transaction.id,
    description: transaction.description,
    amount: transaction.amount,
    postedOn: transaction.postedOn,
    shareBasisPoints:
      currentSolTotal > 0
        ? Math.round((transaction.amount * 10_000) / currentSolTotal)
        : 0,
  }));

  return {
    sol: LEDGER_SOL,
    currentSolTotal,
    entries,
    earlierTotal,
    earlierCount,
  };
}

export function accountCoordinates(
  account: Pick<Account, "branch" | "number">,
): string {
  return `${account.branch} · ${account.number}`;
}

export function settlementSourceAccount(
  accounts: readonly Account[],
  targetAccountId: AccountId,
  amount?: TokenAmount,
): DepositAccount | OffsetAccount | undefined {
  const eligible = accounts.filter(
    (account): account is DepositAccount | OffsetAccount =>
      account.id !== targetAccountId &&
      (account.kind === "transaction" ||
        account.kind === "savings" ||
        account.kind === "offset"),
  );
  if (eligible.length === 0) return undefined;
  if (amount === undefined || amount <= 0) return eligible[0];
  return (
    eligible.find((account) => availableBalance(account) >= amount) ??
    eligible.reduce((best, candidate) =>
      availableBalance(candidate) > availableBalance(best) ? candidate : best,
    )
  );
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
  return {
    ...snapshot,
    revision: snapshot.revision + 1,
    accounts: snapshot.accounts.map((account) =>
      account.id === credited.id ? credited : account,
    ),
    transactions: [
      {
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
      },
      ...snapshot.transactions,
    ],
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
