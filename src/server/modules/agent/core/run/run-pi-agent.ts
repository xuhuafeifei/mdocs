/**
 * 已装配好的 Pi Agent：subscribe → prompt → abort 收尾。
 * session 落盘 + text_delta/error + tool→SSE 在此；context_usage/done 由调用方发。
 */
import type { Agent, AgentEvent } from "@earendil-works/pi-agent-core";
import type { AgentSessionManager } from "../session/session-manager";
import type {
  AgentStreamEvent,
  AgentWebSearchResults,
} from "./stream-events";
import { createToolUiEffectsHandler } from "../tools/tool-ui-effects";
import {
  detailFromToolCallCard,
  isWriteTool,
  toolCallCardFromArgs,
  toolCallCardFromResult,
  toolCallDetailFromArgs,
  toolCallDetailFromResult,
  toolCallErrorDetail,
  toolCallLabel,
  toolCallPreparingDetail,
  writeToolBodyText,
  type ToolCallCardParts,
} from "../tools/tool-call-ui";
import { cancelVisitorChoices } from "../interaction/choice-pending";
import { cancelVisitorEditorDrafts } from "../interaction/editor-draft-wait";
import { cancelVisitorSkillForms } from "../skills/skill-form-pending";
import {
  extractToolResultText,
  normalizeToolArguments,
  shouldPersistToolResult,
  slimPersistArguments,
  slimPersistResultText,
} from "../session/session-tool-persist";

function webResultsFromToolResult(result: unknown): AgentWebSearchResults | undefined {
  const details = (
    result && typeof result === "object"
      ? (result as { details?: Record<string, unknown> }).details
      : null
  ) as Record<string, unknown> | null | undefined;
  if (!details) return undefined;
  const query = String(details.query ?? "").trim();
  const raw = details.results;
  if (!Array.isArray(raw)) return undefined;
  const items = raw
    .map((row) => {
      const r = row && typeof row === "object" ? (row as Record<string, unknown>) : null;
      if (!r) return null;
      const title = String(r.title ?? "").trim();
      const url = String(r.url ?? "").trim();
      if (!title || !url) return null;
      const snippet = String(r.snippet ?? "").trim();
      const summary = String(r.summary ?? "").trim();
      const content = String(r.content ?? "").trim();
      return {
        title,
        url,
        snippet: snippet || summary.slice(0, 200),
        summary: summary || undefined,
        content: content || undefined,
        siteName: (r.siteName as string | null | undefined) ?? null,
        siteIcon: (r.siteIcon as string | null | undefined) ?? null,
        date: (r.date as string | null | undefined) ?? null,
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  return { query, items };
}

export type PiRunTrack = {
  emittedError: boolean;
  lastUsageInput: number;
};

export type RunPiAgentParams = {
  agent: Agent;
  message: string;
  /** 本轮多模态图片（pi ImageContent）；不落盘 */
  images?: Array<{ type: "image"; data: string; mimeType: string }>;
  /** 本轮引用；落盘到 user 行，不写入展开正文 */
  skillNames?: string[];
  /** 本轮附件 Ref；落盘到 user 行 */
  assets?: Array<{ id: string; name: string; mime: string; bytes: number }>;
  /** 本轮附件的 session 工具行；跟在 user 行后落盘，供下一轮 hydrate 重建 */
  attachmentToolRows?: Array<{
    toolCallId: string;
    toolName: string;
    arguments: Record<string, unknown>;
    resultText: string;
    isError?: boolean;
  }>;
  /** 落盘用的 user 可见文本（可与 prompt 文本不同） */
  persistContent?: string;
  visitorId: string;
  sessionId: string;
  sessionManager: AgentSessionManager;
  /** 本轮 Model.maxTokens，截断提醒用 */
  maxOutputTokens: number;
  onEvent: (event: AgentStreamEvent) => void;
  signal?: AbortSignal;
};

export async function runPiAgent(params: RunPiAgentParams): Promise<PiRunTrack> {
  const {
    agent,
    message,
    images,
    skillNames,
    assets,
    attachmentToolRows,
    persistContent,
    visitorId,
    sessionId,
    sessionManager,
    maxOutputTokens,
    onEvent,
    signal,
  } = params;

  const track: PiRunTrack = { emittedError: false, lastUsageInput: 0 };
  const unsub = agent.subscribe(
    bindAgentEvents({
      sessionId,
      sessionManager,
      skillNames,
      assets,
      attachmentToolRows,
      persistContent: persistContent ?? message,
      maxOutputTokens,
      onEvent,
      track,
    }),
  );

  const onAbort = () => {
    cancelVisitorChoices(visitorId);
    cancelVisitorEditorDrafts(visitorId);
    cancelVisitorSkillForms(visitorId);
    agent.abort();
  };
  signal?.addEventListener("abort", onAbort);

  try {
    if (images && images.length > 0) {
      await agent.prompt(message, images);
    } else {
      await agent.prompt(message);
    }
    const leftover = agent.state.errorMessage;
    // prompt 在模型鉴权失败时仍可能 resolve，再兜底一次
    if (leftover && !track.emittedError) {
      onEvent({ type: "error", message: leftover });
      track.emittedError = true;
    }
    return track;
  } catch (err) {
    if (signal?.aborted) return track;
    const msg = err instanceof Error ? err.message : String(err);
    onEvent({ type: "error", message: msg });
    throw err;
  } finally {
    signal?.removeEventListener("abort", onAbort);
    cancelVisitorChoices(visitorId);
    cancelVisitorEditorDrafts(visitorId);
    cancelVisitorSkillForms(visitorId);
    unsub();
  }
}

function extractUserContent(userMsg: { content?: unknown }): string {
  const c = userMsg.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c
      .filter((x): x is { type: string; text: string } => x?.type === "text")
      .map((x) => x.text)
      .join("");
  }
  return "";
}

function extractAssistantVisibleText(assistantMsg: {
  content?: unknown;
}): string {
  const content = assistantMsg.content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((x): x is { type: string; text: string } => x?.type === "text")
    .map((x) => x.text)
    .join("");
}

/** SSE + session 落盘；tool→SSE 见 tool-ui-effects */
function bindAgentEvents(opts: {
  sessionId: string;
  sessionManager: AgentSessionManager;
  skillNames?: string[];
  assets?: Array<{ id: string; name: string; mime: string; bytes: number }>;
  attachmentToolRows?: Array<{
    toolCallId: string;
    toolName: string;
    arguments: Record<string, unknown>;
    resultText: string;
    isError?: boolean;
  }>;
  persistContent: string;
  maxOutputTokens: number;
  onEvent: (event: AgentStreamEvent) => void;
  track: PiRunTrack;
}): (event: AgentEvent) => Promise<void> {
  const {
    sessionId,
    sessionManager,
    skillNames,
    assets,
    attachmentToolRows,
    persistContent,
    maxOutputTokens,
    onEvent,
    track,
  } = opts;
  const onToolUi = createToolUiEffectsHandler(onEvent);
  const toolStartDetail = new Map<string, string>();
  const toolStartCard = new Map<string, ToolCallCardParts>();
  /** toolCallId → 启动参数，落盘 tool 交换时用 */
  const toolStartArgs = new Map<string, Record<string, unknown>>();
  /** contentIndex → 已推过的 preparing 卡片，避免 toolcall_delta 刷屏 */
  const preparingByIndex = new Map<number, PreparingTrack>();
  let appendedUser = false;
  let appendedAssistant = false;

  return async (event) => {
    if (event.type === "message_update") {
      const ame = event.assistantMessageEvent;
      if (ame.type === "text_delta") {
        onEvent({ type: "text_delta", text: ame.delta });
        return;
      }
      if (ame.type === "thinking_delta") {
        onEvent({ type: "thinking_delta", text: ame.delta });
        return;
      }
      if (ame.type === "toolcall_start" || ame.type === "toolcall_delta") {
        emitToolCallPreparing(ame, preparingByIndex, onEvent);
        return;
      }
    }

    if (event.type === "message_end") {
      if (event.message.role === "user") {
        if (!appendedUser) {
          appendedUser = true;
          const fromEvent = extractUserContent(event.message);
          const content = persistContent || fromEvent;
          if (content || (assets && assets.length > 0)) {
            await sessionManager.appendUser(
              sessionId,
              content || "(见附件)",
              skillNames,
              assets,
            );
            // 附件「读取结果」紧跟 user 行落盘：下一轮 hydrate 才能把表格内容/图片引用带回来
            if (attachmentToolRows && attachmentToolRows.length > 0) {
              await sessionManager.appendToolExchanges(sessionId, attachmentToolRows);
            }
          }
        }
        return;
      }

      if (event.message.role === "assistant") {
        const msg = event.message as {
          stopReason?: string;
          errorMessage?: string;
          usage?: { input?: number };
        };

        if (typeof msg.usage?.input === "number" && msg.usage.input > 0) {
          track.lastUsageInput = Math.max(track.lastUsageInput, msg.usage.input);
        }

        if (
          (msg.stopReason === "error" || msg.stopReason === "aborted") &&
          msg.errorMessage
        ) {
          track.emittedError = true;
          onEvent({ type: "error", message: msg.errorMessage });
          return;
        }

        // toolUse = 准备调工具，不是最终可见回答
        if (
          !appendedAssistant &&
          (msg.stopReason === "stop" || msg.stopReason === "length")
        ) {
          appendedAssistant = true;
          const visibleText = extractAssistantVisibleText(event.message);
          if (visibleText) {
            await sessionManager.appendAssistant(sessionId, visibleText);
          }
          if (msg.stopReason === "length") {
            track.emittedError = true;
            onEvent({
              type: "error",
              message:
                `单次输出已达上限（${maxOutputTokens} tokens），本轮被截断。` +
                `可到「智能助手 → 模型配置」调大「单次输出上限」，或改成分段改稿。`,
            });
          }
        }
        return;
      }
    }

    if (event.type === "tool_execution_start") {
      const card = toolCallCardFromArgs(event.toolName, event.args);
      const detail =
        detailFromToolCallCard(card) ||
        toolCallDetailFromArgs(event.toolName, event.args);
      if (detail) toolStartDetail.set(event.toolCallId, detail);
      toolStartCard.set(event.toolCallId, card);
      if (shouldPersistToolResult(event.toolName)) {
        toolStartArgs.set(
          event.toolCallId,
          normalizeToolArguments(event.args),
        );
      }
      onEvent({
        type: "tool_call",
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        label: toolCallLabel(event.toolName),
        status: "running",
        ...(detail ? { detail } : {}),
        ...cardFields(card),
      });
      return;
    }

    if (event.type === "tool_execution_end") {
      const startDetail = toolStartDetail.get(event.toolCallId);
      toolStartDetail.delete(event.toolCallId);
      const startCard = toolStartCard.get(event.toolCallId);
      toolStartCard.delete(event.toolCallId);
      const card = event.isError
        ? {
            ...(startCard ?? {}),
            output: toolCallErrorDetail(event.result, startDetail),
            summary: startCard?.summary,
          }
        : toolCallCardFromResult(event.toolName, event.result, startCard);
      const detail = event.isError
        ? toolCallErrorDetail(event.result, startDetail)
        : detailFromToolCallCard(card) ||
          toolCallDetailFromResult(event.toolName, event.result, startDetail);
      const webResults =
        !event.isError && event.toolName === "web_search"
          ? webResultsFromToolResult(event.result)
          : undefined;
      onEvent({
        type: "tool_call",
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        label: toolCallLabel(event.toolName),
        status: event.isError ? "error" : "done",
        ...(detail ? { detail } : {}),
        ...cardFields(card),
        ...(webResults ? { webResults } : {}),
      });
      onToolUi(event);

      if (shouldPersistToolResult(event.toolName)) {
        const args =
          toolStartArgs.get(event.toolCallId) ??
          normalizeToolArguments(undefined);
        toolStartArgs.delete(event.toolCallId);
        try {
          await sessionManager.appendToolExchange(sessionId, {
            toolCallId: event.toolCallId,
            toolName: event.toolName,
            arguments: slimPersistArguments(event.toolName, args),
            resultText: event.isError
              ? extractToolResultText(event.result)
              : slimPersistResultText(event.toolName, event.result),
            isError: event.isError === true,
          });
        } catch {
          /* 落盘失败不影响本轮 SSE */
        }
      }
    }
  };
}

type PreparingTrack = {
  toolCallId: string;
  toolName: string;
  /** 正文长度桶，控制推送频率 */
  detailBucket: number;
  /** 可见尾巴指纹，尾巴一变就推，方便卡片「闪过」 */
  previewTail: string;
};

/** 模型还在流式拼装工具参数时，提前推 preparing 卡片（写工具带可滚动预览） */
function emitToolCallPreparing(
  ame: {
    type: string;
    contentIndex: number;
    partial?: { content?: unknown };
  },
  preparingByIndex: Map<number, PreparingTrack>,
  onEvent: (event: AgentStreamEvent) => void,
): void {
  const content = ame.partial?.content;
  if (!Array.isArray(content)) return;
  const block = content[ame.contentIndex] as
    | { type?: string; id?: string; name?: string; arguments?: unknown }
    | undefined;
  if (!block || block.type !== "toolCall") return;

  const toolName = String(block.name ?? "").trim() || "tool";
  const prev = preparingByIndex.get(ame.contentIndex);
  const rawId = String(block.id ?? "").trim();
  // 准备阶段固定用首次 id，避免 id 从空→真实时前端出现两张卡
  const toolCallId =
    prev?.toolCallId ?? (rawId || `pending:${ame.contentIndex}`);

  const args = block.arguments;
  const card = toolCallCardFromArgs(toolName, args);
  const detail =
    detailFromToolCallCard(card) || toolCallPreparingDetail(toolName, args);
  const body = isWriteTool(toolName) ? writeToolBodyText(toolName, args) : "";
  // 覆写更密推送，卡片增量滚动更跟手；读工具跟入参变化推，避免停在「正在准备参数」
  const bucketSize =
    toolName === "overwrite_document"
      ? 48
      : isWriteTool(toolName)
        ? 100
        : 24;
  const trackText = body || detail || "";
  const detailBucket = Math.floor(trackText.length / bucketSize);
  const previewTail = body ? body.slice(-64) : trackText;

  if (
    ame.type === "toolcall_delta" &&
    prev &&
    prev.toolName === toolName &&
    prev.detailBucket === detailBucket &&
    prev.previewTail === previewTail
  ) {
    return;
  }

  preparingByIndex.set(ame.contentIndex, {
    toolCallId,
    toolName,
    detailBucket,
    previewTail,
  });

  onEvent({
    type: "tool_call",
    toolCallId,
    toolName,
    label: toolName === "tool" ? "调用工具" : toolCallLabel(toolName),
    status: "preparing",
    ...(detail ? { detail } : {}),
    ...cardFields(card),
  });
}

function cardFields(card: ToolCallCardParts): {
  summary?: string;
  input?: string;
  output?: string;
  documentId?: string;
  documentTitle?: string;
} {
  return {
    ...(card.summary ? { summary: card.summary } : {}),
    ...(card.input ? { input: card.input } : {}),
    ...(card.output ? { output: card.output } : {}),
    ...(card.documentId ? { documentId: card.documentId } : {}),
    ...(card.documentTitle ? { documentTitle: card.documentTitle } : {}),
  };
}
