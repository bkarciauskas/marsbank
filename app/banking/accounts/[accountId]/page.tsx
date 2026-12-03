"use client";

import { ArrowLeft, ArrowLeftRight, Check, Copy, Home } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CreditSettlement } from "@/components/banking/credit-settlement";
import { CreditUtilisation } from "@/components/banking/credit-utilisation";
import { LoanOffsetPlanner } from "@/components/banking/loan-offset-planner";
import { TransactionList } from "@/components/banking/transaction-list";
import type { Account } from "@/lib/domain";
import {
  accountCoordinates,
  availableBalance,
  creditSolSpend,
  displayBalance,
  loanPosition,
  offsetAccounts,
  settlementSourceAccount,
} from "@/lib/ledger";
import { formatTokens } from "@/lib/money";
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
  const [copyState, setCopyState] = useState<{
    accountId: string;
    status: "copied" | "failed";
  } | null>(null);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) {
        window.clearTimeout(copyTimer.current);
        copyTimer.current = null;
      }
    };
  }, [params.accountId]);

  const copyStatus =
    copyState?.accountId === params.accountId ? copyState.status : "idle";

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

  const coordinates = accountCoordinates(account);
  const transactions = snapshot.transactions.filter(
    (transaction) => transaction.accountId === account.id,
  );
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
  const creditSpend =
    account.kind === "credit"
      ? creditSolSpend(snapshot.transactions, account.id)
      : undefined;
  const creditSource =
    account.kind === "credit"
      ? settlementSourceAccount(snapshot.accounts, account.id, account.owed)
      : undefined;
  const repaymentSource = linkedOffsets[0];
  const figure = heroFigure(account);
  const canSend = account.kind !== "loan";
  const canOpenLoan = account.kind === "offset" && linkedLoan;

  async function copyCoordinates() {
    if (copyTimer.current !== null) {
      window.clearTimeout(copyTimer.current);
      copyTimer.current = null;
    }
    const targetAccountId = params.accountId;
    try {
      if (!navigator.clipboard?.writeText) {
        setCopyState({ accountId: targetAccountId, status: "failed" });
        return;
      }
      await navigator.clipboard.writeText(coordinates);
      setCopyState({ accountId: targetAccountId, status: "copied" });
      copyTimer.current = window.setTimeout(() => {
        setCopyState((current) =>
          current?.accountId === targetAccountId ? null : current,
        );
        copyTimer.current = null;
      }, 2_000);
    } catch {
      setCopyState({ accountId: targetAccountId, status: "failed" });
    }
  }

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
            <button
              aria-label={`Copy account coordinates ${coordinates}`}
              className="desk-copy-coordinates"
              onClick={() => void copyCoordinates()}
              type="button"
            >
              <span>{coordinates}</span>
              {copyStatus === "copied" ? (
                <Check aria-hidden="true" />
              ) : (
                <Copy aria-hidden="true" />
              )}
              {copyStatus === "copied" ? (
                <span className="desk-copy-feedback" role="status">
                  Copied
                </span>
              ) : copyStatus === "failed" ? (
                <span className="desk-copy-feedback" role="status">
                  Copy unavailable
                </span>
              ) : null}
            </button>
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
              className="desk-primary-action"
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
        <>
          <CreditUtilisation account={account} />
          {creditSpend ? (
            <CreditSettlement
              account={account}
              source={creditSource}
              spend={creditSpend}
            />
          ) : null}
        </>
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
        <TransactionList transactions={transactions} />
      </section>
    </div>
  );
}
