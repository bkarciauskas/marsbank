import { liveDemoWorkspace } from "@/lib/demo/workspace";
import { demoConsole } from "@/lib/server/demo-console";
import { demoHandlers } from "../handlers";

const demo = demoHandlers(demoConsole(liveDemoWorkspace()));

export function GET() {
  return demo.hookActivity();
}
