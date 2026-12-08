import type { Customer } from "@/lib/domain";
import { formatTokens } from "@/lib/money";
import {
  formatStepUpThreshold,
  payIdTransferLimits,
} from "@/lib/payid-limits";

export function PayIdTransferLimits({
  customer,
}: {
  customer: Pick<Customer, "email">;
}) {
  const { payId, dailySolSendLimit, stepUpThreshold } =
    payIdTransferLimits(customer);

  return (
    <section className="desk-card">
      <div className="desk-card-heading">
        <div>
          <h2>PayID &amp; transfer limits</h2>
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
          <dd>{formatStepUpThreshold(stepUpThreshold)}</dd>
        </div>
      </dl>
    </section>
  );
}
