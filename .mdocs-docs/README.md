# .mdocs-docs — mdocs 开发契约

> 自 `fgbg-docs/` 迁入，结构遵循 **mdocs-dev** skill。  
> Agent 先查 `map/`；人审看 `requirements/` / `decisions/`；修复个案看 `bug-fixes/`。

## 文档地图

| 我想了解…… | 读这里 |
|-----------|--------|
| 关键词 → 代码坐标 | [`map/`](./map/) |
| 架构 / schema / API 等长文（人读） | [`archive/`](./archive/) |
| 技术决策 ADR | [`decisions/`](./decisions/)（**server 目录 / 分层 / DB·事务 / access 三权**：[021](./decisions/021-server-module-layout.md)；另 [011 权限可见性](./decisions/011-permission-visibility-no-folder-invite.md)） |
| Bug 修复记录 | [`bug-fixes/`](./bug-fixes/) |
| 已落地功能设计 | [`requirements/`](./requirements/) |
| Mermaid 图册 | [`diagrams/`](./diagrams/) |

### archive 速查

| 主题 | 文件 |
|------|------|
| 架构总览 | [`archive/architecture-overview.md`](./archive/architecture-overview.md) |
| 数据库 | [`archive/database-schema.md`](./archive/database-schema.md) |
| HTTP API | [`archive/api-reference.md`](./archive/api-reference.md) |
| 前端结构 | [`archive/frontend-structure.md`](./archive/frontend-structure.md) |
| 身份与权限 | [`archive/auth-and-access-control.md`](./archive/auth-and-access-control.md) |
| activeDocMeta / 草稿模型 | [`archive/active-doc-meta-and-draft-model.md`](./archive/active-doc-meta-and-draft-model.md) |
| commit / merge-base | [`archive/commit-naming-and-merge-base.md`](./archive/commit-naming-and-merge-base.md) |
| 搜索 | [`archive/search-implementation.md`](./archive/search-implementation.md) |
| 本地开发 | [`archive/development-environment.md`](./archive/development-environment.md) |
| 测试 | [`archive/testing-strategy.md`](./archive/testing-strategy.md) |
| clean-room | [`archive/clean-room-policy.md`](./archive/clean-room-policy.md) |

### requirements 状态

多为历史已落地功能；契约视为 **已同意（历史迁入）**。正文即原 `fgbg-docs` 长文，未拆成完整三件套。进行中单独标注。

| 需求夹 | 说明 |
|--------|------|
| `agent-module-reshape` | **已同意 / 已实现**：`core/` + `integrations/`；`config.ts` 含 `createAgentModel`；上传 Interceptor 在 `nest/interceptors/` — [需求分析](./requirements/agent-module-reshape/需求分析.md) · [设计契约](./requirements/agent-module-reshape/设计契约.md) · [代码索引](./requirements/agent-module-reshape/代码索引.md) |
| `hide-agent-entry` | **已同意 / 已实现**：通用设置隐藏 AI 入口 + `hide_agent_entry` tool（localStorage）— [需求分析](./requirements/hide-agent-entry/需求分析.md) · [设计契约](./requirements/hide-agent-entry/设计契约.md) · [代码索引](./requirements/hide-agent-entry/代码索引.md) |
| `sticky-notes` | **讨论中**：私人速记便签。只记功能判断，设计契约未写 — [需求分析](./requirements/sticky-notes/需求分析.md) |
| `entity-table-alignment` | **A/B/C 主项已核验**（B3/C3 已收口）— [核对清单](./requirements/entity-table-alignment/核对清单.md) |
| `server-layout-debt` | **进行中**：Entity 之后的分层债（access 收口 / mapper / auth Guard）— [核对清单](./requirements/server-layout-debt/核对清单.md) |
| `domain-member-role` | **已同意 / 已实现**：受限域成员 `read`/`write` 角色（默认只读；写需文档 `domain_write`）— [需求分析](./requirements/domain-member-role/需求分析.md) · [设计契约](./requirements/domain-member-role/设计契约.md) · [代码索引](./requirements/domain-member-role/代码索引.md) |
| `version-history-compare-fullscreen` | **已同意 / 已实现**：版本历史双版 `LexicalDiff` 对比 + 面板全屏 — [需求分析](./requirements/version-history-compare-fullscreen/需求分析.md) · [设计契约](./requirements/version-history-compare-fullscreen/设计契约.md) · [代码索引](./requirements/version-history-compare-fullscreen/代码索引.md) |
| `publish-commit-message` | **已同意 / 已实现**（含 **merge-message 增量已同意 2026-10-23**：合并说明弹窗 + `suggest-merge-message`）— [需求分析](./requirements/publish-commit-message/需求分析.md) · [设计契约](./requirements/publish-commit-message/设计契约.md) · [代码索引](./requirements/publish-commit-message/代码索引.md) |
| `ai-merge` | **已同意（2026-10-23）**：行级冲突 AI 选票（标记全文 → resolution）；与 merge-message 分接口 — [需求分析](./requirements/ai-merge/需求分析.md) · [设计契约](./requirements/ai-merge/设计契约.md) · [代码索引](./requirements/ai-merge/代码索引.md) |
| `agent-get-editor-draft` | **已同意 / 已实现（2026-10-23）**：按需 `get_editor_draft`（SSE+requestId 静默取本地 MD/HTML）；不提供 CLI ai-merge — [需求分析](./requirements/agent-get-editor-draft/需求分析.md) · [设计契约](./requirements/agent-get-editor-draft/设计契约.md) · [代码索引](./requirements/agent-get-editor-draft/代码索引.md) |
| `recent-doc-tabs` | **已同意 / 已实现（2026-10-23）**：PC 最近打开标签（顶缘悬停/钉住，手机隐藏）+ 正文回顶 — [需求分析](./requirements/recent-doc-tabs/需求分析.md) · [设计契约](./requirements/recent-doc-tabs/设计契约.md) · [代码索引](./requirements/recent-doc-tabs/代码索引.md) |
| `search-query-modes` | **已实现**：搜索模式入参（关键词/语义/默认、限域）+ 我的文章表格接真实查询 + 语义索引 Agent 工具（查询/构建/状态）；可读即可索引 — [需求分析](./requirements/search-query-modes/需求分析.md) · [设计契约](./requirements/search-query-modes/设计契约.md) · [代码索引](./requirements/search-query-modes/代码索引.md) |
| `search-title-index` | **已实现**：标题独立索引 + 两路召回合并；侧栏/⌘K 浮层 — [需求分析](./requirements/search-title-index/需求分析.md) · [设计契约](./requirements/search-title-index/设计契约.md) |
| `search-embedding` | **已实现**：本地 nomic 语义索引 + 与文章检索同构构建；异步下 GGUF；失败不挡 FTS — [需求分析](./requirements/search-embedding/需求分析.md) · [设计契约](./requirements/search-embedding/设计契约.md) · [代码索引](./requirements/search-embedding/代码索引.md) |
| `workspace-wording-start-writing` | **已同意**：对人叫工作空间；主页「开始写作」引流；侧栏保留「新建文章」「新建目录」 — [需求分析](./requirements/workspace-wording-start-writing/需求分析.md) · [设计契约](./requirements/workspace-wording-start-writing/设计契约.md) · [代码索引](./requirements/workspace-wording-start-writing/代码索引.md) |
| `agent-rename-document` | **已同意**：Agent 工具 `rename_document` 改同目录下文件名（不动父目录） — [需求分析](./requirements/agent-rename-document/需求分析.md) · [设计契约](./requirements/agent-rename-document/设计契约.md) |
| `agent-sheet-insert-rows` | **已同意**：行工具拆为 `append_rows` / `update_row` / `insert_rows_at` — [需求分析](./requirements/agent-sheet-insert-rows/需求分析.md) · [设计契约](./requirements/agent-sheet-insert-rows/设计契约.md) |
| `agent-thinking-level` | **已同意**：模型配置思考档位 + `set_thinking_level` — [需求分析](./requirements/agent-thinking-level/需求分析.md) · [设计契约](./requirements/agent-thinking-level/设计契约.md) |
| `agent-mcp-client` | **已同意**：Agent HTTP MCP Client（远程 Memorix）— [需求分析](./requirements/agent-mcp-client/需求分析.md) · [设计契约](./requirements/agent-mcp-client/设计契约.md) · [代码索引](./requirements/agent-mcp-client/代码索引.md) |
| `plugin-marketplace` | **已同意**：插件市场（一期 Memorix 安装样板 → 写 MCP）— [需求分析](./requirements/plugin-marketplace/需求分析.md) · [设计契约](./requirements/plugin-marketplace/设计契约.md) · [代码索引](./requirements/plugin-marketplace/代码索引.md) |
| `plugin-pipeline` | **已同意 / 已实现** 底层 + 编排器 UI v2 + AI 安装台；**增量已同意 / 已实现**：目录统一（`plugins-home` / tenant 数据·MCP·skills）— [需求分析](./requirements/plugin-pipeline/需求分析.md) · [设计契约](./requirements/plugin-pipeline/设计契约.md) · [AI 安装台](./requirements/plugin-pipeline/设计契约-AI安装台.md) · [目录统一](./requirements/plugin-pipeline/设计契约-目录统一.md) · [代码索引](./requirements/plugin-pipeline/代码索引.md) |
| `agent-sheet-overwrite` | **已同意**：Agent `sheet_overwrite` 整表替换指定工作表的列与行 — [需求分析](./requirements/agent-sheet-overwrite/需求分析.md) · [设计契约](./requirements/agent-sheet-overwrite/设计契约.md) |
| `agent-sheet-get-styles` | **已同意**：Agent `sheet_get_styles` 按格/行/列/整表只读返回单元格样式 — [需求分析](./requirements/agent-sheet-get-styles/需求分析.md) · [设计契约](./requirements/agent-sheet-get-styles/设计契约.md) · [代码索引](./requirements/agent-sheet-get-styles/代码索引.md) |
| `document-delete-recovery` | **已同意**：删文审计丰富 `recovery` metadata + 按 audit 恢复 head + 最近删除列表 — [需求分析](./requirements/document-delete-recovery/需求分析.md) · [设计契约](./requirements/document-delete-recovery/设计契约.md) · [代码索引](./requirements/document-delete-recovery/代码索引.md) |
| `agent-md-append-replace` | **已同意**：`append_document` / `replace_document_markdown` + 写后短 DOCUMENT_CHANGED 落盘 — [需求分析](./requirements/agent-md-append-replace/需求分析.md) · [设计契约](./requirements/agent-md-append-replace/设计契约.md) |
| `agent-context-compact` | **已同意**：用量≥85% 自动 + 主动 LLM 压缩；UI 提示 + session 锁 — [需求分析](./requirements/agent-context-compact/需求分析.md) · [设计契约](./requirements/agent-context-compact/设计契约.md) |
| `editor-vertical-split` | **已实现**：PC 中间正文上下分屏（双可编，类型可混）— [需求分析](./requirements/editor-vertical-split/需求分析.md) · [设计契约](./requirements/editor-vertical-split/设计契约.md) |
| `sheet-merge-style` | **已实现**：`.sheet` 合并单元格 + cell/font 样式（底色/字色/粗斜体/字号）— [需求分析](./requirements/sheet-merge-style/需求分析.md) · [设计契约](./requirements/sheet-merge-style/设计契约.md) · [代码索引](./requirements/sheet-merge-style/代码索引.md) |
| `sheet-conflict-whole-choose` | **已同意**：sheet 发布冲突整表二选一（用我的 / 用别人的），不做 JSON 行级 merge — [需求分析](./requirements/sheet-conflict-whole-choose/需求分析.md) · [设计契约](./requirements/sheet-conflict-whole-choose/设计契约.md) · [代码索引](./requirements/sheet-conflict-whole-choose/代码索引.md) |
| `conflict-force-overwrite` | **已同意**：冲突时 owner 强制覆盖（merge 通道 + 正文=本地）— [需求分析](./requirements/conflict-force-overwrite/需求分析.md) · [设计契约](./requirements/conflict-force-overwrite/设计契约.md) |
| `agent-chat-mermaid` | **已同意**：Ask 聊天气泡 mermaid 默认渲染、可切代码；只存源码前端翻译 — [需求分析](./requirements/agent-chat-mermaid/需求分析.md) · [设计契约](./requirements/agent-chat-mermaid/设计契约.md) |
| `domain-permission-and-doc-table` | **已同意**：域权限只升不降；我的文章按域/创建者筛选分组；Agent 可升级域、筛文章、邀请看文档 — [设计契约](./requirements/domain-permission-and-doc-table/设计契约.md) |
| `android-webview-shell` | **已同意** Android 侧载 APK，自填服务器 URL — [需求分析](./requirements/android-webview-shell/需求分析.md) · [设计契约](./requirements/android-webview-shell/设计契约.md) · [代码索引](./requirements/android-webview-shell/代码索引.md) |
| `desktop-webview-shell` | **已同意** 桌面壳（Tauri 2，Mac + Windows，自填 URL）— [需求分析](./requirements/desktop-webview-shell/需求分析.md) · [设计契约](./requirements/desktop-webview-shell/设计契约.md) · [代码索引](./requirements/desktop-webview-shell/代码索引.md) |
| `html-documents` | **一期已落地**；**二期已落地** DocChrome（含手机端折叠 / 默认预览 / 分段控制器）— [一期契约](./requirements/html-documents/设计契约.md) · [二期契约](./requirements/html-documents/设计契约-doc-chrome.md) · [代码索引](./requirements/html-documents/代码索引.md) |
| `ui-visual-system` | **已同意**：选中态 / 背景分层 / 控件声量 / 弹框 `z-index: 200` — [需求分析](./requirements/ui-visual-system/需求分析.md) · [设计契约](./requirements/ui-visual-system/设计契约.md) · [代码索引](./requirements/ui-visual-system/代码索引.md) |
| `login-register-dialog` | **已同意**：去 Tab，登录优先；⚠️ 含 1 处遗留待拍板 — [需求分析](./requirements/login-register-dialog/需求分析.md) · [设计契约](./requirements/login-register-dialog/设计契约.md) · [代码索引](./requirements/login-register-dialog/代码索引.md) |
| `user-agent-skills` | **已同意**：私人 skill；展开=合成 tool 往返+去重新优先；本轮结束清空标签 — [需求分析](./requirements/user-agent-skills/需求分析.md) · [设计契约](./requirements/user-agent-skills/设计契约.md) · [代码索引](./requirements/user-agent-skills/代码索引.md) |
| `agent-run-refactor` | Phase 1–3 已落地：SSE / tools template·registry / pi-run — [需求分析](./requirements/agent-run-refactor/需求分析.md) · [设计契约](./requirements/agent-run-refactor/设计契约.md) · [代码索引](./requirements/agent-run-refactor/代码索引.md) |
| `agent-normal-coding-modes` | **已同意**：含增量「inline diff 可编辑提案」— [需求分析](./requirements/agent-normal-coding-modes/需求分析.md) · [设计契约](./requirements/agent-normal-coding-modes/设计契约.md) |
| `onboarding-ai` | **已同意**：上手 Agent — [需求分析](./requirements/onboarding-ai/需求分析.md) · [设计契约](./requirements/onboarding-ai/设计契约.md) · [后端设计](./requirements/onboarding-ai/后端设计.md) |
| `agent-session-meta-integrity` | **草案**：session.json 锁/原子写/读失败恢复 + `mdocs agent session repair` — [需求分析](./requirements/agent-session-meta-integrity/需求分析.md) · [设计契约](./requirements/agent-session-meta-integrity/设计契约.md) |
| `document-move` | **已同意**：同域拖拽移动文档 — [需求分析](./requirements/document-move/需求分析.md) · [设计契约](./requirements/document-move/设计契约.md) · [代码索引](./requirements/document-move/代码索引.md) |
| `merge-inline-ui` | **已同意**：冲突 Merge 单栏 inline（接收/拒绝 · 全部用我的/别人的）— [需求分析](./requirements/merge-inline-ui/需求分析.md) · [设计契约](./requirements/merge-inline-ui/设计契约.md) |
| `agent-mobile-context` | **已同意**：手机助手全屏；Ask 注入当前域/文 id；**增量** PC 全屏切换 — [需求分析](./requirements/agent-mobile-context/需求分析.md) · [设计契约](./requirements/agent-mobile-context/设计契约.md) · [PC 全屏](./requirements/agent-mobile-context/设计契约-pc-fullscreen.md) |
| `knowledge-graph` | 知识图谱（历史已同意）— [需求分析](./requirements/knowledge-graph/需求分析.md) · [设计契约](./requirements/knowledge-graph/设计契约.md)；分层展开 [layered-view](./requirements/knowledge-graph/设计契约-layered-view.md)；**增量已同意** 访问门禁 — [graph-access](./requirements/knowledge-graph/设计契约-graph-access.md)；**增量草案** 单一焦点 — [single-focus](./requirements/knowledge-graph/设计契约-single-focus.md)；**工具栏重构已落地** 左右分区 / 手机端 ⋯ 收纳 |
| `graph-cache-dirty` | **已同意**：图谱缓存 dirty / 发布变化率 / 异步 lifecycle（无 bus）— [需求分析](./requirements/graph-cache-dirty/需求分析.md) · [设计契约](./requirements/graph-cache-dirty/设计契约.md) · [代码索引](./requirements/graph-cache-dirty/代码索引.md) |
| `bookmarks` | 文档收藏 |
| `auto-save-draft` | **已同意**：顶栏「编辑中 / 已发布」只跟未发布本地草稿，写入或删除后同一轮更新 — [需求分析](./requirements/auto-save-draft/需求分析.md) · [设计契约](./requirements/auto-save-draft/设计契约.md) |
| `recovery-code` | 恢复码 |
| `draft-copy-preview` | 草稿副本与预览 |
| `draft-publish-recovery` | 发布失败恢复 |
| `comments-panel` | 评论区布局 / 拖拽（两篇契约） |
| `doc-info-menu` | 文档信息菜单与图标；**增量已同意** 纯文字符数 — [设计契约-char-count](./requirements/doc-info-menu/设计契约-char-count.md) |
| `server-file-logging` | **已同意**：文件日志（默认 error 落盘，无前台）— [设计契约](./requirements/server-file-logging/设计契约.md) |
| `editor-content-width` | 编辑区宽度溢出 |
| `agent-multimedia-assets` | **已同意**：SQLite + 全局 `agent-attachments`；能力表；ContentPart 注入 — [需求分析](./requirements/agent-multimedia-assets/需求分析.md) · [设计契约](./requirements/agent-multimedia-assets/设计契约.md) · [流程图](./diagrams/agent-multimedia-dsh-vs-proposal.md) |
| `agent-memes` | **已同意 / P0 已实现**：助手输出 `[meme:<id>]` → 前端按 id 取图；系统库（只读可覆盖）+ 访客库（可增删，desc 必填）— [需求分析](./requirements/agent-memes/需求分析.md) · [设计契约](./requirements/agent-memes/设计契约.md) · [代码索引](./requirements/agent-memes/代码索引.md) |
| `scheduled-jobs` | **已同意 / 已实现**：`.job` 面板 + cron 调度 + Agent 落点 + 配置/流水 API（告警一期不做）— [需求分析](./requirements/scheduled-jobs/需求分析.md) · [设计契约](./requirements/scheduled-jobs/设计契约.md) · [代码索引](./requirements/scheduled-jobs/代码索引.md) |

## 目录约定

```
.mdocs-docs/
├── README.md
├── map/           # 机器坐标（增厚中）
├── archive/       # 人读长文（从 fgbg-docs 直接搬入）
├── decisions/     # ADR
├── bug-fixes/     # 事后修复
├── diagrams/      # Mermaid（diagram skill）
└── requirements/  # 功能契约
```
