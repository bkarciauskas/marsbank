"use client";

import { ArrowLeft, ArrowLeftRight, Home } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CopyCoordinates } from "@/components/banking/copy-coordinates";
import { CreditUtilisation } from "@/components/banking/credit-utilisation";
import { LoanOffsetPlanner } from "@/components/banking/loan-offset-planner";
import { SpendGroupingPanel } from "@/components/banking/spend-grouping";
import { TransactionList } from "@/components/banking/transaction-list";
import type { Account } from "@/lib/domain";
import { accountCurrentSolSpend } from "@/lib/flow-report";
import {
  availableBalance,
  displayBalance,
  loanPosition,
  offsetAccounts,
} from "@/lib/ledger";
import { formatTokens } from "@/lib/money";
import { latestPostedTime } from "@/lib/sol";
import { useBank } from "@/lib/store";

function heroFigure(account: Account): { label: string; spendable: boolean } {
  switch (account.kind) {
    case "credit":
      return { label: "Owing", spendable: false };
    case "loan":
      return { label: "Remaining", spendable: false };
    case "transaction":
    case "savings":
    case "offset":
      return { label: "Available", spendable: true };
  }
}

export default function AccountDetailPage() {
  const params = useParams<{ accountId: string }>();
  const { snapshot } = useBank();
  const account = snapshot.accounts.find(
    (candidate) => candidate.id === params.accountId,
  );

  if (!account) {
    return (
      <div className="desk">
        <div className="empty-state large">
          <h1>This account is off the register</h1>
          <Link className="desk-primary-action" href="/banking/accounts">
            Return to your token register
          </Link>
        </div>
      </div>
    );
  }

  const transactions = snapshot.transactions.filter(
    (transaction) => transaction.accountId === account.id,
  );
  const registerLatestPostedAt =
    snapshot.transactions.length > 0
      ? latestPostedTime(
          snapshot.transactions.map((transaction) => transaction.postedOn),
        )
      : undefined;
  const linkedLoan =
    account.kind === "offset"
      ? snapshot.accounts.find(
          (candidate) => candidate.id === account.linkedLoanId,
        )
      : undefined;
  const linkedOffsets =
    account.kind === "loan" ? offsetAccounts(snapshot, account.id) : [];
  const position =
    account.kind === "loan" ? loanPosition(snapshot, account.id) : undefined;
  const repaymentSource = linkedOffsets[0];
  const creditSolSpend =
    account.kind === "credit"
      ? accountCurrentSolSpend(snapshot, account.id)
      : undefined;
  const figure = heroFigure(account);
  const canSend = account.kind !== "loan";
  const canOpenLoan = account.kind === "offset" && linkedLoan;
  const creditHasPrimarySettlement =
    account.kind === "credit" && account.owed > 0;

  return (
    <div className="desk desk-register">
      <Link className="desk-back" href="/banking/accounts">
        <ArrowLeft aria-hidden="true" /> Token register
      </Link>
      <div className="desk-intro">
        <div>
          <h1>{account.name}</h1>
          <p>
            <span>{account.productName} ·</span>
            <CopyCoordinates branch={account.branch} number={account.number} />
          </p>
        </div>
        <div
          className={
            figure.spendable ? "desk-position spendable" : "desk-position"
          }
        >
          <div>
            <span>{figure.label}</span>
            <strong>{formatTokens(displayBalance(account))}</strong>
            {account.kind === "credit" ? (
              <small>{formatTokens(availableBalance(account))} available</small>
            ) : null}
          </div>
        </div>
      </div>

      {canSend || canOpenLoan ? (
        <div className="desk-account-actions">
          {canSend ? (
            <Link
              className={
                creditHasPrimarySettlement
                  ? "desk-quiet-action"
                  : "desk-primary-action"
              }
              href={`/banking/transfer?from=${account.id}`}
            >
              <ArrowLeftRight aria-hidden="true" /> Send tokens
            </Link>
          ) : null}
          {linkedLoan ? (
            <Link
              className="desk-quiet-action"
              href={`/banking/accounts/${linkedLoan.id}`}
            >
              <Home aria-hidden="true" /> Open habitat loan
            </Link>
          ) : null}
        </div>
      ) : null}

      {account.kind === "credit" ? (
        <CreditUtilisation account={account} accounts={snapshot.accounts} />
      ) : null}

      {creditSolSpend ? (
        <SpendGroupingPanel
          copy={`Card charges posted in Sol ${creditSolSpend.sol}, grouped by spending habit.`}
          emptyCopy={`No card spend posted in Sol ${creditSolSpend.sol}.`}
          grouping={creditSolSpend.grouping}
          title={`Sol ${creditSolSpend.sol} card spend`}
        />
      ) : null}

      {account.kind === "offset" && linkedLoan ? (
        <section className="desk-card desk-offset-note">
          <Home aria-hidden="true" />
          <div>
            <span>Working against {linkedLoan.name}</span>
            <strong>
              {formatTokens(displayBalance(account))} reducing the loan balance
            </strong>
          </div>
        </section>
      ) : null}

      {account.kind === "loan" && position ? (
        <section className="desk-card desk-offset-note">
          <Home aria-hidden="true" />
          <div>
            <span>
              {linkedOffsets.map((offset) => offset.name).join(" · ")}
            </span>
            <strong>
              {formatTokens(position.offset)} working against this habitat
            </strong>
          </div>
        </section>
      ) : null}

      {account.kind === "loan" && position && repaymentSource ? (
        <LoanOffsetPlanner
          loanId={account.id}
          position={position}
          source={repaymentSource}
        />
      ) : null}

      <section className="desk-card">
        <div className="desk-card-heading">
          <div>
            <h2>Account movement</h2>
            <p>Every posted token movement, stamped to its sol.</p>
          </div>
        </div>
        <TransactionList
          latestPostedAt={registerLatestPostedAt}
          transactions={transactions}
        />
      </section>
    </div>
  );
}
