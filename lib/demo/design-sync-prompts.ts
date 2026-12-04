export const DESIGN_CHANNEL = "#mars-bank-design";
export const DESIGN_AGENT_MENTION = "@Mars Bank Crew";
export const FIGMA_FILE_KEY = "WV9rQu1zH0OmIgzkYtaI77";
export const FIGMA_FILE_URL = `https://www.figma.com/design/${FIGMA_FILE_KEY}`;
export const FIGMA_DEMO_FRAME_ID = "2023:14";
export const FIGMA_DEMO_FRAME_URL = `${FIGMA_FILE_URL}?node-id=2023-14`;
export const FIGMA_BUTTON_COMPONENT_ID = "5:4";
export const FIGMA_BUTTON_COMPONENT_URL = `${FIGMA_FILE_URL}?node-id=5-4`;
export const FIGMA_UNAPPROVED_SLOT_URL = `${FIGMA_FILE_URL}?node-id=20-1765`;
export const FIGMA_BASELINE_PR_URL =
  "https://github.com/bkarciauskas/marsbank/pull/58";
export const FIGMA_BASELINE_BRANCH_URL = `${FIGMA_FILE_URL}/branch/BgC5mFz2o8U2NstE2xgAWb`;
export const FIGMA_DEMO_RESET_COMMAND = "reset figma demo";
export const FULL_DEMO_RESET_COMMAND = "full pre-demo reset";

export type DesignSyncDirection =
  | "figma-to-code"
  | "code-to-figma"
  | "safety-gate";

export type DesignSyncLink = {
  id: string;
  label: string;
  href: string;
  note: string;
};

export type DesignSyncPrompt = {
  id: string;
  direction: DesignSyncDirection;
  title: string;
  trigger: string;
  prompt: string;
  whatHappens: string;
  seeIt: string;
};

export const designSyncDirectionLabel: Record<DesignSyncDirection, string> = {
  "figma-to-code": "Figma -> Code (Live PR)",
  "code-to-figma": "Code -> Figma (Live Branch)",
  "safety-gate": "Safety Gate (Blocked Draft)",
};

export const designSyncLinks: readonly DesignSyncLink[] = [
  {
    id: "figma-file",
    label: "Mars Bank Figma library",
    href: FIGMA_FILE_URL,
    note: "Full design system file (variables, components, 19 screens).",
  },
  {
    id: "demo-frame",
    label: "Ready for dev frame (2023:14)",
    href: FIGMA_DEMO_FRAME_URL,
    note: "PayID & transfer limits card on Settings (23:2705).",
  },
  {
    id: "button-component",
    label: "Button component (5:4)",
    href: FIGMA_BUTTON_COMPONENT_URL,
    note: "Leading-icon gap target for Sol Account desk buttons (before & after branch).",
  },
  {
    id: "baseline-pr",
    label: "Shipped example (PR #58)",
    href: FIGMA_BASELINE_PR_URL,
    note: "Completed Figma -> Code run for Expedition Credit utilisation (MARS-29).",
  },
  {
    id: "baseline-branch",
    label: "Request queue branch",
    href: FIGMA_BASELINE_BRANCH_URL,
    note: "Code -> Figma branch proposal for .request-queue-item.",
  },
];

export const designSyncPrompts: readonly DesignSyncPrompt[] = [
  {
    id: "figma-to-code-payid-limits",
    direction: "figma-to-code",
    title: "PayID & transfer limits card",
    trigger: `${DESIGN_AGENT_MENTION} in ${DESIGN_CHANNEL}`,
    prompt: `${DESIGN_AGENT_MENTION} implement this ${FIGMA_DEMO_FRAME_URL} (demo run: label PR figma-demo and leave auto-merge off)`,
    whatHappens:
      "Verifies Ready for dev on node 2023:14, opens a design-to-code MARS Story (In Progress), maps Card heading, Register row, and tokens via design/figma-map.json, builds the read-only Settings card + tests, captures /banking/settings at 1440px, and opens a figma-demo PR with Figma vs. live app screenshots side by side.",
    seeIt:
      "Compare PayID & transfer limits on Figma Settings (23:2705) against the PR screenshots and /banking/settings.",
  },
  {
    id: "code-to-figma-button-leading-icon",
    direction: "code-to-figma",
    title: "Leading icons on desk buttons",
    trigger: `${DESIGN_AGENT_MENTION} in ${DESIGN_CHANNEL}`,
    prompt: `${DESIGN_AGENT_MENTION} sync button-leading-icon to Figma (demo run: use a fresh demo branch name, label PR figma-demo, and leave auto-merge off)`,
    whatHappens:
      "Runs design-drift to confirm button-leading-icon is missing-in-figma, opens a design-sync MARS Task (In Progress), creates a fresh timestamped Figma branch, adds a leading-icon slot + preview to Button 5:4, posts before/after screenshots + branch link in Slack and Jira, and opens a figma-demo proposal PR for design/figma-map.json.",
    seeIt:
      "Compare Figma Button 5:4 (before and on the posted Figma branch) beside Send tokens and Open habitat loan on Sol Account (/banking/accounts/acc-everyday).",
  },
  {
    id: "safety-gate-unmarked-slot",
    direction: "safety-gate",
    title: "Block unapproved draft frame",
    trigger: `${DESIGN_AGENT_MENTION} in ${DESIGN_CHANNEL}`,
    prompt: `${DESIGN_AGENT_MENTION} implement this ${FIGMA_UNAPPROVED_SLOT_URL}`,
    whatHappens:
      "Checks node 20:1765 (Slot — MARS-5 settle actions), sees no Ready for dev marker, politely declines in one Slack reply, and creates no Jira ticket or PR. Zero cleanup needed.",
    seeIt:
      "Watch the single-message refusal in #mars-bank-design while Figma node 20:1765 and Jira stay untouched.",
  },
];
