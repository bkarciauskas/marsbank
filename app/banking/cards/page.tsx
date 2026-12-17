"use client";

import { Snowflake, Sun, Wifi } from "lucide-react";
import { useState, type FormEvent } from "react";
import { MarsMark } from "@/components/brand/wordmark";
import type { Account, Card, CardChannels, CardControlPatch } from "@/lib/domain";
import { formatTokens, groupTokens, parseTokenInput, type TokenAmount } from "@/lib/money";
import { useBank } from "@/lib/store";
import "@/components/banking/cards-surface.css";

function capToInput(cap: TokenAmount | null): string {
  return cap === null ? "" : groupTokens(cap);
}

type CardPanelProps = {
  account: Account | undefined;
  card: Card;
  index: number;
  onUpdateControls: (patch: CardControlPatch) => Promise<boolean>;
  onUpdateStatus: (status: Card["status"]) => Promise<void>;
};

function CardPanel({
  account,
  card,
  index,
  onUpdateControls,
  onUpdateStatus,
}: CardPanelProps) {
  const frozen = card.status === "frozen";
  const [draftCap, setDraftCap] = useState<string | null>(null);
  const [syncedCap, setSyncedCap] = useState<TokenAmount | null>(
    card.controls.solSpendCap,
  );
  const [capError, setCapError] = useState<string | null>(null);
  const [capNotice, setCapNotice] = useState<string | null>(null);
  const [savingCap, setSavingCap] = useState(false);
  const [savingChannels, setSavingChannels] = useState<
    Record<keyof CardChannels, boolean>
  >({
    airlockTap: false,
    offHabitatRemote: false,
  });
  const [channelError, setChannelError] = useState<string | null>(null);

  if (syncedCap !== card.controls.solSpendCap) {
    setSyncedCap(card.controls.solSpendCap);
    setDraftCap(null);
    setCapError(null);
  }

  const capInput = draftCap ?? capToInput(card.controls.solSpendCap);

  async function handleSaveCap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingCap) return;
    setCapError(null);
    setCapNotice(null);

    const trimmed = capInput.trim();
    let nextCap: TokenAmount | null;
    if (trimmed === "") {
      nextCap = null;
    } else {
      const parsed = parseTokenInput(trimmed);
      if (parsed === null || parsed <= 0) {
        setCapError("Enter a positive whole-token cap, such as 50,000.");
        return;
      }
      nextCap = parsed;
    }

    setSavingCap(true);
    const saved = await onUpdateControls({ solSpendCap: nextCap });
    setSavingCap(false);
    if (!saved) {
      setCapError("Could not update the sol spend cap. Try again.");
      return;
    }
    setDraftCap(null);
    setCapNotice(
      nextCap === null
        ? "Sol spend cap removed."
        : `Sol spend cap saved: ${formatTokens(nextCap)} per sol.`,
    );
  }

  async function handleClearCap() {
    if (savingCap) return;
    setCapError(null);
    setCapNotice(null);
    setSavingCap(true);
    const saved = await onUpdateControls({ solSpendCap: null });
    setSavingCap(false);
    if (!saved) {
      setCapError("Could not clear the sol spend cap. Try again.");
      return;
    }
    setDraftCap(null);
    setCapNotice("Sol spend cap removed.");
  }

  async function handleToggleChannel(channel: keyof CardChannels) {
    if (savingChannels[channel]) return;
    setChannelError(null);
    setSavingChannels((current) => ({ ...current, [channel]: true }));
    const nextValue = !card.controls.channels[channel];
    const saved = await onUpdateControls({
      channels: { [channel]: nextValue },
    });
    setSavingChannels((current) => ({ ...current, [channel]: false }));
    if (!saved) {
      setChannelError("Could not update spending channel. Try again.");
    }
  }

  const capInputId = `sol-cap-${card.id}`;
  const capHintId = `${capInputId}-hint`;
  const capErrorId = `${capInputId}-error`;

  return (
    <article className="card-panel">
      <div className="card-panel-overview">
        <div className={`bank-card ${index === 1 ? "oxide" : ""}`}>
          <div className="bank-card-top">
            <span>
              <MarsMark inverse />
              MARS BANK
            </span>
            <Wifi />
          </div>
          <strong>•••• •••• •••• {card.last4}</strong>
          <div>
            <span>{card.holderName}</span>
            <span>{card.expiry}</span>
          </div>
          {frozen ? <span className="frozen-label">FROZEN</span> : null}
        </div>
        <div className="card-meta">
          <div>
            <strong>
              {card.form === "virtual" ? "Virtual" : "Physical"} card
            </strong>
            <span>{account?.name}</span>
            <span className="card-cap-summary">
              {card.controls.solSpendCap === null
                ? "No per-sol spend cap"
                : `${formatTokens(card.controls.solSpendCap)} per sol cap`}
            </span>
          </div>
          <span className={`status-badge ${frozen ? "frozen" : ""}`}>
            {frozen ? <Snowflake /> : <Sun />}
            {frozen ? "Frozen" : "Active"}
          </span>
        </div>
        <button
          className="freeze-button"
          onClick={() => void onUpdateStatus(frozen ? "active" : "frozen")}
          type="button"
        >
          {frozen ? <Sun /> : <Snowflake />}
          {frozen ? "Unfreeze card" : "Freeze card"}
        </button>
      </div>

      <div
        aria-label={`${card.form === "virtual" ? "Virtual" : "Physical"} card controls`}
        className="card-controls"
      >
        <form className="card-cap-form" noValidate onSubmit={(e) => void handleSaveCap(e)}>
          <div className="card-control-heading">
            <label htmlFor={capInputId}>Per-sol spend cap</label>
            <span className="card-control-value">
              {card.controls.solSpendCap === null
                ? "No cap"
                : `${formatTokens(card.controls.solSpendCap)} / sol`}
            </span>
          </div>
          <div className="card-cap-input">
            <input
              aria-describedby={
                capError ? `${capHintId} ${capErrorId}` : capHintId
              }
              aria-invalid={capError !== null}
              autoComplete="off"
              disabled={savingCap}
              id={capInputId}
              inputMode="numeric"
              onChange={(event) => {
                setDraftCap(event.target.value);
                setCapError(null);
                setCapNotice(null);
              }}
              placeholder="No cap"
              value={capInput}
            />
            <span aria-hidden="true">tokens / sol</span>
          </div>
          <p className="card-control-hint" id={capHintId}>
            Whole tokens per sol. Leave blank or remove for no cap.
          </p>
          {capError ? (
            <p className="card-control-error" id={capErrorId} role="alert">
              {capError}
            </p>
          ) : null}
          {capNotice ? (
            <p className="card-control-notice" role="status">
              {capNotice}
            </p>
          ) : null}
          <div className="card-cap-actions">
            <button
              className="desk-primary-action card-cap-save"
              disabled={savingCap}
              type="submit"
            >
              {savingCap ? "Saving cap" : "Save cap"}
            </button>
            {card.controls.solSpendCap !== null ? (
              <button
                className="desk-quiet-action card-cap-clear"
                disabled={savingCap}
                onClick={() => void handleClearCap()}
                type="button"
              >
                Remove cap
              </button>
            ) : null}
          </div>
        </form>

        <div className="card-channels">
          <h3>Spending channels</h3>
          <div className="card-channel-list">
            <div className="card-channel-row">
              <div>
                <strong>Habitat airlock transit tap</strong>
                <p>Contactless tap at habitat airlocks and ring transit gates.</p>
              </div>
              <button
                aria-checked={card.controls.channels.airlockTap}
                aria-label="Habitat airlock transit tap"
                className={`card-channel-switch ${
                  card.controls.channels.airlockTap ? "is-on" : ""
                }`}
                disabled={savingChannels.airlockTap}
                onClick={() => void handleToggleChannel("airlockTap")}
                role="switch"
                type="button"
              >
                <span className="card-channel-track" aria-hidden="true">
                  <span className="card-channel-thumb" />
                </span>
                <span className="card-channel-state">
                  {card.controls.channels.airlockTap ? "On" : "Off"}
                </span>
              </button>
            </div>

            <div className="card-channel-row">
              <div>
                <strong>Off-habitat remote merchants</strong>
                <p>
                  Remote supply orders and merchants outside your home habitat.
                </p>
              </div>
              <button
                aria-checked={card.controls.channels.offHabitatRemote}
                aria-label="Off-habitat remote merchants"
                className={`card-channel-switch ${
                  card.controls.channels.offHabitatRemote ? "is-on" : ""
                }`}
                disabled={savingChannels.offHabitatRemote}
                onClick={() => void handleToggleChannel("offHabitatRemote")}
                role="switch"
                type="button"
              >
                <span className="card-channel-track" aria-hidden="true">
                  <span className="card-channel-thumb" />
                </span>
                <span className="card-channel-state">
                  {card.controls.channels.offHabitatRemote ? "On" : "Off"}
                </span>
              </button>
            </div>
          </div>
          {channelError ? (
            <p className="card-control-error" role="alert">
              {channelError}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default function CardsPage() {
  const { snapshot, updateCardControls, updateCardStatus } = useBank();

  return (
    <div className="cards-page desk desk-register">
      <div className="desk-intro">
        <div>
          <h1>Cards for every airlock</h1>
          <p>
            Freeze cards, set per-sol token spend caps, and control airlock or
            remote merchant channels.
          </p>
        </div>
      </div>
      <div className="cards-grid">
        {snapshot.cards.map((card, index) => {
          const account = snapshot.accounts.find(
            (candidate) => candidate.id === card.accountId,
          );
          return (
            <CardPanel
              account={account}
              card={card}
              index={index}
              key={card.id}
              onUpdateControls={(patch) => updateCardControls(card.id, patch)}
              onUpdateStatus={(status) => updateCardStatus(card.id, status)}
            />
          );
        })}
      </div>
      <section className="card-security-note">
        <Snowflake />
        <div>
          <h2>Lost beyond the airlock?</h2>
          <p>
            Freeze the card before the next hatch closes. Your token account
            stays open, and you can bring the card back online here at any time.
          </p>
        </div>
      </section>
    </div>
  );
}
