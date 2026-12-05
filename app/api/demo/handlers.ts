import { type NextRequest, NextResponse } from "next/server";
import {
  DEMO_SCENARIO_COOKIE,
  isDemoScenario,
  scenarioFromCookie,
  type DemoScenarioId,
} from "@/lib/demo/scenarios";
import type { DemoConsole } from "@/lib/server/demo-console";

function activeFrom(request: NextRequest): DemoScenarioId | null {
  return scenarioFromCookie(request.cookies.get(DEMO_SCENARIO_COOKIE)?.value);
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge,
    path: "/",
  };
}

function withScenario(
  response: NextResponse,
  scenario: DemoScenarioId | null,
): NextResponse {
  if (scenario) {
    response.cookies.set(
      DEMO_SCENARIO_COOKIE,
      scenario,
      cookieOptions(60 * 60 * 8),
    );
    return response;
  }
  response.cookies.set(DEMO_SCENARIO_COOKIE, "", cookieOptions(0));
  return response;
}

export type DemoHandlers = {
  status(request: NextRequest): Promise<NextResponse>;
  act(request: NextRequest): Promise<NextResponse>;
  hookActivity(): Promise<NextResponse>;
};

export function demoHandlers(console: DemoConsole): DemoHandlers {
  return {
    async status(request) {
      return NextResponse.json(console.status(activeFrom(request)));
    },

    async act(request) {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return NextResponse.json(
          { error: "Choose a demo action." },
          { status: 400 },
        );
      }

      if (typeof body !== "object" || body === null) {
        return NextResponse.json(
          { error: "Choose a demo action." },
          { status: 400 },
        );
      }

      const action = "action" in body ? body.action : undefined;
      const scenario = "scenario" in body ? body.scenario : undefined;

      if (action === "reset-all") {
        const result = await console.resetAll();
        return withScenario(NextResponse.json(result), result.active);
      }

      if (action === "setup") {
        if (!isDemoScenario(scenario)) {
          return NextResponse.json(
            { error: "Choose a demo walk." },
            { status: 400 },
          );
        }
        const result = await console.setup(scenario);
        return withScenario(NextResponse.json(result), result.active);
      }

      if (action === "reset") {
        if (!isDemoScenario(scenario)) {
          return NextResponse.json(
            { error: "Choose a demo walk." },
            { status: 400 },
          );
        }
        const result = await console.reset(scenario, activeFrom(request));
        return withScenario(NextResponse.json(result), result.active);
      }

      return NextResponse.json(
        { error: "Choose a demo action." },
        { status: 400 },
      );
    },

    async hookActivity() {
      return NextResponse.json({ entries: console.hookActivity() });
    },
  };
}
