import type { Account, Transaction } from "@/lib/domain";
import type { AccountId } from "@/lib/ids";

function accountNeedles(accounts: readonly Account[]): Map<AccountId, string[]> {
  return new Map(
    accounts.map((account) => [
      account.id,
      [account.name, account.productName, account.branch, account.number].map(
        (field) => field.toLowerCase(),
      ),
    ]),
  );
}

export function filterTransactionsForQuery(
  transactions: readonly Transaction[],
  accounts: readonly Account[],
  query: string,
): Transaction[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return [...transactions];
  }

  const needlesByAccount = accountNeedles(accounts);
  return transactions.filter((transaction) => {
    if (transaction.description.toLowerCase().includes(needle)) {
      return true;
    }
    const accountFields = needlesByAccount.get(transaction.accountId);
    return accountFields?.some((field) => field.includes(needle)) ?? false;
  });
}