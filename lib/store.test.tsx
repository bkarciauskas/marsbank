import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { seedSnapshotForSlug } from "./fixtures";
import { updateCard } from "./ledger";
import { BankProvider, useBank } from "./store";
import { createLedgerFetch } from "@/test-utils/ledger-fetch";

function FirstAccountName() {
  const { snapshot } = useBank();
  return <span>{snapshot.accounts[0]?.name}</span>;
}

describe("BankProvider", () => {
  it("loads the hosted register", async () => {
    render(
      <BankProvider>
        <FirstAccountName />
      </BankProvider>,
    );

    await waitFor(() => expect(fetch).toHaveBeenCalledWith(
      "/api/register",
      { cache: "no-store" },
    ));
  });

  it("opens the signed-in resident register", async () => {
    vi.stubGlobal(
      "fetch",
      createLedgerFetch(seedSnapshotForSlug("aaron")),
    );
    render(
      <BankProvider customerSlug="aaron">
        <FirstAccountName />
      </BankProvider>,
    );

    await waitFor(() =>
      expect(screen.getByText("Tharsis Rise Habitat")).toBeInTheDocument(),
    );
  });

  it("ignores stale out-of-order card control responses with older revisions", async () => {
    const initial = structuredClone(seedSnapshotForSlug("cameron"));
    const cardId = initial.cards[0]!.id;
    const revAfterFirst = updateCard(initial, cardId, {
      channels: { airlockTap: false },
    });
    const revAfterSecond = updateCard(revAfterFirst, cardId, {
      channels: { offHabitatRemote: false },
    });

    let resolveFirst!: (response: Response) => void;
    let resolveSecond!: (response: Response) => void;
    let patchCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : String(input);
        if (url === "/api/register") {
          return Promise.resolve(
            new Response(JSON.stringify({ snapshot: initial }), {
              headers: { "Content-Type": "application/json" },
              status: 200,
            }),
          );
        }
        if (url === "/api/cards" && init?.method === "PATCH") {
          patchCount += 1;
          if (patchCount === 1) {
            return new Promise<Response>((resolve) => {
              resolveFirst = resolve;
            });
          }
          return new Promise<Response>((resolve) => {
            resolveSecond = resolve;
          });
        }
        return Promise.resolve(new Response(null, { status: 404 }));
      }),
    );

    function Probe() {
      const { snapshot, updateCardControls } = useBank();
      const channels = snapshot.cards[0]!.controls.channels;
      return (
        <div>
          <span>
            {`rev:${snapshot.revision} airlock:${channels.airlockTap} remote:${channels.offHabitatRemote}`}
          </span>
          <button
            onClick={() =>
              void updateCardControls(cardId, {
                channels: { airlockTap: false },
              })
            }
            type="button"
          >
            Toggle airlock
          </button>
          <button
            onClick={() =>
              void updateCardControls(cardId, {
                channels: { offHabitatRemote: false },
              })
            }
            type="button"
          >
            Toggle remote
          </button>
        </div>
      );
    }

    render(
      <BankProvider>
        <Probe />
      </BankProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByText(
          `rev:${initial.revision} airlock:true remote:true`,
        ),
      ).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Toggle airlock" }));
    fireEvent.click(screen.getByRole("button", { name: "Toggle remote" }));

    await act(async () => {
      resolveSecond(
        new Response(JSON.stringify({ snapshot: revAfterSecond }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    });

    expect(
      screen.getByText(
        `rev:${revAfterSecond.revision} airlock:false remote:false`,
      ),
    ).toBeInTheDocument();

    await act(async () => {
      resolveFirst(
        new Response(JSON.stringify({ snapshot: revAfterFirst }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    });

    expect(
      screen.getByText(
        `rev:${revAfterSecond.revision} airlock:false remote:false`,
      ),
    ).toBeInTheDocument();
  });
});
