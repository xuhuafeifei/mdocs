/**
 * 按 mode 取 template 组合；对外只暴露 createToolsForMode。
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { AgentMode } from "./system-prompt";
import type { ToolDeps } from "./tool-deps";
import {
  accountTools,
  choiceTools,
  manualTools,
  overwriteTools,
  pluginCliManageTools,
  pluginPipelineTools,
  userSkillManageTools,
  utilityTools,
} from "./tools-template";

export type { ToolDeps };

/**
 * normal → manual + utility + account + choice + overwrite + user_skills
 * plugin-pipeline → choice + pipeline（探测 + submit）+ plugin CLI / query_skill
 */
export function createToolsForMode(
  mode: AgentMode,
  deps: ToolDeps,
): AgentTool[] {
  if (mode === "plugin-pipeline") {
    if (!deps.pipeline) throw new Error("plugin-pipeline mode requires pipeline ctx");
    return [...choiceTools(deps), ...pluginPipelineTools(deps)];
  }

  return [
    ...manualTools(deps),
    ...utilityTools(deps),
    ...accountTools(deps),
    ...choiceTools(deps),
    ...overwriteTools(deps),
    ...userSkillManageTools(deps),
    ...pluginCliManageTools(deps),
  ];
}
