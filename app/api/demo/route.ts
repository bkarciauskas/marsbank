import type { NextRequest } from "next/server";
import { liveDemoWorkspace } from "@/lib/demo/workspace";
import { demoConsole } from "@/lib/server/demo-console";
import { demoHandlers } from "./handlers";

const demo = demoHandlers(demoConsole(liveDemoWorkspace()));

export function GET(request: NextRequest) {
  return demo.status(request);
}

export function POST(request: NextRequest) {
  return demo.act(request);
}
