import type { NextRequest } from "next/server";
import {
  demoLedgerFaultFor,
  type DemoLedgerFault,
} from "../demo/ledger-faults";
import { DEMO_SCENARIO_COOKIE, scenarioFromCookie } from "../demo/scenarios";
import type {
  CardChannels,
  CardControlPatch,
  HostedPaymentRequestCommand,
  HostedTransferCommand,
  PayIdScheme,
  ResolvedPayId,
} from "../domain";
import { isDemoSlug } from "../fixtures";
import { accountId, cardId, paymentRequestId, type CardId } from "../ids";
import { tokens } from "../money";

export function authenticatedResident(request: NextRequest): string | undefined {
  const slug = request.cookies.get("marsbank-demo-session")?.value;
  return isDemoSlug(slug) ? slug : undefined;
}

export function demoLedgerFault(
  request: NextRequest,
): DemoLedgerFault | undefined {
  return demoLedgerFaultFor(
    scenarioFromCookie(request.cookies.get(DEMO_SCENARIO_COOKIE)?.value),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isPayIdScheme(value: unknown): value is PayIdScheme {
  return value === "cursor" || value === "payid";
}

function parsePayee(value: unknown): ResolvedPayId | undefined {
  if (
    !isRecord(value) ||
    !isPayIdScheme(value.scheme) ||
    !isString(value.id) ||
    !isString(value.displayName) ||
    !isString(value.institution)
  ) {
    return undefined;
  }
  return {
    scheme: value.scheme,
    id: value.id,
    displayName: value.displayName,
    institution: value.institution,
  };
}

export type ParsedTransfer = {
  requestId: string;
  command: HostedTransferCommand;
};

export function parseTransfer(value: unknown): ParsedTransfer | undefined {
  if (
    !isRecord(value) ||
    !isString(value.requestId) ||
    value.requestId.length < 8 ||
    value.requestId.length > 100 ||
    !isString(value.kind) ||
    !isString(value.from) ||
    typeof value.amount !== "number" ||
    !Number.isSafeInteger(value.amount) ||
    !isString(value.description)
  ) {
    return undefined;
  }

  const amount = tokens(value.amount);
  if (value.kind === "own" && isString(value.to)) {
    return {
      requestId: value.requestId,
      command: {
        kind: "own",
        command: {
          from: accountId(value.from),
          to: accountId(value.to),
          amount,
          description: value.description,
        },
      },
    };
  }

  const payee = parsePayee(value.payee);
  if (value.kind === "payid" && payee) {
    return {
      requestId: value.requestId,
      command: {
        kind: "payid",
        command: {
          from: accountId(value.from),
          amount,
          description: value.description,
          payee,
          stepUpConfirmed: value.stepUpConfirmed === true,
        },
      },
    };
  }
  return undefined;
}

export type ParsedCardUpdate = {
  cardId: CardId;
  patch: CardControlPatch;
};

export function parseCardUpdate(
  value: unknown,
): ParsedCardUpdate | undefined {
  if (!isRecord(value) || !isString(value.cardId) || value.cardId.length === 0) {
    return undefined;
  }

  const patch: CardControlPatch = {};
  let hasField = false;

  if (value.status !== undefined) {
    if (value.status !== "active" && value.status !== "frozen") {
      return undefined;
    }
    patch.status = value.status;
    hasField = true;
  }

  if (value.solSpendCap !== undefined) {
    if (value.solSpendCap === null) {
      patch.solSpendCap = null;
    } else if (
      typeof value.solSpendCap === "number" &&
      Number.isSafeInteger(value.solSpendCap) &&
      value.solSpendCap > 0
    ) {
      patch.solSpendCap = tokens(value.solSpendCap);
    } else {
      return undefined;
    }
    hasField = true;
  }

  if (value.channels !== undefined) {
    if (!isRecord(value.channels)) return undefined;
    const keys = Object.keys(value.channels);
    if (keys.length === 0) return undefined;
    const channels: Partial<CardChannels> = {};
    for (const key of keys) {
      if (key !== "airlockTap" && key !== "offHabitatRemote") {
        return undefined;
      }
      const entry = value.channels[key];
      if (typeof entry !== "boolean") return undefined;
      channels[key] = entry;
    }
    patch.channels = channels;
    hasField = true;
  }

  if (!hasField) return undefined;
  return { cardId: cardId(value.cardId), patch };
}

export function parsePaymentRequestCommand(
  value: unknown,
): HostedPaymentRequestCommand | undefined {
  if (!isRecord(value) || !isString(value.action)) {
    return undefined;
  }

  if (value.action === "create") {
    if (
      !isString(value.target) ||
      typeof value.amount !== "number" ||
      !Number.isSafeInteger(value.amount) ||
      !isString(value.description)
    ) {
      return undefined;
    }
    return {
      action: "create",
      command: {
        target: value.target,
        amount: tokens(value.amount),
        description: value.description,
      },
    };
  }

  if (
    !isString(value.paymentRequestId) ||
    value.paymentRequestId.length < 4 ||
    value.paymentRequestId.length > 100
  ) {
    return undefined;
  }

  const id = paymentRequestId(value.paymentRequestId);

  if (value.action === "approve") {
    if (!isString(value.from) || value.from.length === 0) {
      return undefined;
    }
    return {
      action: "approve",
      command: {
        paymentRequestId: id,
        from: accountId(value.from),
        stepUpConfirmed: value.stepUpConfirmed === true,
      },
    };
  }

  if (value.action === "decline") {
    return {
      action: "decline",
      command: { paymentRequestId: id },
    };
  }

  if (value.action === "cancel") {
    return {
      action: "cancel",
      command: { paymentRequestId: id },
    };
  }

  return undefined;
}
