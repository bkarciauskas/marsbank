import type { Customer } from "./domain";
import { PAYID_STEP_UP_THRESHOLD, SOL_SEND_LIMIT } from "./ledger";
import { formatTokens, type TokenAmount } from "./money";

export type PayIdTransferLimits = {
  payId: string;
  dailySolSendLimit: TokenAmount;
  stepUpThreshold: TokenAmount;
};

export function payIdTransferLimits(
  customer: Pick<Customer, "email">,
): PayIdTransferLimits {
  return {
    payId: customer.email,
    dailySolSendLimit: SOL_SEND_LIMIT,
    stepUpThreshold: PAYID_STEP_UP_THRESHOLD,
  };
}

export function formatStepUpThreshold(threshold: TokenAmount): string {
  return `Over ${formatTokens(threshold)}`;
}
