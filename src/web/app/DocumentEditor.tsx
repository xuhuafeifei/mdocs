/**
 * 文档编辑器组件
 * 基于 @lobehub/editor 的 Lexical 富文本编辑器封装。
 * 职责：
 * 1. 渲染编辑器界面（标题输入、域选择、工具栏）
 * 2. 管理编辑状态（编辑/只读、发布中、草稿状态）
 * 3. 自动保存草稿到 IndexedDB（通过 useAutoSave）
 * 4. 发布文档到服务器
 * 5. 处理内容类型检测（Lexical JSON vs Markdown）
 */
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { Block } from "@lobehub/ui";
import { upsertContentDraft } from "../storage/drafts";

import {
  INSERT_ALERT_COMMAND,
  INSERT_CODEINLINE_COMMAND,
  INSERT_CODEMIRROR_COMMAND,
  INSERT_FILE_COMMAND,
  INSERT_HEADING_COMMAND,
  INSERT_HORIZONTAL_RULE_COMMAND,
  INSERT_LINK_COMMAND,
  INSERT_MATH_COMMAND,
  INSERT_MARKMAP_COMMAND,
  INSERT_META2D_COMMAND,
  INSERT_TABLE_COMMAND,
  ReactAlertPlugin,
  ReactBlockPlugin,
  ReactCodePlugin,
  ReactCodemirrorPlugin,
  ReactFilePlugin,
  ReactHRPlugin,
  ReactImagePlugin,
  ReactLinkPlugin,
  ReactListPlugin,
  ReactMathPlugin,
  ReactMeta2dPlugin,
  ReactMarkmapPlugin,
  ReactTablePlugin,
  ReactToolbarPlugin,
  ReactMarkdownPlugin,
  OutlinePanel,
  OutlineProvider,
  enUS,
  zhCN,
  useOutlineVisibility,
  applyBatchSlotRanges,
  assertCanPublish,
  insertAfterSlot,
  overwriteAll,
  overwriteAllFromState,
  removeSlot,
  updateSlot,
} from "@lobehub/editor";
import type { ApplyAgentDiffFn } from "./lexical-lines/agentDiff";
import { MdocsDiffPlugin } from "./lexical-lines/MdocsDiffPlugin";
import { CollapsePasteBlankLinesPlugin } from "./lexical/CollapsePasteBlankLinesPlugin";
import { SelectAllSkipLeadingH1Plugin } from "./lexical/SelectAllSkipLeadingH1Plugin";
import type { IEditor } from "@lobehub/editor";
import { Editor, withProps } from "@lobehub/editor/react";
import { Copy, Heading1Icon, Heading2Icon, Heading3Icon, History, InfoIcon, MinusIcon, Network, SigmaIcon, Table2Icon, ShieldUser, Users, Star, Workflow } from "lucide-react";
import { copyTextToClipboard } from "./copyText";
import { stripExcessBlankLinesFromMarkdown } from "./copyDocumentMarkdown";

import type { ActiveDocumentMeta, DocumentDetail } from "../../shared/types/document";
import { getDocumentTaskQueue } from "./documentTaskQueue";
import type { DomainSummary } from "../../shared/types/domain";
import {
  DocumentPermission,
  allowedPermissionsForDomain,
  type DocumentPermissionValue,
} from "../../shared/permissions.js";
import { useI18n } from "../i18n";
import { RecentDocTabs, type RecentDocTabsProps } from "./RecentDocTabs";
import {
  loadOutlineVisible,
  saveOutlineVisible,
} from "../storage/editorWorkbenchPrefs";
import { openFileSelector } from "./actions";
import Toolbar from "./Toolbar";
import { DocChrome } from "./DocChrome";
import { ScrollToTopButton } from "./ScrollToTopButton";
import { uploadAssetApi, checkBookmarkApi, addBookmarkApi, removeBookmarkApi, fetchVisitorsDirectoryApi, addDocumentInviteApi, getDocumentInvitesApi, removeDocumentInviteApi } from "../services/endpoints";
import { useAutoSave } from "./hooks/useAutoSave";
import { useDocScrollCache } from "./hooks/useDocScrollCache";
import { usePublishGuard } from "./hooks/usePublishGuard";
import { localizeDomainName } from "./utils";
import type { VisitorDirectoryEntry } from "../../shared/types/visitor";
import { VisitorPickerModal } from "./VisitorPickerModal";
import { VersionHistoryPanel } from "./VersionHistoryPanel";
import { computeDocumentStats, type DocTextStats } from "./docPlainCharCount";
import { hasBlobMediaUrl } from "./mediaActions";

const LexicalLinesReview = lazy(() =>
  import("./lexical-lines/LexicalLinesReview").then((m) => ({
    default: m.LexicalLinesReview,
  })),
);

function safeLexicalJsonString(editor: IEditor): string | null {
  try {
    return JSON.stringify(editor.getDocument("json"));
  } catch {
    return null;
  }
}

function hasRootChildren(json: string): boolean {
  try {
    const parsed = JSON.parse(json) as { root?: { children?: unknown[] } };
    return Array.isArray(parsed.root?.children) && parsed.root.children.length > 0;
  } catch {
    return false;
  }
}

/** Lobe 表格横向滚动容器；发布后 focus/重绘常把 scrollLeft 打回 0 */
const TABLE_SCROLL_SELECTOR = ".editor_table_scrollable_wrapper";

type TableScrollSnap = { index: number; left: number; top: number };

function captureTableScrolls(root: ParentNode | null): TableScrollSnap[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll(TABLE_SCROLL_SELECTOR)).map((node, index) => {
    const el = node as HTMLElement;
    return { index, left: el.scrollLeft, top: el.scrollTop };
  });
}

function restoreTableScrolls(root: ParentNode | null, snaps: TableScrollSnap[]): void {
  if (!root || snaps.length === 0) return;
  const nodes = root.querySelectorAll(TABLE_SCROLL_SELECTOR);
  for (const snap of snaps) {
    const el = nodes[snap.index] as HTMLElement | undefined;
    if (!el) continue;
    el.scrollLeft = snap.left;
    el.scrollTop = snap.top;
  }
}

function countRootChildren(raw: string | null | undefined): number | null {
  if (!raw) return null;
  try {
    const doc = JSON.parse(raw) as { root?: { children?: unknown[] } };
    return Array.isArray(doc?.root?.children) ? doc.root.children.length : null;
  } catch {
    return null;
  }
}

type MdocsLexicalDump = {
  documentId: string;
  liveRootChildren: number | null;
  initialRootChildren: number | null;
  liveTypes: string[];
  liveJson: string | null;
  initialContentPreview: string;
};

declare global {
  interface Window {
    /** 控制台：`console.log(__mdocsDumpLexical())` — live 编辑器 Lexical */
    __mdocsDumpLexical?: () => MdocsLexicalDump | null;
    /** 控制台：`console.log(__mdocsGetEditorContent())` — React editorContent（batch 用的那份） */
    __mdocsGetEditorContent?: () => {
      documentId: string;
      content: string;
      rootChildren: number | null;
      types: string[];
    } | null;
    /** 控制台一键对比 live vs editorContent 块数 */
    __mdocsCompareLexical?: () => void;
  }
}

function rootChildTypes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const doc = JSON.parse(raw) as { root?: { children?: Array<{ type?: string }> } };
    const kids = doc?.root?.children;
    if (!Array.isArray(kids)) return [];
    return kids.map((c, i) => `${i + 1}:${String(c?.type ?? "?")}`);
  } catch {
    return [];
  }
}

/** Lexical 禁止 root.children 为空；空文档至少保留一个空段落 */
const EMPTY_PARAGRAPH_LEXICAL =
  '{"root":{"direction":"ltr","format":"","indent":0,"version":1,"type":"root","children":[{"direction":"ltr","format":"","indent":0,"version":1,"textFormat":0,"textStyle":"","children":[],"type":"paragraph"}]}}';

function formatUploadError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const msg = raw.trim();
  if (/^File too large$/i.test(msg)) return "文件过大（超过服务器单文件上限）";
  if (/^unsupported file type$/i.test(msg)) return "不支持的文件类型";
  if (/^not an image$/i.test(msg)) return "不是有效的图片文件";
  return msg || "上传失败";
}

/** Lexical quote 无子节点时编辑器/导出易丢块；补空 paragraph。 */
function ensureQuoteHasParagraph(node: Record<string, unknown>): void {
  if (node.type === "quote" || node.type === "blockquote") {
    const kids = node.children;
    if (!Array.isArray(kids) || kids.length === 0) {
      node.children = [
        {
          type: "paragraph",
          children: [],
          direction: "ltr",
          format: "",
          indent: 0,
          version: 1,
          textFormat: 0,
          textStyle: "",
        },
      ];
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      if (child && typeof child === "object") {
        ensureQuoteHasParagraph(child as Record<string, unknown>);
      }
    }
  }
}

function ensureNonEmptyEditorContent(content: string, contentType: "json" | "markdown"): string {
  if (!content) {
    return contentType === "json" ? EMPTY_PARAGRAPH_LEXICAL : content;
  }
  if (contentType !== "json") return content;
  try {
    const parsed = JSON.parse(content) as { root?: Record<string, unknown> & { children?: unknown[] } };
    if (parsed?.root && Array.isArray(parsed.root.children) && parsed.root.children.length === 0) {
      return EMPTY_PARAGRAPH_LEXICAL;
    }
    if (parsed?.root) {
      ensureQuoteHasParagraph(parsed.root);
      return JSON.stringify(parsed);
    }
  } catch {
    /* 非 JSON，原样交给编辑器 */
  }
  return content;
}

/**
 * 大纲侧边栏：根据大纲可见性动态控制宽度，带动画过渡效果。
 */
function OutlineSideRail({ editor }: { editor: IEditor }) {
  // 从 OutlineProvider 获取大纲当前是否可见
  const { visible } = useOutlineVisibility();

  return (
    <div
      className="mdocs-outline-siderail"
      style={{
        // 不允许被压缩
        flexShrink: 0,
        // 隐藏时裁剪内容，配合 width 实现动画
        overflow: "hidden",
        // 宽度变化动画
        transition: "width 0.2s ease",
        // 可见时宽 200px，不可见时宽 0
        width: visible ? 200 : 0,
      }}
    >
      {/* 内部固定宽度，确保内容不被挤压 */}
      <div style={{ width: 200 }}>
        <OutlinePanel editor={editor} />
      </div>
    </div>
  );
}

interface DocumentEditorProps {
  meta: ActiveDocumentMeta;
  initialContent: string;
  initialDisplayName: string;
  /** 打开 / pull / publish 后递增，驱动编辑器载入新正文 */
  contentRevision: number;
  canEdit: boolean;
  domains: DomainSummary[];
  currentDomainId: string;
  onDomainChange: (domainId: string) => void;
  /** 域下拉刷新后回写 App 的 domains 状态 */
  onDomainsChange?: (domains: DomainSummary[]) => void;
  onPublish: (content: string, displayName: string, documentId: string, permission?: number) => Promise<void>;
  syncBehind?: boolean;
  onSyncClick?: () => void;
  onDraftExistsChange?: (exists: boolean) => void;
  /** 打开时 App 已知的未发布草稿，避免顶栏先闪「已发布」 */
  hasLocalDraft?: boolean;
  canManageInvites?: boolean;
  onConflictModalRequest?: () => void;
  onMergeRequest?: () => void;
  onDelete: () => Promise<void>;
  /** Called by App.tsx before navigation to flush pending changes */
  saveBeforeNavRef?: React.MutableRefObject<(() => Promise<void>) | undefined>;
  /** 导出官方 Markdown（非 convert 纯文本近似） */
  exportMarkdownRef?: React.MutableRefObject<(() => string) | undefined>;
  /** 智能助手 batch / 按块提案：导出当前 live Lexical JSON（与门牌一致） */
  exportLexicalJsonRef?: React.MutableRefObject<(() => string | null) | undefined>;
  /**
   * 智能助手提案：对 live Lexical 执行 Lobe Diff API
   *（updateSlot / insertAfterSlot / removeSlot / overwriteAll）。
   */
  applyAgentDiffRef?: React.MutableRefObject<ApplyAgentDiffFn | undefined>;
  /** Toast message callback */
  onShowToast?: (message: string) => void;
  /** 版本恢复成功：App 刷新 meta + 正文并清草稿 */
  onVersionRestored?: (doc: DocumentDetail) => void;
  /** Error dialog callback (upload failures etc.) */
  onShowError?: (message: string) => void;
  /** 评论面板切换 */
  onToggleComments: () => void;
  /** 评论面板是否展开 */
  commentPanelOpen: boolean;
  /** 评论数量 */
  commentCount: number;
  /** 窄屏阅读壳：浮条 header，隐藏域切换等编辑向控件 */
  readerChrome?: boolean;
  /** 打开左侧目录抽屉 */
  onOpenMobileNav?: () => void;
  /** 最近打开标签：须在 OutlineProvider 内渲染以接大纲开关 */
  recentTabsProps?: RecentDocTabsProps | null;
  /**
   * AI 按块审阅：提案写入 live Editor（不卸编辑器），浮层 Accept/Reject。
   */
  reviewProposal?: import("./lexical-lines/LexicalLinesReview").LexicalLinesProposal | null;
  onReviewClose?: () => void;
  onReviewApply?: (lexicalJson: string) => void;
  /**
   * 卸载时把 live 正文交回 App。
   * 进出设置会卸掉编辑器，重挂只认这份 state；挂载期间不能改 initialContent。
   */
  onContentChange?: (content: string) => void;
}

/** 标签栏 + 大纲开关（必须在 OutlineProvider 内） */
function DocumentRecentDocTabs(props: RecentDocTabsProps) {
  const { visible, toggle } = useOutlineVisibility();
  return (
    <RecentDocTabs
      {...props}
      outlineVisible={visible}
      onOutlineToggle={() => {
        saveOutlineVisible(!visible);
        toggle();
      }}
    />
  );
}

export function DocumentEditor(props: DocumentEditorProps) {
  // ---- 国际化 ----
  const { t, lang } = useI18n();

  // ---- 文档信息菜单显示状态 ----
  const [showDocInfoMenu, setShowDocInfoMenu] = useState(false);
  const [showReaderMoreMenu, setShowReaderMoreMenu] = useState(false);
  const docInfoMenuRef = useRef<HTMLDivElement>(null);
  const readerMoreMenuRef = useRef<HTMLDivElement>(null);
  const [visitors, setVisitors] = useState<VisitorDirectoryEntry[]>([]);
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [permissionDraft, setPermissionDraft] = useState<DocumentPermissionValue>(props.meta.permission as DocumentPermissionValue);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [showInvitePicker, setShowInvitePicker] = useState(false);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [existingInvites, setExistingInvites] = useState<Map<string, string>>(new Map());
  const [inviteBusy, setInviteBusy] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  /** 文档信息统计（阅读时间 / 行 / 词 / 字符）；null = 计算中 */
  const [docTextStats, setDocTextStats] = useState<DocTextStats | null>(null);
  const plainCharGenRef = useRef(0);

  // ---- 点击菜单外部自动关闭（文档信息由 DocChrome portal 自己关）----
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (readerMoreMenuRef.current && !readerMoreMenuRef.current.contains(event.target as Node)) {
        setShowReaderMoreMenu(false);
      }
    };

    if (showReaderMoreMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showReaderMoreMenu]);

  // ---- 加载访客目录（用于显示创建者昵称）----
  useEffect(() => {
    let mounted = true;
    fetchVisitorsDirectoryApi().then((data) => {
      if (mounted) setVisitors(data);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  /**
   * 根据 visitorId 查找访客昵称
   */
  function getVisitorName(visitorId: string): string {
    const v = visitors.find((x) => x.visitorId === visitorId);
    return v?.visitorName ?? visitorId.slice(0, 8);
  }

  // ---- 文档标题（显示名称）----
  // 用户可以在输入框中修改，失焦时自动保存
  const [displayName, setDisplayName] = useState(props.initialDisplayName);

  // ---- 发布中状态 ----
  // true 时禁用发布按钮，防止重复提交
  const [busy, setBusy] = useState(false);

  // ---- 书签/收藏状态 ----
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);

  // ---- 是否处于编辑模式 ----
  // 从 localStorage 读取用户偏好，默认自动进入编辑模式
  const [isEditing, setIsEditing] = useState(() => localStorage.getItem("mdocs.autoEdit") !== "false");

  // 最终编辑权限 = 用户有编辑权限 && 用户选择了编辑模式
  const editing = props.canEdit && isEditing;

  // ---- 编辑器实例引用 ----
  // @lobehub/editor 的 IEditor 实例，初始化后通过 onInit 回调设置
  // 强制上游在切换文档时卸载旧实例（与下方 editorSurfaceReady、key 配合），避免复用已销毁的 IEditor
  const [editor, setEditor] = useState<IEditor | null>(null);

  /** 推迟一帧再挂载 Editor，减轻 React 19 下上游 flushSync 在渲染周期内触发的警告 */
  const [editorSurfaceReady, setEditorSurfaceReady] = useState(false);

  // 用于在组件卸载时强制销毁编辑器实例，防止上游 ReactEditor 未调用 destroy 导致内存泄漏
  const editorRef = useRef<IEditor | null>(null);
  const scrollHostRef = useRef<HTMLDivElement | null>(null);
  const reviewPaneRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    setEditorSurfaceReady(false);
    setEditor(null);
    editorRef.current = null;
  }, [props.meta.documentId]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setEditorSurfaceReady(true));
    return () => cancelAnimationFrame(id);
  }, [props.meta.documentId]);

  // 正文撑开后再恢复滚动；进程内 LRU，重启即丢
  useDocScrollCache(props.meta.documentId, scrollHostRef, Boolean(editor));

  // ---- 打开文档信息时异步统计（阅读时间 / 行 / 词 / 字符，对齐 Typora）----
  useEffect(() => {
    if (!showDocInfoMenu && !showReaderMoreMenu) return;
    const gen = ++plainCharGenRef.current;
    setDocTextStats(null);
    const run = () => {
      if (gen !== plainCharGenRef.current) return;
      try {
        let sample = props.initialContent || "";
        if (editor) {
          try {
            const md = editor.getDocument("markdown");
            if (typeof md === "string") sample = md;
          } catch {
            /* 降级 initialContent */
          }
        }
        const stats = computeDocumentStats("md", sample);
        if (gen === plainCharGenRef.current) setDocTextStats(stats);
      } catch {
        if (gen === plainCharGenRef.current) {
          setDocTextStats({ chars: 0, words: 0, lines: 0, readingMinutes: 0 });
        }
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(run);
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(run, 0);
    return () => window.clearTimeout(t);
  }, [
    showDocInfoMenu,
    showReaderMoreMenu,
    editor,
    props.initialContent,
    props.meta.documentId,
    props.contentRevision,
  ]);

  /**
   * 检测传入内容是 Lexical JSON 还是原始 Markdown。
   * 草稿现在存储 JSON；从 API 获取的文档包含 Markdown。
   */
  const contentType = useMemo<"json" | "markdown">(() => {
    if (!props.initialContent) return "json";
    try {
      const p = JSON.parse(props.initialContent);
      // 有 root 且 children 为数组即视为 Lexical（含空 children[]）
      return Array.isArray(p?.root?.children) ? "json" : "markdown";
    } catch {
      return "markdown";
    }
  }, [props.initialContent, props.contentRevision]);

  /** 喂给编辑器的正文：空 root 先补成空段落，避免 Lexical 直接白屏 */
  const editorSafeContent = useMemo(
    () => ensureNonEmptyEditorContent(props.initialContent || "", contentType),
    [props.initialContent, contentType, props.contentRevision],
  );

  const liveJsonRef = useRef<string | null>(null);
  const onContentChangeRef = useRef(props.onContentChange);
  onContentChangeRef.current = props.onContentChange;
  // 图片上传完成前编辑器里是临时 blob URL；保存/发布前等它换成服务器地址，
  // 避免把只属于当前浏览器会话的 blob 地址写进草稿或服务端。
  const pendingImageUploadsRef = useRef<Set<Promise<unknown>>>(new Set());
  const trackImageUpload = useCallback(<T,>(upload: Promise<T>): Promise<T> => {
    pendingImageUploadsRef.current.add(upload);
    upload.then(
      () => pendingImageUploadsRef.current.delete(upload),
      () => pendingImageUploadsRef.current.delete(upload),
    );
    return upload;
  }, []);
  const waitForPendingImageUploads = useCallback(async () => {
    while (pendingImageUploadsRef.current.size > 0) {
      await Promise.allSettled(Array.from(pendingImageUploadsRef.current));
    }
    // 等 editor.update 把服务器 URL 写回节点后再序列化
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }, []);

  /**
   * 自动保存仅持久化正文与 displayName；localBaseCommitId 仅在首次生成草稿时写入。
   * 首次保存会落一份文档 meta 快照，后续自动保存仅更新内容相关字段。
   */
  const {
    isDirty: _isDirty,
    draftExists,
    markDraftSaved,
    beginExternalReload,
    endExternalReload,
  } = useAutoSave({
    editor,
    documentId: props.meta.documentId,
    displayName,
    enabled: props.canEdit,
    localBaseCommitIdAtEditStart: props.meta.headCommitId ?? null,
    snapshotMeta: {
      permission: props.meta.permission,
      ownerVisitorId: props.meta.ownerVisitorId,
      domainId: props.meta.domainId,
    },
    seedDraftExists: props.hasLocalDraft,
    beforeSave: waitForPendingImageUploads,
    onLiveJson: (json) => {
      liveJsonRef.current = json;
    },
  });

  useEffect(() => {
    props.onDraftExistsChange?.(draftExists);
  }, [draftExists, props.onDraftExistsChange]);

  /**
   * 设置页会卸载整棵编辑器。重挂只吃 App 的 editorContent，
   * 而 onInit 依赖 initialContent，挂载中 setState 会再 setDocument。
   * 所以只在卸载时把编辑过的 JSON 交回去。
   */
  useEffect(() => {
    const notify = onContentChangeRef.current;
    return () => {
      const json = liveJsonRef.current;
      liveJsonRef.current = null;
      if (!json || !hasRootChildren(json)) return;
      notify?.(json);
    };
  }, [props.meta.documentId]);

  // ---- 发布保护：拦截浏览器关闭事件，防止未保存内容丢失 ----
  usePublishGuard({ isDirty: _isDirty, draftExists });

  /** 审阅预览：把提案 JSON 写入 live Editor，不卸掉编辑器实例 */
  const [reviewPreview, setReviewPreview] = useState<string | null>(null);
  const inReview = Boolean(
    props.reviewProposal &&
      props.reviewProposal.documentId === props.meta.documentId,
  );

  const handleReviewPreviewChange = useCallback((lexicalJson: string | null) => {
    setReviewPreview(lexicalJson);
  }, []);

  /** 仅在文档切换或 App 显式 bump contentRevision（pull / 冲突恢复等）时重载正文；勿依赖 editorSafeContent，避免发布后无意义 setDocument 带动视口跳动 */
  useEffect(() => {
    if (!editor) return;
    if (inReview) return;
    beginExternalReload();
    try {
      editor.setDocument(contentType, editorSafeContent);
    } catch {
      /* 编辑器暂不可写 */
    }
    endExternalReload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally omit editorSafeContent; begin/end 随 revision 同步
  }, [editor, props.meta.documentId, props.contentRevision, contentType, inReview]);

  /** 审阅态：持续把 preview JSON 灌进同一 Editor */
  useEffect(() => {
    if (!editor || !inReview || reviewPreview == null) return;
    beginExternalReload();
    try {
      editor.setDocument("json", ensureNonEmptyEditorContent(reviewPreview, "json"));
    } catch {
      /* 编辑器暂不可写 */
    }
    endExternalReload();
  }, [editor, inReview, reviewPreview, beginExternalReload, endExternalReload]);

  /** 退出审阅且未 apply 时，恢复底座正文 */
  useEffect(() => {
    if (!editor) return;
    if (inReview) return;
    if (reviewPreview != null) return;
    // inReview 刚变 false：上面 contentRevision effect 可能因 inReview 跳过；这里补一次
    beginExternalReload();
    try {
      editor.setDocument(contentType, editorSafeContent);
    } catch {
      /* ignore */
    }
    endExternalReload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, inReview]);

  /**
   * 同步编辑器语言与 mdocs 全局语言设置。
   * 当用户切换语言或编辑器初始化后，更新编辑器内部 UI 语言。
   */
  useEffect(() => {
    // editor 可能还未初始化（onInit 尚未调用）
    editor?.setLocale(lang === "zh" ? zhCN : enUS);
  }, [editor, lang]);

  /**
   * 切换文档时同步标题输入框的显示名称。
   * 确保打开不同文档时，标题栏显示正确的文档名称。
   */
  useEffect(() => {
    setDisplayName(props.initialDisplayName);
  }, [props.initialDisplayName, props.meta.documentId, props.contentRevision]);

  useEffect(() => {
    setPermissionDraft(props.meta.permission as DocumentPermissionValue);
  }, [props.meta.permission, props.meta.documentId]);

  /**
   * 切换文档时检查当前文档的收藏状态。
   */
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const result = await checkBookmarkApi(props.meta.documentId);
        if (mounted) {
          setIsBookmarked(result.bookmarked);
        }
      } catch {
        // 忽略检查书签的错误
      }
    })();
    return () => {
      mounted = false;
    };
  }, [props.meta.documentId]);

  /**
   * 切换收藏状态。
   */
  async function toggleBookmark(): Promise<void> {
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    try {
      if (isBookmarked) {
        await removeBookmarkApi(props.meta.documentId);
        setIsBookmarked(false);
        props.onShowToast?.(t("bookmarkRemoved"));
      } else {
        await addBookmarkApi(props.meta.documentId);
        setIsBookmarked(true);
        props.onShowToast?.(t("bookmarkAdded"));
      }
    } finally {
      setBookmarkBusy(false);
    }
  }

  /**
   * 将 saveDraft 方法暴露给 App.tsx，以便导航前刷新待保存的变更。
   * 不需要依赖项，每次渲染都更新 ref，确保 App.tsx 拿到最新方法。
   * 组件卸载时清理 ref，防止旧闭包长期持有大对象导致内存泄漏。
   */
  useEffect(() => {
    if (props.saveBeforeNavRef) {
      props.saveBeforeNavRef.current = saveDraft;
    }
    return () => {
      if (props.saveBeforeNavRef) {
        props.saveBeforeNavRef.current = undefined;
      }
    };
  });

  useEffect(() => {
    if (!props.exportMarkdownRef) return;
    props.exportMarkdownRef.current = () => {
      const ed = editorRef.current;
      if (!ed) return "";
      try {
        const md = ed.getDocument("markdown");
        return typeof md === "string" ? md : String(md ?? "");
      } catch {
        return "";
      }
    };
    return () => {
      if (props.exportMarkdownRef) {
        props.exportMarkdownRef.current = undefined;
      }
    };
  });

  useEffect(() => {
    if (!props.exportLexicalJsonRef) return;
    props.exportLexicalJsonRef.current = () => {
      const ed = editorRef.current;
      if (!ed) return null;
      return safeLexicalJsonString(ed);
    };
    return () => {
      if (props.exportLexicalJsonRef) {
        props.exportLexicalJsonRef.current = undefined;
      }
    };
  });

  useEffect(() => {
    if (!props.applyAgentDiffRef) return;
    props.applyAgentDiffRef.current = (op) => {
      const ed = editorRef.current;
      const lexical = ed?.getLexicalEditor?.() ?? null;
      if (!lexical) return { ok: false, error: "编辑器未就绪" };
      // agent 写入 Diff 时 Lexical 常把选区滚入视野 → 整栏掉到底；这里钉住 scroll-host
      const scrollHost = scrollHostRef.current;
      const savedScrollTop = scrollHost?.scrollTop ?? null;
      try {
        let result: { ok: true } | { ok: false; error: string };
        if (op.op === "overwrite_all") result = overwriteAll(lexical, op.markdown);
        else if (op.op === "overwrite_all_state") {
          result = overwriteAllFromState(lexical, op.state);
        } else if (op.op === "batch_update_slots") {
          result = applyBatchSlotRanges(lexical, op.ranges);
        } else if (op.op === "update_slot") {
          result = updateSlot(lexical, op.slot, op.markdown);
        } else if (op.op === "insert_after_slot") {
          result = insertAfterSlot(lexical, op.slot, op.markdown);
        } else result = removeSlot(lexical, op.slot);
        if (scrollHost && savedScrollTop != null) {
          scrollHost.scrollTop = savedScrollTop;
          requestAnimationFrame(() => {
            scrollHost.scrollTop = savedScrollTop;
            requestAnimationFrame(() => {
              scrollHost.scrollTop = savedScrollTop;
            });
          });
        }
        return result;
      } catch (err) {
        if (scrollHost && savedScrollTop != null) {
          scrollHost.scrollTop = savedScrollTop;
        }
        return {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    };
    return () => {
      if (props.applyAgentDiffRef) {
        props.applyAgentDiffRef.current = undefined;
      }
    };
  });

  /**
   * 格式化文件大小显示
   */
  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /**
   * 编辑器初始化回调。
   * 使用已预计算的 contentType（来自 useMemo），避免重复 JSON 解析。
   * 通过 editor API 在微任务中重新设置内容，确保编辑器已完全挂载。
   */
  useEffect(() => {
    window.__mdocsDumpLexical = () => {
      const ed = editorRef.current;
      const liveJson = ed ? safeLexicalJsonString(ed) : null;
      return {
        documentId: props.meta.documentId,
        liveRootChildren: countRootChildren(liveJson),
        initialRootChildren: countRootChildren(props.initialContent),
        liveTypes: rootChildTypes(liveJson),
        liveJson,
        initialContentPreview: (props.initialContent || "").slice(0, 120),
      };
    };
    window.__mdocsCompareLexical = () => {
      const live = window.__mdocsDumpLexical?.() ?? null;
      const app = window.__mdocsGetEditorContent?.() ?? null;
      console.log("[mdocs lexical compare]", {
        diskHint: "disk untitled.md = 24 root children (verified)",
        liveRootChildren: live?.liveRootChildren ?? null,
        liveTypes: live?.liveTypes ?? [],
        propsInitialRootChildren: live?.initialRootChildren ?? null,
        editorContentRootChildren: app?.rootChildren ?? null,
        editorContentTypes: app?.types ?? [],
        documentId: live?.documentId ?? app?.documentId ?? null,
      });
    };
    return () => {
      if (window.__mdocsDumpLexical) delete window.__mdocsDumpLexical;
      if (window.__mdocsCompareLexical) delete window.__mdocsCompareLexical;
    };
  }, [props.meta.documentId, props.initialContent, props.contentRevision]);

  const handleInit = useCallback((e: IEditor) => {
    // 保存编辑器实例到 ref，确保卸载时一定能拿到实例进行 destroy
    editorRef.current = e;
    // 保存编辑器实例到状态，供工具栏等子组件使用
    setEditor(e);
    // Bypass buggy content prop — re-set content programmatically via editor API。
    // 双微任务 + 失败后 rAF 重试一次：等 DataSource 注册完成后再 setDocument。
    const initContent = editorSafeContent;
    if (!initContent) return;

    const applyContent = (): void => {
      try {
        e.setDocument(contentType, initContent);
      } catch {
        requestAnimationFrame(() => {
          try {
            e.setDocument(contentType, initContent);
          } catch {
            /* DataSource not ready yet or StrictMode tore down editor */
          }
        });
      }
    };

    queueMicrotask(() => {
      queueMicrotask(applyContent);
    });

  }, [contentType, editorSafeContent]);

  // 注意：编辑器实例的销毁已由上游 ReactEditor 的 useEffect cleanup 负责，
  // 此处不再重复 destroy，避免 React StrictMode 下重复销毁导致实例不可用。

  /**
   * 发布文档：将当前编辑器内容序列化为 JSON 并推送到服务器，成功后清除本地草稿。
   */
  async function publish(): Promise<void> {
    // 如果没有编辑器实例或没有编辑权限，直接返回
    if (!editor || !props.canEdit) return;
    const lexical = editor.getLexicalEditor();
    if (lexical) {
      const gate = assertCanPublish(lexical);
      if (!gate.ok) {
        props.onShowError?.(gate.error || "请先接受或拒绝全部 Diff 提案后再发布");
        return;
      }
    }
    const scrollHost = scrollHostRef.current;
    const savedScrollTop = scrollHost?.scrollTop ?? null;
    const savedScrollLeft = scrollHost?.scrollLeft ?? null;
    const tableScrolls = captureTableScrolls(scrollHost);
    // 标记发布中，禁用发布按钮
    setBusy(true);
    try {
      await waitForPendingImageUploads();
      // 将编辑器内容序列化为 Lexical JSON 字符串
      const content = safeLexicalJsonString(editor);
      if (!content) return;
      if (hasBlobMediaUrl(content)) {
        props.onShowError?.("图片尚未上传成功，请重新上传后再发布");
        return;
      }
      // 调用 App.tsx 传入的 onPublish，执行实际的 API 请求
      await props.onPublish(content, displayName, props.meta.documentId);
    } catch (err) {
      // 发布失败时继续抛出，让上层冲突处理逻辑可生效
      throw err;
    } finally {
      // 无论成功失败，都要关闭发布中状态
      setBusy(false);
      // 发布后若编辑器被重新聚焦，抵消「光标滚入视野」/表格横向回弹
      const restoreScroll = () => {
        if (scrollHost && savedScrollTop != null) {
          scrollHost.scrollTop = savedScrollTop;
          if (savedScrollLeft != null) scrollHost.scrollLeft = savedScrollLeft;
        }
        restoreTableScrolls(scrollHostRef.current ?? scrollHost, tableScrolls);
      };
      restoreScroll();
      requestAnimationFrame(() => {
        restoreScroll();
        requestAnimationFrame(restoreScroll);
      });
    }
  }

  /**
   * 标题失焦时：若显示名称有变更则自动发布。
   * 这样用户修改标题后不需要手动点击发布按钮。
   */
  async function saveDisplayNameIfChanged(): Promise<void> {
    // 如果没有编辑权限，不处理
    if (!props.canEdit) return;
    // 获取原始标题（去除首尾空格）
    const prev = props.initialDisplayName.trim();
    // 获取当前输入框中的标题（去除首尾空格）
    const next = displayName.trim();
    // 如果没有变化，跳过发布
    if (next === prev) return;
    // 标题有变更，执行发布
    try {
      await publish();
    } catch {
      // 错误已在 publish 内统一处理
    }
  }

  const currentDomain = useMemo(
    () => props.domains.find((d) => d.domainId === props.meta.domainId),
    [props.domains, props.meta.domainId],
  );

  const allowedPermissions = useMemo<DocumentPermissionValue[]>(() => {
    const domainPermission = currentDomain?.permission ?? "public";
    return allowedPermissionsForDomain(domainPermission);
  }, [currentDomain?.permission]);

  function permissionLabel(permission: DocumentPermissionValue): string {
    if (permission === DocumentPermission.PRIVATE) return t("permissionPrivate");
    if (permission === DocumentPermission.DOMAIN_READ) return t("permissionInvite");
    if (permission === DocumentPermission.DOMAIN_WRITE) return t("permissionDomainWrite");
    if (permission === DocumentPermission.PUBLIC_READ) return t("permissionPublicRead");
    return t("permissionPublicEdit");
  }

  async function savePermission(): Promise<void> {
    if (permissionBusy || permissionDraft === props.meta.permission) {
      setShowPermissionDialog(false);
      return;
    }
    setPermissionBusy(true);
    try {
      await waitForPendingImageUploads();
      const content =
        editor
          ? safeLexicalJsonString(editor)
          : null;
      if (content && hasBlobMediaUrl(content)) {
        props.onShowError?.("图片尚未上传成功，请重新上传后再保存");
        return;
      }
      const payload = content ?? props.initialContent;
      await props.onPublish(payload, displayName, props.meta.documentId, permissionDraft);
      setShowPermissionDialog(false);
      props.onShowToast?.(t("docInfoPermissionUpdated"));
    } finally {
      setPermissionBusy(false);
    }
  }

  /**
   * 保存邀请成员：对比新旧邀请列表，处理新增、删除、权限变更
   */
  async function saveInvite(result: Array<{ visitorId: string; permission: string }>): Promise<void> {
    if (inviteBusy) return;
    setInviteBusy(true);
    try {
      const newIds = new Set(result.map((r) => r.visitorId));
      const newPermMap = new Map(result.map((r) => [r.visitorId, r.permission]));

      for (const [visitorId] of existingInvites) {
        if (!newIds.has(visitorId)) {
          await removeDocumentInviteApi(props.meta.documentId, visitorId);
        }
      }

      for (const { visitorId, permission } of result) {
        const oldPerm = existingInvites.get(visitorId);
        if (!oldPerm || oldPerm !== permission) {
          await addDocumentInviteApi(props.meta.documentId, visitorId, permission);
        }
      }

      setShowInvitePicker(false);
      props.onShowToast?.(t("docInfoInviteSuccess", { count: result.length }));
    } finally {
      setInviteBusy(false);
    }
  }

  /**
   * 保存草稿到 IndexedDB。
   * 若内容无变更则跳过，避免切文章时 guardNavigate 无条件触发保存。
   * 先同步标记已保存状态，再执行异步写入，确保导航守卫立即看到干净状态。
   */
  async function saveDraft(): Promise<void> {
    // 没有编辑器实例或没有编辑权限时不保存
    if (!editor || !props.canEdit) return;
    await waitForPendingImageUploads();
    // 进设置会卸载编辑器。这里只记进 ref，卸载时再写回 editorContent。
    // 挂载中 setState 会改 initialContent，onInit 会再 setDocument。
    const jsonContent = safeLexicalJsonString(editor);
    if (jsonContent && hasRootChildren(jsonContent)) {
      liveJsonRef.current = jsonContent;
    }
    // 内容没有变更则跳过，防止切文章时 guardNavigate 无条件触发保存
    if (!_isDirty) {
      console.log("[DocumentEditor.saveDraft] skipped: not dirty, documentId:", props.meta.documentId);
      return;
    }
    if (!jsonContent) return;
    if (hasBlobMediaUrl(jsonContent)) {
      console.warn("[DocumentEditor.saveDraft] skipped: temporary blob media URL present");
      return;
    }
    console.log("[DocumentEditor.saveDraft] saving draft, documentId:", props.meta.documentId, "content preview:", jsonContent.slice(0, 80));
    // Mark as saved synchronously BEFORE async IndexedDB write,
    // so the navigation guard sees clean state immediately.
    markDraftSaved();
    // 异步写入 IndexedDB
    await getDocumentTaskQueue(props.meta.documentId).execute(() =>
      upsertContentDraft({
        documentId: props.meta.documentId,
        content: jsonContent,
        displayName,
        localBaseCommitIdAtEditStart: props.meta.headCommitId ?? null,
        snapshotMeta: {
          permission: props.meta.permission,
          ownerVisitorId: props.meta.ownerVisitorId,
          domainId: props.meta.domainId,
        },
      }),
    );
  }

  /**
   * Slash 命令菜单项：输入 / 时展示的快捷插入命令（标题、分割线、表格、公式、文件、链接、代码等）。
   */
  const slashItems = useMemo(
    () => [
      {
        icon: Heading1Icon,
        key: "h1",
        label: "Heading 1",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_HEADING_COMMAND, { tag: "h1" });
        },
      },
      {
        icon: Heading2Icon,
        key: "h2",
        label: "Heading 2",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_HEADING_COMMAND, { tag: "h2" });
        },
      },
      {
        icon: Heading3Icon,
        key: "h3",
        label: "Heading 3",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_HEADING_COMMAND, { tag: "h3" });
        },
      },
      // 分隔线
      { type: "divider" },
      {
        icon: InfoIcon,
        key: "alert",
        label: "Alert",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_ALERT_COMMAND, { alertType: "note" });
        },
      },
      {
        icon: MinusIcon,
        key: "hr",
        label: "Hr",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, {});
        },
      },
      {
        icon: Table2Icon,
        key: "table",
        label: "Table",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_TABLE_COMMAND, { columns: "3", rows: "3" });
        },
      },
      {
        icon: SigmaIcon,
        key: "tex",
        label: "TeX",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_MATH_COMMAND, { code: "x^2 + y^2 = z^2" });
          queueMicrotask(() => editor.focus());
        },
      },
      // 分隔线
      { type: "divider" },
      {
        key: "file",
        label: "File",
        onSelect: (editor: IEditor) => {
          openFileSelector((files) => {
            // 遍历选中的文件，逐个插入到编辑器中
            for (const file of files) {
              editor.dispatchCommand(INSERT_FILE_COMMAND, { file });
            }
          }, ".pdf,.zip,.txt,.md,.csv,.html,.htm,audio/*,*/*");
        },
      },
      {
        key: "insert-link",
        label: "Insert Link",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_LINK_COMMAND, { url: "https://example.com" });
          queueMicrotask(() => editor.focus());
        },
      },
      {
        key: "insert-codeInline",
        label: "Inline Code",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_CODEINLINE_COMMAND, undefined);
          queueMicrotask(() => editor.focus());
        },
      },
      {
        key: "insert-codeBlock",
        label: "Code Block",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_CODEMIRROR_COMMAND, undefined);
          queueMicrotask(() => editor.focus());
        },
      },
      {
        icon: Workflow,
        key: "meta2d",
        label: "Meta2d",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_META2D_COMMAND, undefined);
          queueMicrotask(() => editor.focus());
        },
      },
      {
        icon: Network,
        key: "markmap",
        label: "Markmap",
        onSelect: (editor: IEditor) => {
          editor.dispatchCommand(INSERT_MARKMAP_COMMAND, undefined);
          queueMicrotask(() => editor.focus());
        },
      },
    ].map((item) => {
      // 分隔线项不做处理，直接返回
      if ("type" in item && item.type === "divider") return item;
      // 普通项添加右侧快捷键提示
      return {
        ...item,
        extra: (
          <span style={{ color: "var(--mdocs-text-muted)", fontFamily: "monospace", fontSize: 12 }}>
            {item.key}
          </span>
        ),
      };
    }),
    [],
  );

  /**
   * 编辑器插件列表：Markdown、列表、链接、图片、代码块、表格、数学公式、图表、文件、工具栏、图片转存等。
   */
  const plugins = useMemo(
    () => [
      // 块手柄（拖拽 ::）；放在最前面，避免被其他插件的 onClick 截走
      ReactBlockPlugin,
      ReactAlertPlugin,
      ReactMarkdownPlugin,
      CollapsePasteBlankLinesPlugin,
      SelectAllSkipLeadingH1Plugin,
      MdocsDiffPlugin,
      ReactListPlugin,
      ReactLinkPlugin,
      ReactCodemirrorPlugin,
      ReactHRPlugin,
      ReactTablePlugin,
  ReactMathPlugin,
  ReactMeta2dPlugin,
  ReactMarkmapPlugin,
  ReactCodePlugin,
      // 工具栏插件：传入浮动工具栏组件
      withProps(ReactToolbarPlugin, {
        children: editor ? (
          <Toolbar
            editor={editor}
            floating
            outlineCollapseTitle={t("outlineHide")}
            outlineExpandTitle={t("outlineShow")}
            outlineToggle
          />
        ) : null,
      }),
      // 文件上传插件：将文件上传到服务器资源存储
      withProps(ReactFilePlugin, {
        handleUpload: async (file: File) => {
          try {
            const url = await uploadAssetApi(file, props.meta.documentId);
            return { url };
          } catch (e) {
            props.onShowError?.(formatUploadError(e));
            throw e;
          }
        },
      }),
      // 图片插件：支持 blob URL 转存到服务器
      withProps(ReactImagePlugin, {
        defaultBlockImage: true,
        // 文件选择后直接上传服务器，避免先落本地 blob URL 再二次转存；
        // 下载/在浏览器中打开都依赖稳定的站内资源地址。
        handleUpload: (file: File) => {
          const upload = (async () => {
            try {
              const url = await uploadAssetApi(file, props.meta.documentId);
              return { url };
            } catch (e) {
              props.onShowError?.(formatUploadError(e));
              throw e;
            }
          })();
          return trackImageUpload(upload);
        },
        // 判断图片是否需要转存：blob URL 是本地临时地址，需要上传到服务器
        needRehost: (url: string) => url.startsWith("blob:"),
        // 转存逻辑：下载 blob → 转为 File → 上传 → 返回服务器 URL
        handleRehost: (url: string) => {
          const upload = (async () => {
            try {
              const res = await fetch(url);
              const blob = await res.blob();
              const file = new File([blob], "image.png", { type: blob.type });
              const serverUrl = await uploadAssetApi(file, props.meta.documentId);
              return { url: serverUrl };
            } catch (e) {
              props.onShowError?.(formatUploadError(e));
              throw e;
            }
          })();
          return trackImageUpload(upload);
        },
      }),
    ],
    [editor, t, props.meta.documentId, props.onShowError, trackImageUpload],
  );

  const readerChrome = Boolean(props.readerChrome);
  /** 窄屏：浮条一段时间后 / 上拖 → 吸附顶栏 */
  const [readerHeaderDocked, setReaderHeaderDocked] = useState(false);
  const readerDragRef = useRef<{ startY: number; dragging: boolean } | null>(null);
  const [readerDragOffset, setReaderDragOffset] = useState(0);

  useEffect(() => {
    if (!readerChrome) {
      setReaderHeaderDocked(false);
      setReaderDragOffset(0);
      return;
    }
    if (readerHeaderDocked) return;
    const timer = window.setTimeout(() => setReaderHeaderDocked(true), 2800);
    return () => window.clearTimeout(timer);
  }, [readerChrome, readerHeaderDocked, props.meta.documentId]);

  useEffect(() => {
    setShowReaderMoreMenu(false);
    setShowDocInfoMenu(false);
  }, [props.meta.documentId]);

  function onReaderHeaderPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!readerChrome || readerHeaderDocked) return;
    if ((e.target as HTMLElement).closest("button, a, input, textarea, select")) return;
    readerDragRef.current = { startY: e.clientY, dragging: true };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onReaderHeaderPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const drag = readerDragRef.current;
    if (!drag?.dragging) return;
    const dy = e.clientY - drag.startY;
    // 只允许上拖（负向），有阻力上限
    setReaderDragOffset(Math.max(-72, Math.min(0, dy)));
  }

  function onReaderHeaderPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const drag = readerDragRef.current;
    if (!drag?.dragging) return;
    readerDragRef.current = null;
    const dy = e.clientY - drag.startY;
    setReaderDragOffset(0);
    if (dy < -36) setReaderHeaderDocked(true);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  function closeToolbarMenus() {
    setShowDocInfoMenu(false);
    setShowReaderMoreMenu(false);
  }

  function renderDocInfoMenuPanel(onClose: () => void, options?: { includeBookmark?: boolean }) {
    const includeBookmark = options?.includeBookmark ?? true;
    const menuItemStyle = {
      width: "100%",
      textAlign: "left" as const,
      padding: "8px 16px",
      background: "none",
      border: "none",
      cursor: "pointer",
      fontSize: "13px",
      display: "flex",
      alignItems: "center",
      gap: "8px",
    };

    return (
      <>
        <div style={{ padding: "4px 16px", fontSize: "13px" }} aria-live="polite">
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoCreator")}</span>
            <span>{getVisitorName(props.meta.ownerVisitorId)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoCreatedAt")}</span>
            <span>{new Date(props.meta.createdAt).toLocaleString(lang === "zh" ? "zh-CN" : "en-US")}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoSize")}</span>
            <span>{formatFileSize(new Blob([props.initialContent]).size)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoUpdatedAt")}</span>
            <span>{new Date(props.meta.updatedAt).toLocaleString(lang === "zh" ? "zh-CN" : "en-US")}</span>
          </div>
          <div style={{ height: "1px", background: "var(--mdocs-border, #e5e5e5)", margin: "8px 0" }} />
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoStatReading")}</span>
            <span>
              {docTextStats === null
                ? "…"
                : t("docInfoStatReadingValue", { n: String(docTextStats.readingMinutes) })}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoStatLines")}</span>
            <span>
              {docTextStats === null
                ? "…"
                : docTextStats.lines.toLocaleString(lang === "zh" ? "zh-CN" : "en-US")}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoStatWords")}</span>
            <span>
              {docTextStats === null
                ? "…"
                : docTextStats.words.toLocaleString(lang === "zh" ? "zh-CN" : "en-US")}
            </span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ color: "var(--mdocs-text-muted, #888)" }}>{t("docInfoStatChars")}</span>
            <span>
              {docTextStats === null
                ? "…"
                : docTextStats.chars.toLocaleString(lang === "zh" ? "zh-CN" : "en-US")}
            </span>
          </div>
        </div>
        <div style={{ height: "1px", background: "var(--mdocs-border, #e5e5e5)", margin: "8px 0" }} />
        {includeBookmark ? (
          <button
            type="button"
            style={menuItemStyle}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--mdocs-hover-bg, #f5f5f5)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
            onClick={() => {
              void toggleBookmark();
              onClose();
            }}
          >
            <span>{isBookmarked ? "⭐" : "☆"}</span>
            <span>{isBookmarked ? t("bookmarkRemove") : t("bookmarkAdd")}</span>
          </button>
        ) : null}
        <button
          type="button"
          style={menuItemStyle}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--mdocs-hover-bg, #f5f5f5)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
          onClick={() => {
            // 须在点击同步路径里拿正文并复制，避免丢掉用户手势
            let text = "";
            try {
              const md = editor?.getDocument("markdown");
              text = typeof md === "string" ? md : "";
            } catch {
              text = "";
            }
            if (!text.trim()) text = props.initialContent || "";
            void copyTextToClipboard(text).then((ok) => {
              props.onShowToast?.(ok ? t("docCopySuccess") : t("docCopyFailed"));
            });
            onClose();
          }}
        >
          <Copy size={14} />
          <span>{t("docCopyContentMd")}</span>
        </button>
        <button
          type="button"
          style={menuItemStyle}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--mdocs-hover-bg, #f5f5f5)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
          onClick={() => {
            let text = "";
            try {
              const md = editor?.getDocument("markdown");
              text = typeof md === "string" ? md : "";
            } catch {
              text = "";
            }
            if (!text.trim()) text = props.initialContent || "";
            text = stripExcessBlankLinesFromMarkdown(text);
            void copyTextToClipboard(text).then((ok) => {
              props.onShowToast?.(ok ? t("docCopySuccess") : t("docCopyFailed"));
            });
            onClose();
          }}
        >
          <Copy size={14} />
          <span>{t("docCopyContentMdTight")}</span>
        </button>
        {props.canManageInvites ? (
          <button
            type="button"
            style={menuItemStyle}
            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--mdocs-hover-bg, #f5f5f5)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
            onClick={() => {
              onClose();
              void (async () => {
                setInviteLoading(true);
                try {
                  const invites = await getDocumentInvitesApi(props.meta.documentId);
                  const inviteMap = new Map(invites.map((i) => [i.visitorId, i.permission]));
                  setExistingInvites(inviteMap);
                  setShowInvitePicker(true);
                } finally {
                  setInviteLoading(false);
                }
              })();
            }}
          >
            <Users size={14} />
            <span>{t("docInfoInviteMember")}</span>
          </button>
        ) : null}
        <button
          type="button"
          style={menuItemStyle}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--mdocs-hover-bg, #f5f5f5)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
          onClick={() => {
            onClose();
            setPermissionDraft(props.meta.permission as DocumentPermissionValue);
            setShowPermissionDialog(true);
          }}
        >
          <ShieldUser size={14} />
          <span>{t("docInfoChangePermission")}</span>
        </button>
        <button
          type="button"
          style={menuItemStyle}
          onMouseEnter={(e) => { e.currentTarget.style.background = "var(--mdocs-hover-bg, #f5f5f5)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
          onClick={() => {
            onClose();
            setShowVersionHistory(true);
          }}
        >
          <History size={14} />
          <span>{t("versionHistoryTitle")}</span>
        </button>
      </>
    );
  }

  return (
    <div
      className={
        "mdocs-editor" +
        (readerChrome ? " mdocs-editor--reader" : "") +
        (readerChrome && readerHeaderDocked ? " mdocs-editor--reader-docked" : "")
      }
    >
      {/* ========== 文档顶栏（DocChrome） ========== */}
      <DocChrome
        fileType={props.meta.fileType || "md"}
        displayName={displayName}
        onDisplayNameChange={setDisplayName}
        onDisplayNameBlur={() => void saveDisplayNameIfChanged()}
        domains={props.domains}
        currentDomainId={props.currentDomainId}
        onDomainChange={props.onDomainChange}
        onDomainsChange={props.onDomainsChange}
        canEdit={props.canEdit}
        editing={editing}
        onEnterEdit={() => setIsEditing(true)}
        syncBehind={props.syncBehind}
        onSyncClick={props.onSyncClick}
        busy={busy}
        draftExists={draftExists}
        onPublish={() => {
          void publish().catch(() => {});
        }}
        onDelete={() => {
          void props.onDelete();
        }}
        isBookmarked={isBookmarked}
        bookmarkBusy={bookmarkBusy}
        onToggleBookmark={() => void toggleBookmark()}
        onToggleComments={props.onToggleComments}
        commentPanelOpen={props.commentPanelOpen}
        commentCount={props.commentCount}
        docInfoMenu={renderDocInfoMenuPanel(closeToolbarMenus)}
        docInfoOpen={showDocInfoMenu}
        onToggleDocInfo={() => setShowDocInfoMenu(!showDocInfoMenu)}
        docInfoMenuRef={docInfoMenuRef}
        readerChrome={readerChrome}
        onOpenMobileNav={props.onOpenMobileNav}
        readerHeaderDocked={readerHeaderDocked}
        readerDragOffset={readerDragOffset}
        onReaderHeaderPointerDown={onReaderHeaderPointerDown}
        onReaderHeaderPointerMove={onReaderHeaderPointerMove}
        onReaderHeaderPointerUp={onReaderHeaderPointerUp}
        readerMoreOpen={showReaderMoreMenu}
        onToggleReaderMore={() => setShowReaderMoreMenu((open) => !open)}
        readerMoreMenuRef={readerMoreMenuRef}
        readerMoreMenu={
          <>
            <button
              type="button"
              className="mdocs-reader-more-item"
              disabled={bookmarkBusy}
              onClick={() => {
                void toggleBookmark();
                closeToolbarMenus();
              }}
            >
              <Star
                size={16}
                strokeWidth={1.5}
                style={{
                  color: isBookmarked ? "#faad14" : "var(--mdocs-text-secondary, #6b7280)",
                  fill: isBookmarked ? "#faad14" : "none",
                }}
              />
              <span>{isBookmarked ? t("bookmarkRemove") : t("bookmarkAdd")}</span>
            </button>
            {props.canEdit ? (
              <button
                type="button"
                className="mdocs-reader-more-item mdocs-reader-more-item--danger"
                disabled={busy}
                onClick={() => {
                  closeToolbarMenus();
                  void props.onDelete();
                }}
              >
                <span>{t("delete")}</span>
              </button>
            ) : null}
            <div className="mdocs-reader-more-divider" />
            {renderDocInfoMenuPanel(closeToolbarMenus, { includeBookmark: false })}
          </>
        }
      />
      <div className="mdocs-editor-body-host">
      {showPermissionDialog && (
        <div
          className="mdocs-dialog-backdrop"
          style={{ position: "fixed", zIndex: 9999 }}
          onClick={(e) => { if (e.target === e.currentTarget) setShowPermissionDialog(false); }}
        >
          <div className="mdocs-dialog card" style={{ maxWidth: 480 }}>
            <h1 style={{ fontSize: "1.1rem", marginBottom: 12 }}>{t("docInfoChangePermission")}</h1>
            <div className="muted" style={{ marginBottom: 12 }}>
              {t("domainPermission")}：{currentDomain ? localizeDomainName(currentDomain.domainName, lang, t) : props.meta.domainId}
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {allowedPermissions.map((permission) => (
                <label key={permission} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="doc-permission"
                    value={permission}
                    checked={permissionDraft === permission}
                    onChange={() => setPermissionDraft(permission)}
                  />
                  <span>{permissionLabel(permission)}</span>
                </label>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
              <button type="button" onClick={() => setShowPermissionDialog(false)}>{t("cancel")}</button>
              <button type="button" className="primary" disabled={permissionBusy} onClick={() => void savePermission()}>
                {permissionBusy ? t("publishing") : t("saveAndPublish")}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* 邀请成员访客选择器弹窗 — 路由层仅限 owner */}
      {props.canManageInvites && (
      <VisitorPickerModal
        open={showInvitePicker}
        title={t("docInfoInviteMember")}
        initialSelectedIds={[...existingInvites.keys()]}
        initialPermissions={existingInvites}
        templates={[]}
        showPermissionSelect={true}
        permissionOptions={[
          { value: "read", label: t("invitePermissionRead") },
          { value: "edit", label: t("invitePermissionEdit") },
        ]}
        onClose={() => setShowInvitePicker(false)}
        onConfirm={(result) => {
          void saveInvite(result as Array<{ visitorId: string; permission: string }>);
        }}
      />
      )}
      {showVersionHistory ? (
        <VersionHistoryPanel
          documentId={props.meta.documentId}
          fileType={props.meta.fileType || "md"}
          canRestore={props.canEdit}
          onClose={() => setShowVersionHistory(false)}
          onRestored={(doc) => {
            setShowVersionHistory(false);
            props.onVersionRestored?.(doc);
            props.onShowToast?.(t("versionHistoryRestored"));
          }}
        />
      ) : null}
      <OutlineProvider defaultVisible={loadOutlineVisible()}>
        {props.recentTabsProps ? <DocumentRecentDocTabs {...props.recentTabsProps} /> : null}
        <Block flex={1} style={{ minHeight: 0 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              height: "100%",
              minHeight: 0,
            }}
          >
            {/* Lobe 格式栏：PC 由标签栏扳手开关；手机端编辑态常显并可横向滑（无标签栏开关） */}
            {editing &&
            editor &&
            (readerChrome || Boolean(props.recentTabsProps?.lobeToolbarVisible)) ? (
              <Toolbar editor={editor} scrollable={readerChrome} />
            ) : null}
            <div className="mdocs-editor-content-area" style={{ flex: 1, display: "flex", minHeight: 0 }}>
              <Block
                variant="outlined"
                horizontal
                style={{ background: "var(--mdocs-surface)", flex: 1, minHeight: 0, minWidth: 0, borderRadius: 0, outline: "none" }}
              >
                <div
                  className={
                    "mdocs-editor-review-pane" +
                    (inReview ? " is-reviewing" : "")
                  }
                  ref={reviewPaneRef}
                >
                  <div className="mdocs-editor-scroll-host" ref={scrollHostRef}>
                    {editorSurfaceReady ? (
                      <Editor
                        key={props.meta.documentId}
                        content={editorSafeContent}
                        type={contentType}
                        confirmPasteMarkdown
                        // 审阅期锁定编辑；否则按原编辑/只读
                        editable={editing && !inReview}
                        onInit={handleInit}
                        plugins={plugins}
                        lineEmptyPlaceholder={t("displayNamePlaceholder")}
                        placeholder={t("displayNamePlaceholder")}
                        slashOption={{ items: slashItems }}
                        className={
                          "mdocs-document-editor-root" +
                          (inReview ? " is-reviewing" : "")
                        }
                      />
                    ) : null}
                  </div>
                  {inReview && props.reviewProposal ? (
                    <Suspense fallback={null}>
                      <LexicalLinesReview
                        proposal={props.reviewProposal}
                        scrollHostRef={scrollHostRef}
                        paneRef={reviewPaneRef}
                        onClose={() => {
                          setReviewPreview(null);
                          props.onReviewClose?.();
                        }}
                        onApply={(json) => {
                          setReviewPreview(null);
                          props.onReviewApply?.(json);
                        }}
                        onPreviewChange={handleReviewPreviewChange}
                      />
                    </Suspense>
                  ) : null}
                </div>
                {inReview ? null : <ScrollToTopButton scrollRef={scrollHostRef} />}
                {/* 大纲侧边栏：与 Editor 共享同一卡片，滚动时保持固定 */}
                {editor && !inReview ? <OutlineSideRail editor={editor} /> : null}
              </Block>
            </div>
        </div>
      </Block>
      </OutlineProvider>
      </div>
    </div>
  );
}
