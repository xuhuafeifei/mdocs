export interface DocumentSummary {
  documentId: string;
  domainId: string;
  relativePath: string;
  displayName: string;
  ownerVisitorId: string;
  updatedBy: string;
  updatedAt: string;
  createdAt: string;
  permission: number;
  fileType: string;
  parentId: string | null;
  /** 服务端当前 head（同 remoteCommitId，资源字段保留 head 说法）。 */
  headCommitId?: string;
}

/** Job 文档只读附带：SQLite 产出点 + 近期运行流水（不进 .job 文件）。 */
export type JobDocumentRuntime = {
  points: Array<{
    id: number;
    x: string;
    y: number;
    jobRunningId: number;
    createdAt: string;
  }>;
  runs: Array<{
    id: number;
    status: number;
    trigger: string;
    startTime: string;
    endTime: string | null;
    failedReason: string | null;
  }>;
  pointsTruncated?: boolean;
  runsTruncated?: boolean;
};

export interface DocumentDetail extends DocumentSummary {
  content: string;
  contentHash: string;
  /** 当前请求的访客是否通过邀请获得了编辑权限 */
  invitedEdit?: boolean;
  /** 当前访客是域成员且 role=write（仍需文档 domain_write 才能编） */
  domainMemberWrite?: boolean;
  /** fileType=job 时附带；配置仍在 content，产出在此 */
  jobRuntime?: JobDocumentRuntime;
}

/** 当前打开文档的服务端 meta（不含正文），供 UI 壳共享。见 .mdocs-docs/archive/active-doc-meta-and-draft-model.md */
export type ActiveDocumentMeta = Omit<
  DocumentDetail,
  "content" | "contentHash" | "jobRuntime"
>;

export interface CreateDocumentRequest {
  domainId?: string;
  relativePath: string;
  displayName?: string;
  content: string;
  permission?: number;
  /** 内容格式，默认 'lexical'。传 'markdown' 时后端自动转换为 Lexical JSON */
  contentFormat?: 'markdown' | 'lexical';
}

/** 409 VERSION_CONFLICT 时 error.details 的结构 */
export interface VersionConflictDetails {
  headCommitId: string;
  content: string;
  contentHash: string;
}

/** merge 发布：冲突解决后再次 PUT 时携带 */
export interface PublishMergeContext {
  /** 409 / 打开 merge 时的远端 tip，必须仍等于当前 head */
  remoteCommitId: string;
  /** r_local 快照正文（必填）；格式与顶层 content 相同，由 contentFormat 统一转换 */
  localSnapshotContent: string;
  /**
   * owner 强制以本地正文为工作区（假 merge：DAG 仍双亲，blob = 本地）。
   * 非 owner 传此字段 → 403。
   */
  forceLocal?: boolean;
}

/** 发布时的版本语义（乐观锁 / 合并） */
export interface PublishVersionContext {
  /** 开编分叉点（首次未发布编辑时服务端 head） */
  localBaseCommitId?: string;
  /** 存在时表示合并发布；此时 localBaseCommitId 必填 */
  merge?: PublishMergeContext;
}

export interface UpdateDocumentRequest {
  content: string;
  displayName?: string;
  permission?: number;
  /** 内容格式，默认 'lexical'。传 'markdown' 时后端自动转换为 Lexical JSON */
  contentFormat?: 'markdown' | 'lexical';
  /** 发布版本信息；未传则跳过冲突检测（兼容旧客户端） */
  version?: PublishVersionContext;
}

/** GET /documents/:id/sync-status 响应 */
export type DocumentSyncStatusKind = 'up_to_date' | 'behind' | 'ahead';

export interface DocumentSyncStatus {
  status: DocumentSyncStatusKind;
  headCommitId: string | null;
}

/** GET /documents/:id/merge-context 响应 */
export type DocumentMergeContextMode = "three_way" | "two_way";

export interface DocumentMergeContext {
  mode: DocumentMergeContextMode;
  /** LCA commit；two_way 时为 null */
  mergeBaseCommitId: string | null;
  /** LCA 正文（Lexical JSON）；two_way 时为 null */
  mergeBaseContent: string | null;
}

export interface ConvertContentRequest {
  content: string;
  from: 'lexical' | 'markdown';
  to: 'lexical' | 'markdown';
}
