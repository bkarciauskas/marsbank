import { ArrowLeftRight } from "lucide-react";
import Link from "next/link";
import type { Account, CreditAccount } from "@/lib/domain";
import {
  canClearBalance,
  creditUtilisation,
  settlementSource,
} from "@/lib/ledger";
import { formatTokens, groupTokens } from "@/lib/money";

const percent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 2,
});

function settlementHref({
  from,
  to,
  note,
  amount,
}: {
  from: string;
  to: string;
  note: string;
  amount?: number;
}): string {
  const params = new URLSearchParams({ from, to });
  if (amount !== undefined) {
    params.set("amount", String(amount));
  }
  params.set("note", note);
  return `/banking/transfer?${params.toString()}`;
}

export function CreditUtilisation({
  account,
  accounts,
}: {
  account: CreditAccount;
  accounts?: readonly Account[];
}) {
  const { owed, available, limit, basisPoints } = creditUtilisation(account);
  const used = percent.format(basisPoints / 10_000);
  const source =
    accounts !== undefined ? settlementSource(accounts, owed) : undefined;
  const clearable =
    source !== undefined ? canClearBalance(source, owed) : false;

  const clearHref =
    clearable && source
      ? settlementHref({
          from: source.id,
          to: account.id,
          amount: owed,
          note: `Clear ${account.name}`,
        })
      : null;
  const customHref =
    owed > 0 && source
      ? settlementHref({
          from: source.id,
          to: account.id,
          note: `Payment to ${account.name}`,
        })
      : null;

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
      {accounts !== undefined ? (
        <div className="desk-utilisation-settlement">
          {owed === 0 ? (
            <p>No balance owing on this card.</p>
          ) : (
            <>
              <p>
                {clearable && source
                  ? `Settling from ${source.name} · ${formatTokens(source.available)} available`
                  : source
                    ? `No single account covers ${formatTokens(owed)} owing. Pay a custom amount from ${source.name} (${formatTokens(source.available)} available).`
                    : "No funded deposit or offset account is available to settle this card."}
              </p>
              <div className="desk-utilisation-actions">
                {clearHref ? (
                  <Link className="desk-primary-action" href={clearHref}>
                    <ArrowLeftRight aria-hidden="true" /> Clear balance
                  </Link>
                ) : (
                  <button
                    className="desk-primary-action"
                    disabled
                    type="button"
                  >
                    <ArrowLeftRight aria-hidden="true" /> Clear balance
                  </button>
                )}
                {customHref ? (
                  <Link className="desk-quiet-action" href={customHref}>
                    Pay custom amount
                  </Link>
                ) : (
                  <button className="desk-quiet-action" disabled type="button">
                    Pay custom amount
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
