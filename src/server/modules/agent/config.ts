import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  createModels,
  createProvider,
  type Model,
} from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import { runInTransaction } from "../../infra/db/transaction.js";
import {
  clearAgentModelConfigDefaults,
  countAgentModelConfigsByOwner,
  deleteAgentModelConfig,
  findAgentModelConfigById,
  findDefaultAgentModelConfigByOwner,
  insertAgentModelConfig,
  listAgentModelConfigsByOwner,
  listAgentModelConfigsWithApiKey,
  markAgentModelConfigDefault,
  updateAgentModelConfig,
  type AgentModelConfigs,
} from "./repo/agent-model-config.repo.js";
import {
  deleteAgentApiKey,
  getAgentApiKey,
  readAllAgentApiKeys,
  setAgentApiKey,
} from "../secrets/secrets-store";

export const DEEPSEEK_ENDPOINT = "https://api.deepseek.com";

export const MDOCS_SITE_DOCS_BASE =
  "https://xuhuafeifei.github.io/mdocs-site/docs";

export function skillSourceToUrl(source: string | undefined): string | null {
  if (!source?.trim()) return null;
  const pathPart = source
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\//, "")
    .replace(/\.(md|mdx)$/i, "");
  if (!pathPart || pathPart.includes("..")) return null;
  return `${MDOCS_SITE_DOCS_BASE}/${pathPart}.html`;
}

export const AGENT_MODEL_IDS = ["deepseek-flash", "deepseek-v4-pro"] as const;
export type AgentModelId = (typeof AGENT_MODEL_IDS)[number];
export type AgentConfigKind = "deepseek" | "custom";
export type AgentApiType = "openai-completions" | "anthropic-messages";

/** DeepSeek Flash / Pro 官方上下文均为 1M */
export const DEFAULT_AGENT_CONTEXT_WINDOW = 1_000_000;

/**
 * 旧模型名仍可调通，但服务端已切到 V4.1 Flash；写入配置时归一到 deepseek-flash。
 * @see https://api-docs.deepseek.com/ （模型名 deepseek-flash）
 */
const DEEPSEEK_FLASH_ALIASES = new Set([
  "deepseek-flash",
  "deepseek-v4-flash",
  "deepseek-v4-flash-vision-exp",
  "deepseek-v4.1-flash",
  "deepseek-v4.1-flash-expires-on-0910",
]);

const DEEPSEEK_PRESET = {
  baseUrl: DEEPSEEK_ENDPOINT,
  apiType: "openai-completions" as AgentApiType,
  // DeepSeek 只认 max_tokens；pi-ai 默认会发 max_completion_tokens（会被静默忽略）
  compatJson: JSON.stringify({
    supportsDeveloperRole: false,
    supportsReasoningEffort: false,
    maxTokensField: "max_tokens",
  }),
};

export function agentProviderLabel(cfg: Pick<VisitorAgentConfig, "kind" | "providerId" | "name">): string {
  if (cfg.kind === "deepseek") return "Deepseek";
  return cfg.providerId ?? cfg.name;
}

export type AgentCompat = {
  supportsDeveloperRole?: boolean;
  supportsReasoningEffort?: boolean;
  /** DeepSeek 等必须用 max_tokens；默认 max_completion_tokens 会被忽略 */
  maxTokensField?: "max_tokens" | "max_completion_tokens";
};

/** DeepSeek 实际档位；不暴露 medium（官方会映成 high） */
export const AGENT_THINKING_LEVELS = ["off", "low", "high", "max"] as const;
export type AgentThinkingLevel = (typeof AGENT_THINKING_LEVELS)[number];

export function normalizeThinkingLevel(raw: unknown): AgentThinkingLevel {
  const v = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if ((AGENT_THINKING_LEVELS as readonly string[]).includes(v)) {
    return v as AgentThinkingLevel;
  }
  return "low";
}

export type VisitorAgentConfig = {
  id: string;
  ownerVisitorId: string;
  kind: AgentConfigKind;
  providerId: string | null;
  name: string;
  baseUrl: string;
  apiType: AgentApiType;
  modelId: string;
  apiKey: string;
  contextWindow: number;
  /** 单次模型输出上限（含思考与工具参数），默认 8192 */
  maxOutputTokens: number;
  thinkingLevel: AgentThinkingLevel;
  /** 单轮后台运行超时（秒），默认 300 */
  runTimeoutSeconds: number;
  compat: AgentCompat | null;
  isDefault: boolean;
};

export const DEFAULT_AGENT_MAX_OUTPUT_TOKENS = 8192;
export const MIN_AGENT_MAX_OUTPUT_TOKENS = 1024;
export const MAX_AGENT_MAX_OUTPUT_TOKENS = 65536;

export const DEFAULT_AGENT_RUN_TIMEOUT_SECONDS = 300;
export const MIN_AGENT_RUN_TIMEOUT_SECONDS = 60;
export const MAX_AGENT_RUN_TIMEOUT_SECONDS = 3600;

export function normalizeRunTimeoutSeconds(
  value: unknown,
  fallback = DEFAULT_AGENT_RUN_TIMEOUT_SECONDS,
): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.floor(n);
  if (rounded < MIN_AGENT_RUN_TIMEOUT_SECONDS) return MIN_AGENT_RUN_TIMEOUT_SECONDS;
  return Math.min(rounded, MAX_AGENT_RUN_TIMEOUT_SECONDS);
}

export type PublicAgentConfig = Omit<VisitorAgentConfig, "apiKey" | "ownerVisitorId"> & {
  hasApiKey: boolean;
  apiKeyMasked: string | null;
};

export function isAgentModelId(v: string): v is AgentModelId {
  return (AGENT_MODEL_IDS as readonly string[]).includes(v);
}

/** 将 DeepSeek 官方/历史别名归一为白名单模型 id */
export function normalizeDeepseekModelId(raw: string | undefined | null): AgentModelId {
  const id = (raw ?? "").trim();
  if (id === "deepseek-v4-pro") return "deepseek-v4-pro";
  if (DEEPSEEK_FLASH_ALIASES.has(id) || id === "deepseek-flash") return "deepseek-flash";
  if (isAgentModelId(id)) return id;
  return "deepseek-flash";
}

export function normalizeContextWindow(
  value: unknown,
  fallback = DEFAULT_AGENT_CONTEXT_WINDOW,
): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.floor(n);
  if (rounded < 1000) return fallback;
  return Math.min(rounded, 2_000_000);
}

export function normalizeMaxOutputTokens(
  value: unknown,
  fallback = DEFAULT_AGENT_MAX_OUTPUT_TOKENS,
): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  const rounded = Math.floor(n);
  if (rounded < MIN_AGENT_MAX_OUTPUT_TOKENS) return MIN_AGENT_MAX_OUTPUT_TOKENS;
  return Math.min(rounded, MAX_AGENT_MAX_OUTPUT_TOKENS);
}

function resolveConfigName(name: string | undefined, visitorName: string, kind: AgentConfigKind): string {
  const t = name?.trim();
  if (t) return t;
  return kind === "custom" ? `${visitorName}的自定义配置` : `${visitorName}的 ds 配置`;
}

/** 同一访客只留一条默认配置：先清再标。找不到目标行则整段回滚。 */
function assignDefaultAgentModelConfig(ownerVisitorId: string, configId: string): void {
  const updatedAt = new Date().toISOString();
  runInTransaction(() => {
    clearAgentModelConfigDefaults(ownerVisitorId);
    const marked = markAgentModelConfigDefault(configId, ownerVisitorId, updatedAt);
    if (!marked) throw new Error("config_not_found");
  });
}

export function maskApiKey(apiKey: string): string {
  return apiKey.length <= 4 ? "…" : `…${apiKey.slice(-4)}`;
}

function parseCompat(raw: string | null): AgentCompat | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AgentCompat;
  } catch {
    return null;
  }
}

function rowToConfig(row: AgentModelConfigs): VisitorAgentConfig | null {
  if (!row.base_url) return null;
  const apiKey = getAgentApiKey(row.id) ?? "";
  if (!apiKey && !row.api_key) return null;
  // 兼容：DB 里还有 api_key 说明迁移没跑过，优先用 secrets 的，没有就用 DB 的
  const effectiveApiKey = apiKey || row.api_key;
  return {
    id: row.id,
    ownerVisitorId: row.owner_visitor_id,
    kind: row.kind === "custom" ? "custom" : "deepseek",
    providerId: row.provider_id,
    name: row.name,
    baseUrl: row.base_url,
    apiType: row.api_type === "anthropic-messages" ? "anthropic-messages" : "openai-completions",
    modelId: row.model_id,
    apiKey: effectiveApiKey,
    contextWindow: normalizeContextWindow(row.context_window),
    maxOutputTokens: normalizeMaxOutputTokens(row.max_output_tokens),
    thinkingLevel: normalizeThinkingLevel(row.thinking_level),
    runTimeoutSeconds: normalizeRunTimeoutSeconds(row.run_timeout_seconds),
    compat: parseCompat(row.compat_json),
    isDefault: row.is_default === 1,
  };
}

let apiKeysMigrated = false;

/**
 * 把 DB 里的旧 api_key 迁移到 secrets 文件。
 * 幂等：只迁 DB 里有、secrets 里没有的。
 * 迁完后不清空 DB 字段（兼容旧代码读 DB），
 * 新代码优先读 secrets，DB 里的仅作兼容兜底。
 */
function migrateApiKeysFromDbIfNeeded(): void {
  if (apiKeysMigrated) return;
  apiKeysMigrated = true;

  try {
    const rows = listAgentModelConfigsWithApiKey();
    if (rows.length === 0) return;

    const existing = readAllAgentApiKeys();
    let migrated = 0;
    for (const row of rows) {
      if (!existing[row.id]) {
        setAgentApiKey(row.id, row.api_key);
        migrated++;
      }
    }
    if (migrated > 0) {
      console.log(`[agent-config] migrated ${migrated} api keys from DB to secrets file`);
    }
  } catch (err) {
    // 迁移失败不影响运行，顶多继续读 DB
    console.warn("[agent-config] migrate api keys failed:", err);
  }
}

export function getVisitorAgentConfig(visitorId: string): VisitorAgentConfig | null {
  migrateApiKeysFromDbIfNeeded();
  const row = findDefaultAgentModelConfigByOwner(visitorId);
  return row ? rowToConfig(row) : null;
}

export function listVisitorAgentConfigs(visitorId: string): PublicAgentConfig[] {
  migrateApiKeysFromDbIfNeeded();
  return listAgentModelConfigsByOwner(visitorId)
    .map((row) => rowToConfig(row))
    .filter((cfg): cfg is VisitorAgentConfig => cfg !== null)
    .map(toPublicAgentConfig);
}

export function toPublicAgentConfig(cfg: VisitorAgentConfig): PublicAgentConfig {
  const { apiKey, ownerVisitorId: _, ...rest } = cfg;
  return {
    ...rest,
    hasApiKey: Boolean(apiKey),
    apiKeyMasked: apiKey ? maskApiKey(apiKey) : null,
  };
}

function buildConfigRow(input: {
  ownerVisitorId: string;
  visitorName: string;
  id: string;
  existing: AgentModelConfigs | null;
  kind?: string;
  modelId?: string;
  name?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  thinkingLevel?: string;
  runTimeoutSeconds?: number;
  providerId?: string;
  baseUrl?: string;
  apiType?: string;
  isDefault: boolean;
}): AgentModelConfigs {
  const existing = input.existing;

  const kind: AgentConfigKind = input.kind === "custom" ? "custom" : "deepseek";
  const name =
    input.name !== undefined
      ? resolveConfigName(input.name, input.visitorName, kind)
      : existing?.name ?? resolveConfigName(undefined, input.visitorName, kind);
  const contextWindow = normalizeContextWindow(input.contextWindow ?? existing?.context_window);
  const maxOutputTokens = normalizeMaxOutputTokens(
    input.maxOutputTokens ?? existing?.max_output_tokens,
  );
  const thinkingLevel = normalizeThinkingLevel(
    input.thinkingLevel ?? existing?.thinking_level ?? "low",
  );
  const runTimeoutSeconds = normalizeRunTimeoutSeconds(
    input.runTimeoutSeconds ?? existing?.run_timeout_seconds,
  );
  const updated_at = new Date().toISOString();

  if (kind === "custom") {
    const baseUrlRaw = (input.baseUrl ?? existing?.base_url ?? "").trim().replace(/\/+$/, "");
    if (!baseUrlRaw.startsWith("https://")) throw new Error("invalid_base_url");
    let hostname = "";
    try {
      hostname = new URL(baseUrlRaw).hostname;
    } catch {
      throw new Error("invalid_base_url");
    }
    const providerIdRaw = input.providerId?.trim() ?? existing?.provider_id ?? hostname;
    const providerId = providerIdRaw || null;
    if (providerId && !/^[a-z0-9][a-z0-9._-]*$/.test(providerId)) {
      throw new Error("invalid_provider_id");
    }
    const apiType =
      (input.apiType ?? existing?.api_type) === "anthropic-messages"
        ? "anthropic-messages"
        : "openai-completions";
    const modelId = (input.modelId ?? existing?.model_id ?? "").trim();
    if (!modelId) throw new Error("model_id_required");

    return {
      id: input.id,
      owner_visitor_id: input.ownerVisitorId,
      name,
      provider: "custom",
      kind: "custom",
      provider_id: providerId,
      base_url: baseUrlRaw,
      api_type: apiType,
      compat_json: null,
      model_id: modelId,
      api_key: "", // apiKey 存 secrets 文件，DB 不再存明文
      context_window: contextWindow,
      max_output_tokens: maxOutputTokens,
      thinking_level: thinkingLevel,
      run_timeout_seconds: runTimeoutSeconds,
      is_default: input.isDefault ? 1 : 0,
      updated_at,
    };
  }

  const modelId = normalizeDeepseekModelId(input.modelId ?? existing?.model_id);

  return {
    id: input.id,
    owner_visitor_id: input.ownerVisitorId,
    name,
    provider: "deepseek",
    kind: "deepseek",
    provider_id: null,
    base_url: DEEPSEEK_PRESET.baseUrl,
    api_type: DEEPSEEK_PRESET.apiType,
    compat_json: DEEPSEEK_PRESET.compatJson,
    model_id: modelId,
    api_key: "", // apiKey 存 secrets 文件，DB 不再存明文
    context_window: contextWindow,
    max_output_tokens: maxOutputTokens,
    thinking_level: thinkingLevel,
    run_timeout_seconds: runTimeoutSeconds,
    is_default: input.isDefault ? 1 : 0,
    updated_at,
  };
}

/** 新建或更新配置；无 id 为新建，有 id 为更新 */
export function upsertVisitorAgentConfig(input: {
  ownerVisitorId: string;
  visitorName: string;
  id?: string;
  isDefault?: boolean;
  kind?: string;
  modelId?: string;
  apiKey?: string;
  name?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  thinkingLevel?: string;
  runTimeoutSeconds?: number;
  providerId?: string;
  baseUrl?: string;
  apiType?: string;
}): VisitorAgentConfig {
  let existing = input.id
    ? findAgentModelConfigById(input.id, input.ownerVisitorId)
    : null;
  if (input.id && !existing) throw new Error("config_not_found");
  // 不带 id 且没重填 key：视为更新当前默认配置（设置页常见“只改超时/档位”）。
  if (!input.id && !existing && !input.apiKey?.trim()) {
    existing = findDefaultAgentModelConfigByOwner(input.ownerVisitorId);
  }

  // apiKey 校验：新建必须传，更新可选（不传就保留原有）
  let apiKeyToSave: string;
  if (input.apiKey !== undefined && input.apiKey.trim()) {
    apiKeyToSave = input.apiKey.trim();
  } else if (existing) {
    const existingKey = getAgentApiKey(existing.id) ?? existing.api_key;
    apiKeyToSave = existingKey;
  } else {
    throw new Error("api_key_required");
  }
  if (!apiKeyToSave) throw new Error("api_key_required");

  const total = countAgentModelConfigsByOwner(input.ownerVisitorId);
  const makeDefault =
    input.isDefault === true ||
    (!input.id && total === 0) ||
    (existing?.is_default === 1 && input.isDefault !== false);

  const row = buildConfigRow({
    ...input,
    id: existing?.id ?? input.id ?? randomUUID(),
    existing: existing ?? null,
    isDefault: false,
  });

  if (existing) {
    row.is_default = makeDefault ? 1 : 0;
    updateAgentModelConfig(row);
  } else {
    insertAgentModelConfig(row);
  }

  if (makeDefault) {
    assignDefaultAgentModelConfig(input.ownerVisitorId, row.id);
  }

  // apiKey 存 secrets 文件
  setAgentApiKey(row.id, apiKeyToSave);

  return rowToConfig(findAgentModelConfigById(row.id, input.ownerVisitorId)!)!;
}

/** 只改当前默认配置的思考档位（给 Agent tool 用） */
export function setDefaultThinkingLevel(
  ownerVisitorId: string,
  levelRaw: string,
): PublicAgentConfig {
  const row = findDefaultAgentModelConfigByOwner(ownerVisitorId);
  if (!row) throw new Error("config_not_found");
  const level = normalizeThinkingLevel(levelRaw);
  const next: AgentModelConfigs = {
    ...row,
    thinking_level: level,
    updated_at: new Date().toISOString(),
  };
  updateAgentModelConfig(next);
  const cfg = rowToConfig(findAgentModelConfigById(row.id, ownerVisitorId)!);
  if (!cfg) throw new Error("config_not_found");
  return toPublicAgentConfig(cfg);
}

export function setVisitorDefaultAgentConfig(ownerVisitorId: string, configId: string): PublicAgentConfig {
  assignDefaultAgentModelConfig(ownerVisitorId, configId);
  const cfg = findAgentModelConfigById(configId, ownerVisitorId);
  if (!cfg) throw new Error("config_not_found");
  const parsed = rowToConfig(cfg);
  if (!parsed) throw new Error("config_not_found");
  return toPublicAgentConfig(parsed);
}

export function deleteVisitorAgentConfig(ownerVisitorId: string, configId: string): void {
  const existing = findAgentModelConfigById(configId, ownerVisitorId);
  if (!existing) throw new Error("config_not_found");

  const wasDefault = existing.is_default === 1;
  deleteAgentModelConfig(configId, ownerVisitorId);
  deleteAgentApiKey(configId);

  if (!wasDefault) return;

  const next = listAgentModelConfigsByOwner(ownerVisitorId)[0];
  if (next) {
    assignDefaultAgentModelConfig(ownerVisitorId, next.id);
  }
}

export function resolveSkillsRoot(): string | null {
  const override = process.env.MDOCS_AGENT_SKILLS_DIR?.trim();
  if (override) return fs.existsSync(override) ? path.resolve(override) : null;
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    const skills = path.join(dir, "agent-skills");
    if (fs.existsSync(path.join(dir, "package.json")) && fs.existsSync(path.join(skills, "index.json"))) {
      return skills;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** 访客模型配置 → pi-ai Model（jobs / suggest / chat 共用；不含 chat run）。 */
export function createAgentModel(cfg: VisitorAgentConfig) {
  const providerId = cfg.providerId ?? `mdocs-${cfg.id.slice(0, 8)}`;
  const apiKey = cfg.apiKey;
  const auth = {
    apiKey: {
      name: "LLM API key",
      async resolve() {
        return { auth: { apiKey }, source: "visitor_config" as const };
      },
    },
  };

  const models = createModels();
  if (cfg.apiType === "anthropic-messages") {
    const model: Model<"anthropic-messages"> = {
      id: cfg.modelId,
      name: cfg.modelId,
      api: "anthropic-messages",
      provider: providerId,
      baseUrl: cfg.baseUrl,
      reasoning: false,
      // 不含 image 时，pi-ai 会把图片换成 “(image omitted: model does not support images)”
      input: ["text", "image"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: cfg.contextWindow,
      maxTokens: cfg.maxOutputTokens,
    };
    models.setProvider(
      createProvider({
        id: providerId,
        name: agentProviderLabel(cfg),
        baseUrl: cfg.baseUrl,
        auth,
        models: [model],
        api: anthropicMessagesApi(),
      }),
    );
  } else {
    // DeepSeek 只认 max_tokens；pi-ai 对 deepseek.com 默认发 max_completion_tokens 会被静默忽略
    const needsMaxTokensField =
      cfg.kind === "deepseek" || cfg.baseUrl.includes("deepseek.com");
    const compat = {
      ...(cfg.compat ?? {}),
      ...(needsMaxTokensField ? { maxTokensField: "max_tokens" as const } : {}),
    };
    const model: Model<"openai-completions"> = {
      id: cfg.modelId,
      name: cfg.modelId,
      api: "openai-completions",
      provider: providerId,
      baseUrl: cfg.baseUrl,
      reasoning: true,
      // 不含 image 时，pi-ai 会把图片换成 “(image omitted: model does not support images)”
      input: ["text", "image"],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      contextWindow: cfg.contextWindow,
      maxTokens: cfg.maxOutputTokens,
      compat: Object.keys(compat).length > 0 ? compat : undefined,
    };
    models.setProvider(
      createProvider({
        id: providerId,
        name: agentProviderLabel(cfg),
        baseUrl: cfg.baseUrl,
        auth,
        models: [model],
        api: openAICompletionsApi(),
      }),
    );
  }

  const resolved = models.getModel(providerId, cfg.modelId);
  if (!resolved) throw new Error("model_not_found");
  return { models, model: resolved };
}
