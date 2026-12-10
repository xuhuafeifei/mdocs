export type AgentModeParam = "normal" | "plugin-pipeline";

export function parseAgentMode(raw: unknown): AgentModeParam {
  if (typeof raw !== "string") return "normal";
  const t = raw.trim();
  if (t === "plugin-pipeline") return "plugin-pipeline";
  return "normal";
}
