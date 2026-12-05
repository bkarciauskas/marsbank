import {
  agentGuardrail,
  plantAgentScenario,
  revertAgentGuardrails,
  revertAgentScenario,
  withAgentLock,
} from "../demo/agent-guardrails";
import {
  clearHookActivity,
  readHookActivity,
  type HookActivityEntry,
} from "../demo/hook-activity";
import { clearHookStamp } from "../demo/hook-stamp";
import {
  hookKitInstalled,
  installHookKit,
  isHookKit,
  uninstallAllHookKits,
  uninstallHookKit,
} from "../demo/install-hooks";
import { restoreDemoSources } from "../demo/restore-sources";
import {
  isAgentGuardrailsScenario,
  type DemoScenarioId,
} from "../demo/scenarios";
import type { DemoWorkspace } from "../demo/workspace";
import { defaultDemoResident } from "../fixtures";
import { getLedgerRepository } from "./ledger-repository";

export type DemoGuardrail = {
  scenario: DemoScenarioId;
  output: string;
};

export type DemoStatus = {
  active: DemoScenarioId | null;
  hooksInstalled: boolean;
  guardrail: DemoGuardrail | null;
};

export type DemoConsole = {
  status(active: DemoScenarioId | null): DemoStatus;
  setup(scenario: DemoScenarioId): Promise<DemoStatus>;
  reset(
    scenario: DemoScenarioId,
    active: DemoScenarioId | null,
  ): Promise<DemoStatus>;
  resetAll(): Promise<DemoStatus>;
  hookActivity(): HookActivityEntry[];
};

export function demoConsole(workspace: DemoWorkspace): DemoConsole {
  function status(
    active: DemoScenarioId | null,
    guardrail: DemoGuardrail | null = null,
  ): DemoStatus {
    return {
      active,
      hooksInstalled: hookKitInstalled(workspace, "hooks"),
      guardrail,
    };
  }

  async function restoreRegisters(): Promise<void> {
    clearHookStamp(workspace);
    clearHookActivity(workspace);
    restoreDemoSources(workspace);
    await withAgentLock(workspace, () => {
      revertAgentGuardrails(workspace);
    });
    await getLedgerRepository().resetAll(defaultDemoResident.slug);
  }

  return {
    status(active) {
      return status(active);
    },

    async setup(scenario) {
      if (isAgentGuardrailsScenario(scenario)) {
        const output = await withAgentLock(workspace, async () => {
          await restoreRegisters();
          if (isHookKit(scenario)) installHookKit(workspace, scenario);
          plantAgentScenario(workspace, scenario);
          return agentGuardrail(workspace, scenario);
        });
        return status(scenario, { scenario, output });
      }
      await restoreRegisters();
      if (isHookKit(scenario)) installHookKit(workspace, scenario);
      return status(scenario);
    },

    async reset(scenario, active) {
      await withAgentLock(workspace, async () => {
        await restoreRegisters();
        revertAgentScenario(workspace, scenario);
      });
      if (isHookKit(scenario)) uninstallHookKit(workspace, scenario);
      const next = active === scenario ? null : active;
      return status(next);
    },

    async resetAll() {
      await restoreRegisters();
      uninstallAllHookKits(workspace);
      return status(null);
    },

    hookActivity() {
      return readHookActivity(workspace);
    },
  };
}
