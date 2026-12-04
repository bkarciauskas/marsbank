import "@testing-library/jest-dom/vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DemoConsole } from "./demo-console";

function jsonResponse(body: unknown): Response {
  return Response.json(body);
}

function mockDemoFetch(
  active: "hooks" | "debug-mode" | null = null,
  hooksInstalled = false,
) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/api/demo/hook-activity")) {
      return jsonResponse({ entries: [] });
    }
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body ?? "{}")) as {
        action?: string;
        scenario?: string;
      };
      if (body.action === "setup") {
        return jsonResponse({
          active: body.scenario ?? null,
          hooksInstalled: body.scenario === "hooks",
        });
      }
      if (body.action === "reset-all") {
        return jsonResponse({ active: null, hooksInstalled: false });
      }
      if (body.action === "reset") {
        return jsonResponse({ active: null, hooksInstalled: false });
      }
    }
    return jsonResponse({ active, hooksInstalled });
  });
}

describe("DemoConsole", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", mockDemoFetch(null));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps hooks activity and PII prompts on the hooks tab only", async () => {
    render(<DemoConsole />);

    expect(await screen.findByText("Hooks activity")).toBeInTheDocument();
    expect(
      screen.getByText(
        "beforeSubmitPrompt blocks the ask before the agent starts.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Cursor Debug Mode/ }));
    expect(screen.queryByText("Hooks activity")).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        "beforeSubmitPrompt blocks the ask before the agent starts.",
      ),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Cursor Hooks/ }));
    expect(screen.getByText("Hooks activity")).toBeInTheDocument();
  });

  it("stages the hooks walk from setup", async () => {
    const fetchMock = vi.mocked(fetch);
    render(<DemoConsole />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Setup" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/demo",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ action: "setup", scenario: "hooks" }),
        }),
      ),
    );
    expect(
      (await screen.findAllByText("Staged · hooks installed")).length,
    ).toBeGreaterThan(0);
  });

  it("lists the four customer bug triage prompts on the Agent SDK tab and copies one", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    render(<DemoConsole />);

    fireEvent.click(screen.getByRole("tab", { name: "Agent SDK" }));

    const panel = screen.getByRole("tabpanel", { name: "Agent SDK" });
    expect(
      within(panel).getByRole("heading", { name: "Customer Bug Triage Prompts" }),
    ).toBeInTheDocument();
    expect(within(panel).getAllByRole("listitem")).toHaveLength(4);
    expect(
      within(panel).getAllByText("Existing Jira Bug (Duplicate Catch)"),
    ).toHaveLength(2);
    expect(
      within(panel).getAllByText("New Bug (Live Repro + Auto-Fix PR)"),
    ).toHaveLength(2);
    expect(within(panel).getAllByText("What happens")).toHaveLength(4);
    expect(screen.queryByText("Hooks activity")).not.toBeInTheDocument();

    const card = within(panel).getByRole("listitem", {
      name: "Received tokens block sending",
    });
    fireEvent.click(within(card).getByRole("button", { name: /^Copy prompt/ }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        expect.stringMatching(/^@Mars Triage Aaron paid my 200,000 token request/),
      ),
    );
    expect(
      await within(card).findByRole("button", { name: /^Copied prompt/ }),
    ).toBeInTheDocument();
  });

  it("lists the Design Sync prompts, quick links, and reset commands and copies one", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    render(<DemoConsole />);

    fireEvent.click(screen.getByRole("tab", { name: "Design Sync" }));

    const panel = screen.getByRole("tabpanel", { name: "Design Sync" });
    expect(
      within(panel).getByRole("heading", { name: "Design Sync Prompts" }),
    ).toBeInTheDocument();
    const linksList = within(panel).getByRole("list", {
      name: "Design sync quick links",
    });
    expect(within(linksList).getAllByRole("link")).toHaveLength(5);
    expect(
      within(linksList).getByRole("link", { name: /Button component \(5:4\)/ }),
    ).toHaveAttribute(
      "href",
      "https://www.figma.com/design/WV9rQu1zH0OmIgzkYtaI77?node-id=5-4",
    );

    const card = within(panel).getByRole("listitem", {
      name: "PayID & transfer limits card",
    });
    fireEvent.click(within(card).getByRole("button", { name: /^Copy prompt/ }));

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        expect.stringContaining("node-id=2023-14"),
      ),
    );
    expect(
      await within(card).findByRole("button", { name: /^Copied prompt/ }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(panel).getByRole("button", { name: "Copy reset figma demo" }),
    );
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("reset figma demo"),
    );
  });

  it("resets every walk from the console header", async () => {
    vi.stubGlobal("fetch", mockDemoFetch("debug-mode"));
    render(<DemoConsole />);

    expect((await screen.findAllByText("Staged")).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Reset all" }));

    await waitFor(() =>
      expect(vi.mocked(fetch)).toHaveBeenCalledWith(
        "/api/demo",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ action: "reset-all" }),
        }),
      ),
    );
    expect(screen.queryAllByText("Staged")).toHaveLength(0);
    expect(screen.queryAllByText(/hooks installed/i)).toHaveLength(0);
  });
});
