"use client";

import { ArrowLeftRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { CreditAccount, DepositAccount, OffsetAccount } from "@/lib/domain";
import type { CreditSolSpend } from "@/lib/ledger";
import {
  formatTokens,
  parseTokenInput,
  type TokenAmount,
} from "@/lib/money";

const percent = new Intl.NumberFormat("en-AU", {
  style: "percent",
  maximumFractionDigits: 1,
});

const utcTime = new Intl.DateTimeFormat("en-AU", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "UTC",
});

type CustomEntry = { amount: TokenAmount | null; issue: string | null };

function readCustomAmount(
  raw: string,
  account: CreditAccount,
  source: DepositAccount | OffsetAccount,
): CustomEntry {
  if (raw.trim() === "") return { amount: null, issue: null };
  const parsed = parseTokenInput(raw);
  if (parsed === null || parsed <= 0) {
    return { amount: null, issue: "Enter whole tokens, such as 10,000." };
  }
  if (parsed > account.owed) {
    return {
      amount: null,
      issue: `Only ${formatTokens(account.owed)} owing on ${account.name}.`,
    };
  }
  if (parsed > source.available) {
    return {
      amount: null,
      issue: `${source.name} has ${formatTokens(source.available)} available.`,
    };
  }
  return { amount: parsed, issue: null };
}

export function CreditSettlement({
  account,
  spend,
  source,
}: {
  account: CreditAccount;
  spend: CreditSolSpend;
  source?: DepositAccount | OffsetAccount;
}) {
  const [customInput, setCustomInput] = useState("");
  const custom =
    source && account.owed > 0
      ? readCustomAmount(customInput, account, source)
      : { amount: null, issue: null };

  const canClearFull =
    source !== undefined && account.owed > 0 && source.available >= account.owed;
  const clearHref = source
    ? `/banking/transfer?from=${source.id}&to=${account.id}&amount=${account.owed}&note=${encodeURIComponent("Expedition Credit settlement")}`
    : undefined;
  const customBaseHref = source
    ? `/banking/transfer?from=${source.id}&to=${account.id}&note=${encodeURIComponent("Expedition Credit payment")}`
    : undefined;
  const customHref =
    customBaseHref && custom.amount !== null
      ? `${customBaseHref}&amount=${custom.amount}`
      : customBaseHref;

  return (
    <section aria-labelledby="credit-settlement-heading" className="desk-card">
      <div className="desk-card-heading">
        <div>
          <h2 id="credit-settlement-heading">Card spend and settlement</h2>
          <p>
            Sol {spend.sol} card charges and quick balance settlement to{" "}
            {account.name}.
          </p>
        </div>
      </div>

      <dl className="desk-glance desk-credit-glance">
        <div>
          <dt>Sol {spend.sol} card spend</dt>
          <dd>
            {formatTokens(spend.currentSolTotal)}{" "}
            <small>
              {spend.entries.length === 1
                ? "1 posted charge"
                : `${spend.entries.length} posted charges`}
            </small>
          </dd>
        </div>
        <div>
          <dt>Earlier posted spend</dt>
          <dd>
            {formatTokens(spend.earlierTotal)}{" "}
            <small>
              {spend.earlierCount === 1
                ? "1 earlier charge"
                : `${spend.earlierCount} earlier charges`}
            </small>
          </dd>
        </div>
      </dl>

      {spend.entries.length > 0 ? (
        <ul
          aria-label={`Sol ${spend.sol} card spend breakdown`}
          className="desk-spend-breakdown"
        >
          {spend.entries.map((entry) => {
            const share = percent.format(entry.shareBasisPoints / 10_000);
            return (
              <li className="desk-spend-row" key={entry.id}>
                <div className="desk-spend-row-top">
                  <div>
                    <strong>{entry.description}</strong>
                    <small>{utcTime.format(new Date(entry.postedOn))} UTC</small>
                  </div>
                  <div className="desk-spend-row-amount">
                    <strong>{formatTokens(entry.amount)}</strong>
                    <small>{share}</small>
                  </div>
                </div>
                <div aria-hidden="true" className="desk-spend-bar">
                  <span
                    style={{
                      width: `${Math.min(entry.shareBasisPoints, 10_000) / 100}%`,
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="desk-glance-note">
          No card spend posted on Sol {spend.sol}.
        </p>
      )}

      <div className="desk-credit-settle">
        {account.owed === 0 ? (
          <p className="desk-credit-settled" role="status">
            <CheckCircle2 aria-hidden="true" /> Nothing owing on {account.name}.
          </p>
        ) : !source ? (
          <p className="desk-glance-note">
            No deposit or offset account is available to settle this balance.
          </p>
        ) : (
          <>
            <div className="desk-credit-settle-clear">
              <div>
                <h3>Settle from {source.name}</h3>
                <p>
                  {formatTokens(source.available)} available. Nothing moves
                  until you confirm on Send.
                </p>
              </div>
              {canClearFull && clearHref ? (
                <Link className="desk-primary-action" href={clearHref}>
                  <ArrowLeftRight aria-hidden="true" /> Clear balance
                </Link>
              ) : (
                <p className="form-error" role="alert">
                  {source.name} has {formatTokens(source.available)} available,
                  below the {formatTokens(account.owed)} balance owing.
                </p>
              )}
            </div>

            <div className="desk-credit-settle-custom">
              <div className="desk-planner-field">
                <label htmlFor="credit-custom-amount">
                  Custom payment amount
                </label>
                <input
                  aria-describedby={
                    custom.issue
                      ? "credit-custom-amount-note credit-custom-amount-issue"
                      : "credit-custom-amount-note"
                  }
                  aria-invalid={custom.issue !== null}
                  autoComplete="off"
                  id="credit-custom-amount"
                  inputMode="numeric"
                  onChange={(event) => setCustomInput(event.target.value)}
                  placeholder="0"
                  value={customInput}
                />
                <small id="credit-custom-amount-note">
                  Enter up to {formatTokens(account.owed)}, or leave blank to
                  pick an amount on Send.
                </small>
                {custom.issue ? (
                  <p
                    className="form-error"
                    id="credit-custom-amount-issue"
                    role="alert"
                  >
                    {custom.issue}
                  </p>
                ) : null}
              </div>
              {customHref ? (
                <Link className="desk-quiet-action" href={customHref}>
                  <ArrowLeftRight aria-hidden="true" />{" "}
                  {custom.amount !== null
                    ? `Pay ${formatTokens(custom.amount)}`
                    : "Pay custom amount"}
                </Link>
              ) : null}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
