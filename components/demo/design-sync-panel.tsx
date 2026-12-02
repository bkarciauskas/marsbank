import { Check, Copy, ExternalLink } from "lucide-react";
import {
  DESIGN_CHANNEL,
  designSyncDirectionLabel,
  designSyncLinks,
  designSyncPrompts,
  FIGMA_DEMO_RESET_COMMAND,
  FULL_DEMO_RESET_COMMAND,
  type DesignSyncPrompt,
} from "@/lib/demo/design-sync-prompts";

export function DesignSyncPanel({
  copied,
  onCopy,
}: {
  copied: string | null;
  onCopy: (id: string, prompt: string) => Promise<void>;
}) {
  return (
    <section
      aria-labelledby="demo-tab-design-sync"
      className="demo-walk"
      id="demo-panel-design-sync"
      role="tabpanel"
    >
      <div className="demo-walk-heading">
        <div>
          <h2>Two-way Figma design sync</h2>
          <p>
            Figma owns design intent, code owns behaviour and CSS token values,
            and <code>design/figma-map.json</code> links the two. Paste these
            prompts into {DESIGN_CHANNEL} to run both directions live without
            touching <code>main</code>.
          </p>
        </div>
      </div>

      <ul aria-label="Design sync quick links" className="demo-design-links">
        {designSyncLinks.map((link) => (
          <li key={link.id}>
            <a
              className="demo-design-link"
              href={link.href}
              rel="noreferrer"
              target="_blank"
            >
              <span>
                <strong>{link.label}</strong>
                <small>{link.note}</small>
              </span>
              <ExternalLink aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>

      <section
        aria-labelledby="design-sync-prompts-heading"
        className="demo-triage"
      >
        <div className="demo-triage-heading">
          <h3 id="design-sync-prompts-heading">Design Sync Prompts</h3>
          <p>
            Each live-demo prompt tags its PR <code>figma-demo</code> and leaves
            auto-merge off so one reset command restores the exact starting
            line.
          </p>
        </div>
        <ol className="demo-triage-list">
          {designSyncPrompts.map((prompt) => (
            <DesignSyncPromptCard
              copied={copied === `design-sync:${prompt.id}`}
              key={prompt.id}
              onCopy={() => onCopy(`design-sync:${prompt.id}`, prompt.prompt)}
              prompt={prompt}
            />
          ))}
        </ol>
      </section>

      <div className="demo-reset-strip">
        <div>
          <h3>Reset between demos</h3>
          <p>
            Run <code>{FIGMA_DEMO_RESET_COMMAND}</code> to close{" "}
            <code>figma-demo</code> PRs, retire live Jira tickets (keeping{" "}
            <code>MARS-29</code> and PRs #57/#58), and keep node{" "}
            <code>2023:14</code> marked <code>Ready for dev</code>. Use{" "}
            <code>{FULL_DEMO_RESET_COMMAND}</code> to reset the entire Mars Bank
            suite. Archiving old Figma demo branches in Figma&apos;s Branches
            menu is optional.
          </p>
        </div>
        <div className="demo-reset-actions">
          <button
            className="demo-quiet-action"
            onClick={() =>
              void onCopy("design-sync:reset-figma", FIGMA_DEMO_RESET_COMMAND)
            }
            type="button"
          >
            {copied === "design-sync:reset-figma" ? <Check /> : <Copy />}
            {copied === "design-sync:reset-figma"
              ? "Copied reset figma demo"
              : "Copy reset figma demo"}
          </button>
          <button
            className="demo-quiet-action"
            onClick={() =>
              void onCopy("design-sync:reset-full", FULL_DEMO_RESET_COMMAND)
            }
            type="button"
          >
            {copied === "design-sync:reset-full" ? <Check /> : <Copy />}
            {copied === "design-sync:reset-full"
              ? "Copied full pre-demo reset"
              : "Copy full pre-demo reset"}
          </button>
        </div>
      </div>
    </section>
  );
}

function DesignSyncPromptCard({
  copied,
  onCopy,
  prompt,
}: {
  copied: boolean;
  onCopy: () => Promise<void>;
  prompt: DesignSyncPrompt;
}) {
  const headingId = `design-sync-prompt-${prompt.id}`;
  return (
    <li
      aria-labelledby={headingId}
      className="demo-triage-card"
      data-direction={prompt.direction}
    >
      <div className="demo-triage-tags">
        <span className="demo-triage-kind">
          {designSyncDirectionLabel[prompt.direction]}
        </span>
        <span className="demo-triage-trigger">{prompt.trigger}</span>
      </div>
      <div className="demo-prompt">
        <div className="demo-prompt-bar">
          <h4 id={headingId}>{prompt.title}</h4>
          <button onClick={() => void onCopy()} type="button">
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : "Copy"}{" "}
            <span className="sr-only">prompt: {prompt.title}</span>
          </button>
        </div>
        <pre>{prompt.prompt}</pre>
      </div>
      <dl className="demo-triage-notes">
        <div>
          <dt>What happens</dt>
          <dd>{prompt.whatHappens}</dd>
        </div>
        <div>
          <dt>See it in Mars Bank / Figma</dt>
          <dd>{prompt.seeIt}</dd>
        </div>
      </dl>
    </li>
  );
}
