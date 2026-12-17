// @vitest-environment node

import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { getLedgerRepository } from "@/lib/server/ledger-repository";
import { PATCH } from "./route";

describe("cards route", () => {
  beforeEach(async () => {
    await getLedgerRepository().resetAll("cameron");
  });

  it("updates a card for the signed-in resident", async () => {
    const response = await PATCH(
      new NextRequest("http://localhost/api/cards", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: "marsbank-demo-session=cameron",
        },
        body: JSON.stringify({
          cardId: "card-everyday",
          status: "frozen",
        }),
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      snapshot: {
        cards: expect.arrayContaining([
          expect.objectContaining({
            id: "card-everyday",
            status: "frozen",
          }),
        ]),
      },
    });
  });

  it("rejects an invalid card state", async () => {
    const response = await PATCH(
      new NextRequest("http://localhost/api/cards", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: "marsbank-demo-session=cameron",
        },
        body: JSON.stringify({
          cardId: "card-everyday",
          status: "lost",
        }),
      }),
    );
    expect(response.status).toBe(400);
  });

  it("updates per-sol spend cap and channel toggles and clears the cap", async () => {
    const setCapAndChannel = await PATCH(
      new NextRequest("http://localhost/api/cards", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: "marsbank-demo-session=cameron",
        },
        body: JSON.stringify({
          cardId: "card-everyday",
          solSpendCap: 75000,
          channels: { airlockTap: false, offHabitatRemote: true },
        }),
      }),
    );

    expect(setCapAndChannel.status).toBe(200);
    expect(await setCapAndChannel.json()).toMatchObject({
      snapshot: {
        cards: expect.arrayContaining([
          expect.objectContaining({
            id: "card-everyday",
            status: "active",
            controls: {
              solSpendCap: 75000,
              channels: { airlockTap: false, offHabitatRemote: true },
            },
          }),
        ]),
      },
    });

    const clearCap = await PATCH(
      new NextRequest("http://localhost/api/cards", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: "marsbank-demo-session=cameron",
        },
        body: JSON.stringify({
          cardId: "card-everyday",
          solSpendCap: null,
        }),
      }),
    );
    expect(clearCap.status).toBe(200);
    expect(await clearCap.json()).toMatchObject({
      snapshot: {
        cards: expect.arrayContaining([
          expect.objectContaining({
            id: "card-everyday",
            controls: {
              solSpendCap: null,
              channels: { airlockTap: false, offHabitatRemote: true },
            },
          }),
        ]),
      },
    });
  });

  it("rejects invalid spend caps, channel payloads, empty updates, and unknown cards", async () => {
    const invalidBodies = [
      { cardId: "card-everyday" },
      { cardId: "card-everyday", solSpendCap: 0 },
      { cardId: "card-everyday", solSpendCap: -500 },
      { cardId: "card-everyday", solSpendCap: 12.5 },
      { cardId: "card-everyday", solSpendCap: "50000" },
      { cardId: "card-everyday", channels: {} },
      { cardId: "card-everyday", channels: { airlockTap: "yes" } },
      { cardId: "card-everyday", channels: { unknownChannel: true } },
    ];

    for (const payload of invalidBodies) {
      const response = await PATCH(
        new NextRequest("http://localhost/api/cards", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            cookie: "marsbank-demo-session=cameron",
          },
          body: JSON.stringify(payload),
        }),
      );
      expect(response.status, JSON.stringify(payload)).toBe(400);
    }

    const unknownCard = await PATCH(
      new NextRequest("http://localhost/api/cards", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          cookie: "marsbank-demo-session=cameron",
        },
        body: JSON.stringify({
          cardId: "card-nonexistent",
          solSpendCap: 25000,
        }),
      }),
    );
    expect(unknownCard.status).toBe(404);
  });
});
