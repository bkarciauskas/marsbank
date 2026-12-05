import type { BankSnapshot, PaymentRequest } from "./domain";
import type { TxnId } from "./ids";
import type { TokenAmount } from "./money";

export type IncomingTransfer = {
  id: TxnId;
  postedOn: string;
  amount: TokenAmount;
  senderName: string;
  senderEmail: string;
  description: string;
};

export type ReadThrough = string | null;

export function incomingTransfers(snapshot: BankSnapshot): IncomingTransfer[] {
  return snapshot.transactions
    .filter((txn) => txn.direction === "credit" && txn.payee !== undefined)
    .map((txn) => ({
      id: txn.id,
      postedOn: txn.postedOn,
      amount: txn.amount,
      senderName: txn.payee?.displayName ?? "",
      senderEmail: txn.payee?.id ?? "",
      description: txn.description,
    }))
    .sort((left, right) => right.postedOn.localeCompare(left.postedOn));
}

export function isUnread(
  transfer: IncomingTransfer,
  readThrough: ReadThrough,
): boolean {
  return readThrough === null || transfer.postedOn > readThrough;
}

export function unreadCount(
  feed: readonly IncomingTransfer[],
  readThrough: ReadThrough,
): number {
  return feed.filter((transfer) => isUnread(transfer, readThrough)).length;
}

export function markAllRead(
  feed: readonly IncomingTransfer[],
  readThrough: ReadThrough,
): ReadThrough {
  const newest = feed.reduce<ReadThrough>(
    (latest, transfer) =>
      latest === null || transfer.postedOn > latest ? transfer.postedOn : latest,
    null,
  );
  if (newest === null) return readThrough;
  if (readThrough === null) return newest;
  return newest > readThrough ? newest : readThrough;
}

export function openIncomingRequests(snapshot: BankSnapshot): PaymentRequest[] {
  const email = snapshot.customer.email.trim().toLowerCase();
  return (snapshot.paymentRequests ?? [])
    .filter(
      (request) =>
        request.status === "open" &&
        request.payerEmail.trim().toLowerCase() === email,
    )
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function outgoingRequests(snapshot: BankSnapshot): PaymentRequest[] {
  const email = snapshot.customer.email.trim().toLowerCase();
  return (snapshot.paymentRequests ?? [])
    .filter(
      (request) => request.requesterEmail.trim().toLowerCase() === email,
    )
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function bellBadgeCount(
  feed: readonly IncomingTransfer[],
  readThrough: ReadThrough,
  openRequests: readonly PaymentRequest[],
): number {
  return unreadCount(feed, readThrough) + openRequests.length;
}
