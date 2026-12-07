import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import type {
  CreditAccount,
  DepositAccount,
  OffsetAccount,
  Transaction,
} from "@/lib/domain";
import { creditUtilisation, currentSolCardSpend } from "@/lib/ledger";
import { formatTokens, groupTokens } from "@/lib/money";

const percent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 2,
});

const sharePercent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 1,
});

export function CreditUtilisation({
  account,
  transactions,
  settlementSource,
}: {
  account: CreditAccount;
  transactions?: readonly Transaction[];
  settlementSource?: DepositAccount | OffsetAccount;
}) {
  const { owed, available, limit, basisPoints } = creditUtilisation(account);
  const used = percent.format(basisPoints / 10_000);
  const spend =
    transactions !== undefined
      ? currentSolCardSpend(transactions, account.id)
      : undefined;
  const settlementPayable =
    settlementSource !== undefined && settlementSource.available > 0;
  const canClearBalance =
    settlementPayable && settlementSource.available >= owed;
  const clearHref =
    canClearBalance && settlementSource
      ? `/banking/transfer?from=${settlementSource.id}&to=${account.id}&amount=${owed}&note=${encodeURIComponent(`Clear ${account.name} balance`)}`
      : undefined;
  const customHref =
    settlementPayable && settlementSource
      ? `/banking/transfer?from=${settlementSource.id}&to=${account.id}&note=${encodeURIComponent(`${account.name} payment`)}`
      : undefined;

  return (
    <section className="desk-card desk-utilisation">
      <div className="desk-card-heading">
        <div>
          <h2>Credit utilisation</h2>
          <p>
            Owing against the {groupTokens(limit)} token Expedition Credit limit.
          </p>
        </div>
      </div>
      <div className="desk-utilisation-body">
        <div className="desk-utilisation-label">
          <span>Limit used</span>
          <strong>{used}</strong>
        </div>
        <div
          aria-label="Credit limit used"
          aria-valuemax={limit}
          aria-valuemin={0}
          aria-valuenow={owed}
          aria-valuetext={`${used} of limit used`}
          className="desk-utilisation-track"
          role="meter"
        >
          {owed > 0 ? (
            <span style={{ width: `${Math.min(basisPoints, 10_000) / 100}%` }} />
          ) : null}
        </div>
        <dl className="desk-utilisation-legend">
          <div>
            <dt>Owing</dt>
            <dd>{formatTokens(owed)}</dd>
          </div>
          <div>
            <dt>Available</dt>
            <dd className="spendable">{formatTokens(available)}</dd>
          </div>
          <div>
            <dt>Limit</dt>
            <dd>{formatTokens(limit)}</dd>
          </div>
        </dl>
      </div>
      {spend !== undefined ? (
        <div
          aria-labelledby="credit-sol-spend-heading"
          className="desk-utilisation-section"
          role="region"
        >
          <div className="desk-utilisation-section-head">
            <div>
              <h3 id="credit-sol-spend-heading">Sol {spend.sol} card spend</h3>
              <p>
                {spend.count === 0
                  ? `No card spend posted in Sol ${spend.sol}.`
                  : `${spend.count} ${spend.count === 1 ? "posted charge" : "posted charges"} in Sol ${spend.sol}.`}
              </p>
            </div>
            <strong className="desk-utilisation-spend-total">
              {formatTokens(spend.total)}
            </strong>
          </div>
          {spend.habits.length > 0 ? (
            <ul className="desk-utilisation-spend">
              {spend.habits.map((row) => (
                <li key={row.habit}>
                  <Link href={`/banking/reports?view=habit&habit=${row.habit}`}>
                    <span className="desk-utilisation-spend-name">
                      <strong>{row.label}</strong>
                      <small>
                        {row.count}{" "}
                        {row.count === 1 ? "movement" : "movements"}
                      </small>
                    </span>
                    <span
                      aria-hidden="true"
                      className="desk-utilisation-spend-bar"
                    >
                      <span
                        style={{
                          width: `${Math.min(row.basisPoints, 10_000) / 100}%`,
                        }}
                      />
                    </span>
                    <span className="desk-utilisation-spend-figure">
                      <strong>
                        −{groupTokens(row.amount)} <small>MT</small>
                      </strong>
                      <small>{sharePercent.format(row.basisPoints / 10_000)}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {settlementSource !== undefined ? (
        <div
          aria-labelledby="credit-settlement-heading"
          className="desk-utilisation-actions"
          role="region"
        >
          <div className="desk-utilisation-settlement-copy">
            <h3 id="credit-settlement-heading">Settle balance</h3>
            {owed > 0 ? (
              <p>
                Pay from {settlementSource.name} (
                {formatTokens(settlementSource.available)} available).
              </p>
            ) : (
              <p role="status">
                Balance is clear. No payment is due on {account.name}.
              </p>
            )}
          </div>
          {owed > 0 && customHref ? (
            <div className="desk-utilisation-action-links">
              {clearHref ? (
                <Link className="desk-primary-action" href={clearHref}>
                  <ArrowLeftRight aria-hidden="true" /> Clear balance
                </Link>
              ) : null}
              <Link className="desk-quiet-action" href={customHref}>
                Pay custom amount
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
