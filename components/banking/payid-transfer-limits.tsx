import { SOL_SEND_LIMIT, STEP_UP_THRESHOLD } from "@/lib/ledger";
import { formatTokens, type TokenAmount } from "@/lib/money";

export function PayIdTransferLimits({
  payId,
  dailyLimit = SOL_SEND_LIMIT,
  stepUpThreshold = STEP_UP_THRESHOLD,
}: {
  payId: string;
  dailyLimit?: TokenAmount;
  stepUpThreshold?: TokenAmount;
}) {
  return (
    <section
      aria-labelledby="payid-transfer-limits-heading"
      className="desk-card"
    >
      <div className="desk-card-heading">
        <div>
          <h2 id="payid-transfer-limits-heading">PayID &amp; transfer limits</h2>
          <p>Your PayID coordinates and daily sol send thresholds.</p>
        </div>
      </div>
      <dl className="settings-register">
        <div>
          <dt>PayID</dt>
          <dd>{payId}</dd>
        </div>
        <div>
          <dt>Daily sol send limit</dt>
          <dd>{formatTokens(dailyLimit)}</dd>
        </div>
        <div>
          <dt>Step-up confirmation</dt>
          <dd>Over {formatTokens(stepUpThreshold)}</dd>
        </div>
      </dl>
    </section>
  );
}
