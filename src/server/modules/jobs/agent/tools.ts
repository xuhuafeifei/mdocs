/**
 * Job Agent 工具集：白名单组装，后续加工具只改这里。
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { ToolDeps } from "../../agent/core/tools/deps";
import { deepseekWebTools } from "../../agent/core/tools/web";
import { getNowTool } from "../../agent/core/tools/time";
import { jobAppendDataTool } from "./tools-job-data";
import type { JobAgentContext } from "./types";

export function createJobAgentTools(
  ctx: JobAgentContext,
  toolDeps: ToolDeps,
): AgentTool[] {
  return [
    getNowTool(),
    ...deepseekWebTools(toolDeps),
    jobAppendDataTool(ctx),
  ];
}
