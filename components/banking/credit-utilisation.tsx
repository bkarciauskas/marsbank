import type { CreditAccount } from "@/lib/domain";
import { creditUtilisation } from "@/lib/ledger";
import { formatTokens, groupTokens } from "@/lib/money";

const percent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function CreditUtilisation({ account }: { account: CreditAccount }) {
  const { owed, available, limit, basisPoints } = creditUtilisation(account);
  const used = percent.format(basisPoints / 10_000);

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
    </section>
  );
}
