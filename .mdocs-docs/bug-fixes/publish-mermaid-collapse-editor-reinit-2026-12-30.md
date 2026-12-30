# 发布收拢 mermaid/markmap 展开态（Editor content prop 重初始化）

> 一句话：发布成功后代码块/图谱块的展开状态被重置，根因是发布收尾把服务端正文喂回
> `editorContent`，`<Editor content>` prop 变化触发 lobe 编辑器重新初始化、全量重解析。

## 现象

编辑文档里把 mermaid/markmap 代码块源码区展开（或放大预览）后，点击「发布」，
发布成功后源码区收拢、放大态复位，回到默认的「只显示图」。

此前修过两条相关路径（见下方「关联」），本条是第三条独立路径。

## 根因

1. 打开文档时 React 态 `editorContent.content` 是入库 JSON；live 编辑器解析后内部
   Lexical 节点 `id` 是新值，序列化结果与入库 JSON 仅节点 id 噪声不同（长度相同）。
2. 发布时 `publish()` 序列化 live 态 PUT，服务端原样落盘 → GET 逐字节等于刚发布内容
   （curl 实测一致），因此 `finalizeAfterPublish` 走「不 bump contentRevision」分支
   （`App.tsx`），此路无 setDocument——旧修复仍生效。
3. 但同分支里 `prev.content !== doc.content`（仅 id 噪声）成立 → `setEditorContent`
   把服务端正文喂回 React 态（该同步是 publish-then-settings 修复引入的）。
4. `editorSafeContent` useMemo 重算 → `<Editor content={editorSafeContent}>`
   prop 变化 → lobe 编辑器对 content prop 变化的行为是**重新初始化**：`onInit`
   再次触发 → `applyContent` → `editor.setDocument(...)` 全量重解析 →
   所有装饰节点（codemirror/mermaid/markmap）React remount → useState 复位。

## 实证

浏览器探针（Tabbit + 本地 dev）：

- 发布后打在 `.cm-mermaid-preview` 上的 `data-probe` 标记消失、`cm-container` 折叠；
  `DocumentEditor` 与 Lexical root DOM 未卸载 → 定位到 setDocument 全量重解析。
- 调用栈：`setEditorState ← JSONDataSource.read ← setDocument ← applyContent`
  （`handleInit`，即 onInit 二次触发）。
- React fiber 对比：`contentRevision` 发布前后均为 2（未 bump），但 `Editor` 的
  `content` prop 字符串改变、`onInit` 引用改变；两字符串 diff 仅节点 `id`。

## 方案

`finalizeAfterPublish`（`src/web/app/App.tsx`）：

- `serverMatchesPublished === true` 时**不再同步 content**（live 编辑器持有的就是
  刚发布正文），仅对齐 `displayName`（`content: prev.content`）。
- 仅当服务端正文与刚发布内容不一致（真变更，`serverMatchesLoaded` 分支）才同步。
- 「发布后进设置再回正文回退」由既有兜底接住：`DocumentEditor` 卸载时
  `onContentChange` 交回 live JSON（见 settings-roundtrip 记录）。

分屏 secondary 分支保持原逻辑未动（发布方在主 pane；避免扩大改动面）。

## 涉及文件

| 路径 | 符号 | 说明 |
|------|------|------|
| `src/web/app/App.tsx` | `finalizeAfterPublish` | serverMatchesPublished 时跳过 content 同步 |
| `src/web/app/DocumentEditor.tsx` | `editorSafeContent` / `<Editor content>` | 重初始化触发点（未改） |
| `src/web/app/DocumentEditor.tsx` | 卸载 `onContentChange` effect | 设置往返兜底（未改） |

## 验证

浏览器探针回归（本地 dev，真实点击 + 键盘输入）：

1. 展开 mermaid 源码区 → 打 DOM 标记 → 段落输入 `X` → 发布 →
   标记保留、源码区仍展开、编辑器与服务端均含 `X`。✅
2. 防回归：发布 → 进设置 → 返回文档 → 重挂编辑器与
   `initialContent` 均含 `X`，服务端含 `X`（设置往返不回退）。✅
3. `pnpm typecheck`：无新增错误（预存 4 个与本次无关）。
4. `pnpm test`：失败集合与基线一致（预存）；全量并发下的
   `run-manager.test.ts` 单独复跑 2 次全过（flaky）。

## 关联

- [publish-then-settings-stale-editorContent-2026-11-20](./publish-then-settings-stale-editorContent-2026-11-20.md)
  —— 引入本条 content 同步的旧修复；本文收窄其触发范围。
- [settings-roundtrip-stale-editor-content-2026-12-07](./settings-roundtrip-stale-editor-content-2026-12-07.md)
  —— 卸载 `onContentChange` 兜底，本方案依赖它。
