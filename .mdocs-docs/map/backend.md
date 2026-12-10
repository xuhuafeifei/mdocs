# map — backend

人读长文：[`../archive/architecture-overview.md`](../archive/architecture-overview.md)、[`database-schema.md`](../archive/database-schema.md)、[`api-reference.md`](../archive/api-reference.md)、[`search-implementation.md`](../archive/search-implementation.md)

### 启动与组装

- **关键词**：`buildApp` `main` `Express`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/main.ts` | 启动入口 |
  | `src/server/app.ts` | `buildApp` |
  | `src/server/config/` | 运行时配置 |

### DB / Schema / Repository

- **关键词**：`sqlite` `schema` `repository` `better-sqlite3`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/db/connection.ts` | `getDb` |
  | `src/server/db/schema.ts` | 表定义 |
  | `src/server/db/repositories/` | 各 repo |

### Agent 配置 / 附件

- **关键词**：`agent_model_configs` `agent_attachments` `createAgentModel`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/agent/entity/agent-model-config.entity.ts` | `AgentModelConfigs` |
  | `src/server/modules/agent/repo/agent-model-config.repo.ts` | `insertAgentModelConfig` `findAgentModelConfigById` |
  | `src/server/modules/agent/config.ts` | `getVisitorAgentConfig` `upsertVisitorAgentConfig` `createAgentModel` `rowToConfig` |
  | `src/server/nest/interceptors/agent-attachment-upload.interceptor.ts` | `AgentAttachmentUploadInterceptor` |
  | `src/server/modules/agent/entity/agent-attachment.entity.ts` | `AgentAttachments` |
  | `src/server/modules/agent/repo/agent-attachment.repo.ts` | `insertAgentAttachment` `persistAgentAttachments` |
  | `src/server/modules/agent/core/attachments/store.ts` | `rowToMeta` |
- **需求**：[`../requirements/agent-module-reshape/`](../requirements/agent-module-reshape/)（目录重整：`core/` + `integrations/`；配置出口 `config.ts`）

### Job 运行流水

- **关键词**：`job_running_detail` `job_running_data` `JobRunningDetail` `JobRunningData`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/jobs/entity/job-running.entity.ts` | `JobRunningDetail` `JobRunningData` |
  | `src/server/modules/jobs/repo/job-running.repo.ts` | `insertJobRunningDetail` `insertJobRunningData` |
  | `src/server/modules/jobs/mapper/job-running.mapper.ts` | `toJobRuntimePoint` `toJobRuntimeRun` |
  | `src/server/modules/jobs/executor.ts` | `appendJobPoints`（`runInTransaction`） |

### 文档附件（编辑器 assets）

- **关键词**：`attachments` `Attachments` `files/assets`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/assets/entity/attachment.entity.ts` | `Attachments` |
  | `src/server/modules/assets/repo/attachment.repo.ts` | `insertAttachment` `reassignAttachmentsOwner` |
  | `src/server/modules/migrations/visitor-migration.service.ts` | 改主人 / 计数走 repo |

### 文档评论

- **关键词**：`document_comments` `DocumentComments` `comment`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/documents/entity/document-comment.entity.ts` | `DocumentComments` |
  | `src/server/modules/documents/repo/document-comment.repo.ts` | `insertDocumentComment` `findDocumentCommentById` `listCommentsByDocumentId` |
  | `src/server/modules/documents/mapper/document-comment.mapper.ts` | `toDocumentComments` `toDocumentCommentResponse` |
  | `src/server/modules/documents/application/document-comments.application.ts` | `listDocumentComments` `createDocumentComment` `deleteDocumentComment` |
  | `src/server/modules/documents/controller/document-comments.controller.ts` | Nest `GET/POST/DELETE /api/documents/:documentId/comments` |

### 文档 / 树 / 存储

- **关键词**：`document` `tree` `file-store` `relativePath` `parent_id` `move` `folder subtree`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/documents/application/document.application.ts` | 文档用例编排（含 html raw / FTS·图谱政策门控）；`removeDocument` recovery / `restoreDocumentFromAudit` / `listDeletedDocuments`；`moveDocument`（含 `dir` 子树，图谱隐藏文件删除）；`listDocumentCommits` / `restoreDocumentVersion` |
  | `src/server/modules/tree/controller/tree.controller.ts` | Nest `GET /api/tree` + `CanEnterDomainGuard` |
  | `src/server/modules/tree/tree.application.ts` | 编排层唯一文件：`getDocumentTree` / `buildDocumentTree` / `buildFolderSubtree` |
  | `src/server/storage/file-store.ts` | `readDocument` / `writeDocument`（拟增 rename） |
  | `src/server/db/repositories/audit.repo.ts` | `insertAuditLog` `findAuditById` `listDocumentDeleteAuditsByActor` |
  | `src/server/modules/documents/controller/documents.controller.ts` | Nest：`GET /deleted` `POST /restore` 等 CRUD / search / folder subtree |
  | `src/shared/docPath.ts` | 路径校验（`.md` / `.html` / `.json`） |
  | `src/shared/file-type-policy.ts` | file_type 政策表 + 派生查询 |
  | `src/shared/file-types.ts` | `FILE_TYPE` 常量 |
  | `src/shared/types/tree.ts` | `TreeNode` `FolderSubtreeNode` |
- **需求**：[`../requirements/document-move/`](../requirements/document-move/)；[`../requirements/folder-subtree/`](../requirements/folder-subtree/)；[`../requirements/html-documents/`](../requirements/html-documents/)；[`../requirements/document-delete-recovery/`](../requirements/document-delete-recovery/)

### 路由

- **关键词**：`routes` `/api`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/routes/` | `*.routes.ts` |

### 上手 Agent / Model 配置

- **关键词**：`agent` `DeepSeek` `agent_model_configs` `onboarding` `session` `get_document` `core/run`
- **结论**：Nest 交付在 `controller/`+`application/`+`entity/`+`repo/`；运行时在 `core/`（`run` 为心）；模型配置出口为根上 `config.ts`（含 `createAgentModel`；jobs/suggest 只许碰此）；联网 HTTP 在 `integrations/`。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/agent/config.ts` | `getVisitorAgentConfig` `upsertVisitorAgentConfig` |
  | `src/server/modules/agent/config.ts` | `createAgentModel`（与访客配置同文件） |
  | `src/server/modules/agent/core/run/run.ts` | `getAgentStatus` `runOnboardingChat` |
  | `src/server/modules/agent/core/run/run-pi-agent.ts` | `runPiAgent` |
  | `src/server/modules/agent/core/run/run-manager.ts` | `startAgentRun` `subscribeAgentRun` `cancelAgentRun` |
  | `src/server/modules/agent/core/run/run-store.ts` | run meta / events JSONL |
  | `src/server/modules/agent/core/run/stream-events.ts` | `AgentStreamEvent` |
  | `src/server/modules/agent/core/tools/tool-ui-effects.ts` | `createToolUiEffectsHandler` |
  | `src/server/modules/agent/core/tools/tool-call-ui.ts` | `ToolCallCardParts` |
  | `src/server/modules/agent/core/tools/deps.ts` | `ToolDeps` |
  | `src/server/modules/agent/core/session/session-manager.ts` | `listSessions` `createSession` `openSession` `renameSession` `setSessionPinned` |
  | `src/server/modules/agent/core/tools/template.ts` | `manualTools` `accountTools` `choiceTools` `overwriteTools` |
  | `src/server/modules/agent/core/tools/web.ts` | `web_search` / `web_fetch` |
  | `src/server/modules/agent/integrations/web-search-client.ts` | DeepSeek `POST /v1/tools/search|fetch` |
  | `src/server/modules/agent/core/tools/registry.ts` | `createToolsForMode(mode, deps)` |
  | `src/server/modules/agent/core/tools/choice.ts` | `askUserChoiceTool` |
  | `src/server/modules/agent/core/tools/overwrite.ts` | `overwriteDocumentTool` |
  | `src/server/modules/agent/core/tools/merge.ts` | `suggest_document_merge` / `suggest_document_merge_message` |
  | `src/server/modules/agent/core/tools/almost-empty.ts` | `isAlmostEmptyDocumentText` |
  | `src/server/modules/agent/core/interaction/choice-pending.ts` | `waitForUserChoice` `resolveUserChoice` |
  | `src/server/modules/agent/core/tools/documents.ts` | `searchDocumentsTool` `getDocumentTool` `renameDocumentTool` 等 |
  | `src/server/modules/agent/core/tools/sheet.ts` | `sheet_*` |
  | `src/shared/sheetDocument.ts` | `.sheet` v2 |
  | `src/server/modules/documents/application/document.application.ts` | `renameDocument` |
  | `src/server/modules/agent/core/tools/domains.ts` | `listDomainsTool` `createDomainTool` 等 |
  | `src/server/modules/agent/core/run/system-prompt.ts` | `buildSystemPrompt` |
  | `src/server/modules/agent/application/agent.application.ts` | chat/session/config/skills 用例编排 |
  | `src/web/app/AgentConfigPanel.tsx` | `AgentConfigPanel` |
  | `src/web/app/AgentUserSkillsPanel.tsx` | 私人 skill CRUD |
  | `src/web/app/AgentSkillRefPicker.tsx` | 对话引用 skill |
  | `src/web/app/AgentChatPanel.tsx` | 历史列表 / 「+」新建 |
  | `src/server/modules/plugins/skill-fs.ts` | `writeSkillFs` `listSkillsFs` |
  | `src/server/modules/agent/core/skills/user-skills.ts` | `listUserSkills` `resolveSkillExpandBlocks` |
  | `src/server/modules/agent/core/session/hydrate-messages.ts` | `hydrateSessionMessagesToPi` |
  | `src/server/modules/agent/core/session/session-tool-persist.ts` | tool 结果落盘 |
- **需求**：[`../requirements/user-agent-skills/`](../requirements/user-agent-skills/) · [`../requirements/agent-module-reshape/`](../requirements/agent-module-reshape/)（已同意）

### Agent MCP Client（HTTP + stdio）

- **关键词**：`MCP` `mcp-servers` `Engram` `StreamableHTTP` `stdio` `mcp__` `mem_session_start` `visitorId`
- **结论**：HTTP/stdio；每轮 listTools；Engram 按 visitor 注入 `ENGRAM_PROJECT=mdocs-<visitorId>`，宿主代调并隐藏 `mem_session_start`。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/mcp/mcp-servers-store.ts` | 配置读写（http / stdio） |
  | `src/server/mcp/mcp-client.ts` | `loadMcpAgentTools` `resolveServerForVisitor` |
  | `src/server/routes/mcp-servers.routes.ts` | `/api/mcp-servers` |
  | `src/web/app/McpServersPanel.tsx` | 设置 UI |
- **需求**：[`../requirements/agent-mcp-client/`](../requirements/agent-mcp-client/)、[`../requirements/plugin-pipeline/`](../requirements/plugin-pipeline/)

### 系统提示词组装 / 诊断

- **关键词**：`assembleSystemPrompt` `buildSystemPrompt` `PromptSection` `estimateTokens` `summarizePrompt` `system-prompt` `context-inspector` `buckets`
- **结论**：`assembleSystemPrompt` 返回「分段 + 拼好字符串」，段落 id：base / ui-context / soul / skill-meta / memes / mcp / pipeline / pipeline-yaml；`buildSystemPrompt` 只是兼容包装。`GET /api/agent/system-prompt` 走 `buildContextInspector`：三桶（system/tools/history）+ 可展开正文，与圆环同源。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/agent/core/run/system-prompt.ts` | `assembleSystemPrompt` `buildSystemPrompt` |
  | `src/server/modules/agent/core/run/prompt-stats.ts` | `estimateTokens` `summarizePrompt` |
  | `src/server/modules/agent/core/run/context-inspector.ts` | `buildContextInspector` |
- **需求**：[`../requirements/agent-prompt-inspector/`](../requirements/agent-prompt-inspector/)

### 插件流水线 / 灵魂

- **关键词**：`pipeline.yaml` `soul` `plugins-data` `parsePipelineYaml` `loadSoulPromptSection` `skill meta`
- **结论**：YAML 流水线由 **解释器逐步执行**；安装实体在 `plugins-home/<name>/`，母版在 `plugins-catalog/`，租户数据/MCP/Skill 在 `tenant/{vid}/plugins-data|mcp|skills`。Engram 二进制共用，连接时注入该访客 `ENGRAM_DATA_DIR`。**无旧路径兼容**。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/plugins/plugin-paths.ts` | `pluginHomeDir` `visitorPluginDataDir` `visitorMcpFile` |
  | `src/server/plugins/plugin-cli.ts` | `runPluginCli` `listPluginHomeFiles` |
  | `src/server/modules/agent/core/tools/plugin-cli.ts` | `query_skill` `run_plugin_cli` `list_plugin_home` |
  | `src/server/mcp/tenant-mcp-store.ts` | `listEnabledVisitorMcpServers` `upsertVisitorMcpServer` |
  | `src/server/plugins/skill-fs.ts` | `writeSkillFs` `listSkillsFs` |
  | `src/server/plugins/pipeline/parse.ts` | `parsePipelineYaml` |
  | `src/server/plugins/pipeline/executor.ts` | `runPipeline` `resolveUninstallSteps` |
  | `src/server/plugins/pipeline-job.ts` | `startPipelineJob` `getPipelineJob` |
  | `src/server/modules/agent/core/tools/pipeline.ts` | `pipelineTools`（`mode=plugin-pipeline`） |
  | `src/server/modules/agent/core/session/session-manager.ts` | `AgentSessionKind` 含 `plugin-pipeline` |
  | `src/server/plugins/pipeline/pipeline-ai-tools.ts` | `executePipelineAiTool`（exec/download/fetch/submit） |
  | `src/server/plugins/pipeline/draft-normalize.ts` | `normalizeDraftYaml` |
  | `src/server/plugins/installed-store.ts` | `markPipelineInstalled` `markPipelineUninstalled` |
  | `src/server/plugins/pipeline/step-definitions.ts` | `listStepDefinitions`（Schema 驱动表单） |
  | `src/server/soul/load-for-agent.ts` | `loadSoulPromptSection` |
  | `src/server/modules/agent/core/skills/skill-meta-prompt.ts` | `buildSkillMetaSection` |
  | `src/server/plugins/engram-runtime.ts` | `engramProjectForVisitor` `ensureEngramProject` `migrateLegacyEngramInstall` |
- **需求**：[`../requirements/plugin-pipeline/`](../requirements/plugin-pipeline/)

### 插件市场（Engram 主推）

- **关键词**：`plugins` `plugin-marketplace` `Engram` `installPlugin`
- **结论**：市场以 **流水线** 为准（`GET /api/plugins/pipelines` 含安装态/存储/任务）；旧 catalog 安装接口保留兼容，UI 不再使用。Engram 旧路径启动时一次性迁到新契约。Memorix 废弃中。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/plugins/engram-runtime.ts` | `installEngramRuntime` |
  | `src/server/plugins/plugin-catalog.ts` | 内置目录 |
  | `src/server/plugins/plugins-store.ts` | 安装态 |
  | `src/server/routes/plugins.routes.ts` | `/api/plugins` |
  | `src/web/app/PluginMarketplacePanel.tsx` | 设置 Tab |
- **需求**：[`../requirements/plugin-marketplace/`](../requirements/plugin-marketplace/)

### Agent 聊天附件

- **关键词**：`agent attachment` `xlsx` `xls` `read_attachment` `assetCapabilities` `parseXlsx`
- **结论**：能力表白名单；Excel → JSON 文本内嵌（超 12k 字符 deferred）；不导入 `.sheet`。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/modules/agent/core/attachments/capabilities.ts` | `assetCapabilities` `assertUploadAllowed` |
  | `src/server/modules/agent/core/attachments/parse/xlsx.ts` | `parseXlsx` |
  | `src/server/modules/agent/core/attachments/inject.ts` | `buildUserContentParts` |
  | `src/server/modules/agent/core/attachments/tools-read-attachment.ts` | `readAttachmentTool` |
  | `src/web/app/AgentChatPanel.tsx` | `accept` |
  | `src/web/app/agent-file-mark.ts` | `fileMarkKind` |
- **需求**：[`../requirements/agent-xlsx-attachment/`](../requirements/agent-xlsx-attachment/) · [`../requirements/agent-multimedia-assets/`](../requirements/agent-multimedia-assets/)

### 搜索

- **关键词**：`FTS5` `search` `index` `title` `display_name` `bm25` `documents_fts_title` `embedding` `nomic` `semantic` `search mode` `keyword` `rebuild_semantic_index`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/search/document-index-manager.ts` | 正文+标题索引；语义尽力更新；`removeIndex`（删文清 FTS+语义，分步不互相拖垮）/ `rebuildDocument` / `backfillMissingEmbeddings` |
  | `src/server/search/search.service.ts` | `SearchMode`（auto/keyword/semantic）；两路 MATCH → 可选语义近邻 → 合并 → `canReadDocument` |
  | `src/server/modules/documents/controller/documents.controller.ts` | Nest：`POST /search`；`GET /embedding-index`；`POST /embedding-rebuild` |
  | `src/server/modules/agent/core/tools/documents.ts` | `searchDocumentsTool`（mode）；`listSemanticIndexTool`；`rebuildSemanticIndexTool` |
  | `src/server/search/embedding-model.ts` | 本地 GGUF 下载/load/`embedText` |
  | `src/server/search/embedding-store.ts` | chunk 写入与 cosine 近邻 |
  | `src/server/db/schema.ts` | `documents_fts*` + `document_embedding_chunks` |
  | `.mdocs-docs/requirements/search-title-index/` | 标题独立索引需求（已实现） |
  | `.mdocs-docs/requirements/search-embedding/` | 本地语义索引（已实现） |
  | `.mdocs-docs/requirements/search-query-modes/` | 检索模式入参 + 表格接查询 + 语义 Agent 工具（已实现） |

### 域 / CLI / 迁移

- **关键词**：`domain` `personal` `visitor migrate` `cli` `mdocs update`
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/domains/personal-domain.service.ts` | 个人域 |
  | `src/server/cli/main.ts` | CLI 入口 |
  | `src/server/cli/self-update.ts` | `runSelfUpdate`（npmmirror 原地升级，保留 node_modules） |
  | `src/server/cli/asset-upload.ts` | `uploadAssetFiles`（`mdocs asset upload`，uuid+ext 落 assets，输出 `/api/assets/<id>`） |
  | `src/server/migrations/visitor-migration.service.ts` | 访客迁移 |

### 表情包图库（agent-memes）

- **关键词**：`meme` `dsh-meme` `meme.json` `[meme:id]` `表情包` `desc` `tenant memes`
- **结论**：两套同构图库（系统 `<dataDir>/dsh-meme/` 只读可覆盖；租户 `tenant/<vid>/dsh-meme/` 可增删改），
  索引就是 `meme.json`（`id` / `desc` 必填 / `meme_name`）；检索系统优先。
- **定位**：
  | 路径 | 符号 |
  |------|------|
  | `src/server/memes/store.ts` | `readMemeIndex` `listMemes` `resolveMeme` `addTenantMeme` `updateTenantMeme` `deleteTenantMeme` `syncSystemMemesFrom` |
  | `src/server/memes/prompt.ts` | `buildMemeCatalogSection`（最多 60 条，空库返回空串） |
  | `src/server/routes/memes.routes.ts` | `buildMemesRouter`（`/api/memes`） |
  | `src/server/modules/agent/core/run/system-prompt.ts` | 段落 id `memes`；`PromptBuilderOptions.memeCatalogSection` |
  | `src/server/modules/agent/core/run/run.ts` | 每轮 run 注入 |
- **需求**：[`../requirements/agent-memes/`](../requirements/agent-memes/) · **决策**：[`../decisions/019-agent-memes-builtin-placeholder.md`](../decisions/019-agent-memes-builtin-placeholder.md)

