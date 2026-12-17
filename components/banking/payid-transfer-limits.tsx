import { PAYID_STEP_UP_THRESHOLD, SOL_SEND_LIMIT } from "@/lib/ledger";
import { formatTokens, type TokenAmount } from "@/lib/money";

export type PayIdTransferLimitsProps = {
  payId: string;
  dailySolSendLimit?: TokenAmount;
  stepUpThreshold?: TokenAmount;
};

export function PayIdTransferLimits({
  payId,
  dailySolSendLimit = SOL_SEND_LIMIT,
  stepUpThreshold = PAYID_STEP_UP_THRESHOLD,
}: PayIdTransferLimitsProps) {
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
          <dd>{formatTokens(dailySolSendLimit)}</dd>
        </div>
        <div>
          <dt>Step-up confirmation</dt>
          <dd>Over {formatTokens(stepUpThreshold)}</dd>
        </div>
      </dl>
    </section>
  );
}
