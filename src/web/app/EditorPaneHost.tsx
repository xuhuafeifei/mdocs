/**
 * 单栏编辑器宿主：按 fileType 挂 Sheet / Html / DocumentEditor。
 * 供 App 主栏与上下分屏下栏复用。
 */
import { Suspense, lazy, type ReactNode } from "react";
import type { DomainSummary } from "../../shared/types/domain";
import type { ActiveDocumentMeta, DocumentDetail } from "../../shared/types/document";
import { isFolderDescPath } from "../../shared/folderDesc";
import { isPublicWritePermission } from "../../shared/permissions.js";
import type { RecentDocTabsProps } from "./RecentDocTabs";

const DocumentEditor = lazy(() =>
  import("./DocumentEditor").then((m) => ({ default: m.DocumentEditor })),
);
const HtmlEditor = lazy(() =>
  import("./HtmlEditor").then((m) => ({ default: m.HtmlEditor })),
);
const SheetEditor = lazy(() =>
  import("./SheetEditor").then((m) => ({ default: m.SheetEditor })),
);
const JobPanel = lazy(() =>
  import("./JobPanel").then((m) => ({ default: m.JobPanel })),
);

export type EditorPaneContent = {
  documentId: string;
  content: string;
  displayName: string;
};

export function EditorPaneHost(props: {
  meta: ActiveDocumentMeta;
  editorContent: EditorPaneContent;
  contentRevision: number;
  visitorId: string | null | undefined;
  domains: DomainSummary[];
  currentDomainId: string;
  onDomainChange: (domainId: string) => void;
  onDomainsChange: (domains: DomainSummary[]) => void;
  onContentChange?: (content: string) => void;
  onDraftExistsChange: (exists: boolean) => void;
  hasLocalDraft: boolean;
  onPublish: (
    content: string,
    displayName: string,
    documentId: string,
    permission?: number,
  ) => Promise<void>;
  syncBehind: boolean;
  onSyncClick: () => void;
  onConflictModalRequest?: () => void;
  onMergeRequest?: () => void;
  onDeleteDocument: (documentId: string, relativePath: string) => void;
  onDeleteFolder: (documentId: string, folderPath: string) => void;
  saveBeforeNavRef?: React.MutableRefObject<(() => Promise<void>) | undefined>;
  exportMarkdownRef?: React.MutableRefObject<(() => string) | undefined>;
  exportLexicalJsonRef?: React.MutableRefObject<(() => string | null) | undefined>;
  applyAgentDiffRef?: React.MutableRefObject<
    import("./lexical-lines/agentDiff").ApplyAgentDiffFn | undefined
  >;
  onShowToast?: (msg: string) => void;
  onShowError?: (msg: string) => void;
  onVersionRestored: (doc: DocumentDetail) => void;
  onToggleComments?: () => void;
  commentPanelOpen?: boolean;
  commentCount?: number;
  readerChrome?: boolean;
  onOpenMobileNav?: () => void;
  onFocusPane?: () => void;
  splitChrome?: ReactNode;
  /** 最近打开标签：插入各编辑器 DocChrome 下方（md 在 OutlineProvider 内渲染以接大纲） */
  recentTabsProps?: RecentDocTabsProps | null;
  className?: string;
  /** AI 按块审阅提案（写入 live Editor） */
  reviewProposal?: import("./lexical-lines/LexicalLinesReview").LexicalLinesProposal | null;
  onReviewClose?: () => void;
  onReviewApply?: (lexicalJson: string) => void;
  /** 评论侧栏：必须挂在 .mdocs-editor-with-comments 内才能横排贴右 */
  commentsSlot?: ReactNode;
}) {
  const { meta, editorContent } = props;
  const canEdit = Boolean(
    props.visitorId &&
      (meta.ownerVisitorId === props.visitorId ||
        isPublicWritePermission(meta.permission) ||
        meta.invitedEdit === true ||
        // 服务端已按成员 role=write 判定；不再要求文档必须是 domain_write
        meta.domainMemberWrite === true),
  );
  const canManageInvites = Boolean(props.visitorId && props.visitorId === meta.ownerVisitorId);
  const toggleComments = props.onToggleComments ?? (() => undefined);

  const fallback = (
    <div className="muted" style={{ padding: 24 }}>
      加载编辑器…
    </div>
  );

  const body =
    meta.fileType === "job" ? (
      <JobPanel
        key={meta.documentId}
        meta={meta}
        canEdit={canEdit}
        domains={props.domains}
        currentDomainId={props.currentDomainId}
        onDomainChange={props.onDomainChange}
        onDomainsChange={props.onDomainsChange}
        onDelete={async () => props.onDeleteDocument(meta.documentId, meta.relativePath)}
        readerChrome={props.readerChrome}
        onOpenMobileNav={props.onOpenMobileNav}
      />
    ) : meta.fileType === "sheet" ? (
      <SheetEditor
        key={meta.documentId}
        meta={meta}
        initialContent={editorContent.content}
        initialDisplayName={editorContent.displayName}
        contentRevision={props.contentRevision}
        canEdit={canEdit}
        domains={props.domains}
        currentDomainId={props.currentDomainId}
        onDomainChange={props.onDomainChange}
        onDomainsChange={props.onDomainsChange}
        onContentChange={props.onContentChange}
        onDraftExistsChange={props.onDraftExistsChange}
        hasLocalDraft={props.hasLocalDraft}
        onPublish={props.onPublish}
        syncBehind={props.syncBehind}
        onSyncClick={props.onSyncClick}
        canManageInvites={canManageInvites}
        onDelete={async () => props.onDeleteDocument(meta.documentId, meta.relativePath)}
        onToggleComments={props.onToggleComments}
        commentPanelOpen={props.commentPanelOpen}
        commentCount={props.commentCount}
        onShowToast={props.onShowToast}
        onVersionRestored={props.onVersionRestored}
        readerChrome={props.readerChrome}
        onOpenMobileNav={props.onOpenMobileNav}
        recentTabsProps={props.recentTabsProps}
      />
    ) : meta.fileType === "html" ? (
      <HtmlEditor
        key={meta.documentId}
        meta={meta}
        initialContent={editorContent.content}
        initialDisplayName={editorContent.displayName}
        contentRevision={props.contentRevision}
        canEdit={canEdit}
        domains={props.domains}
        currentDomainId={props.currentDomainId}
        onDomainChange={props.onDomainChange}
        onDomainsChange={props.onDomainsChange}
        onContentChange={props.onContentChange}
        onDraftExistsChange={props.onDraftExistsChange}
        hasLocalDraft={props.hasLocalDraft}
        onPublish={props.onPublish}
        syncBehind={props.syncBehind}
        onSyncClick={props.onSyncClick}
        canManageInvites={canManageInvites}
        onDelete={async () => props.onDeleteDocument(meta.documentId, meta.relativePath)}
        onToggleComments={props.onToggleComments}
        commentPanelOpen={props.commentPanelOpen}
        commentCount={props.commentCount}
        onShowToast={props.onShowToast}
        onVersionRestored={props.onVersionRestored}
        readerChrome={props.readerChrome}
        onOpenMobileNav={props.onOpenMobileNav}
        recentTabsProps={props.recentTabsProps}
      />
    ) : (
      <DocumentEditor
        key={meta.documentId}
        meta={meta}
        initialContent={editorContent.content}
        initialDisplayName={editorContent.displayName}
        contentRevision={props.contentRevision}
        canEdit={canEdit}
        domains={props.domains}
        currentDomainId={props.currentDomainId}
        onDomainChange={props.onDomainChange}
        onDomainsChange={props.onDomainsChange}
        onPublish={props.onPublish}
        syncBehind={props.syncBehind}
        onSyncClick={props.onSyncClick}
        onDraftExistsChange={props.onDraftExistsChange}
        hasLocalDraft={props.hasLocalDraft}
        onConflictModalRequest={props.onConflictModalRequest}
        onMergeRequest={props.onMergeRequest}
        canManageInvites={canManageInvites}
        onDelete={async () => {
          if (meta.fileType === "folder_desc" || isFolderDescPath(meta.relativePath)) {
            const folderPath = meta.relativePath.replace(/\/___desc___\.md$/, "");
            props.onDeleteFolder(meta.documentId, folderPath);
          } else {
            props.onDeleteDocument(meta.documentId, meta.relativePath);
          }
        }}
        saveBeforeNavRef={props.saveBeforeNavRef}
        exportMarkdownRef={props.exportMarkdownRef}
        exportLexicalJsonRef={props.exportLexicalJsonRef}
        applyAgentDiffRef={props.applyAgentDiffRef}
        onShowToast={props.onShowToast}
        onShowError={props.onShowError}
        onVersionRestored={props.onVersionRestored}
        onToggleComments={toggleComments}
        commentPanelOpen={Boolean(props.commentPanelOpen)}
        commentCount={props.commentCount ?? 0}
        readerChrome={props.readerChrome}
        onOpenMobileNav={props.onOpenMobileNav}
        recentTabsProps={props.recentTabsProps}
        reviewProposal={props.reviewProposal}
        onReviewClose={props.onReviewClose}
        onReviewApply={props.onReviewApply}
        onContentChange={props.onContentChange}
      />
    );

  return (
    <div
      className={"mdocs-editor-pane" + (props.className ? ` ${props.className}` : "")}
      onMouseDown={props.onFocusPane}
    >
      {props.splitChrome}
      <div className="mdocs-editor-with-comments">
        <div className="mdocs-editor-container">
          <Suspense fallback={fallback}>{body}</Suspense>
        </div>
        {props.commentsSlot}
      </div>
    </div>
  );
}
