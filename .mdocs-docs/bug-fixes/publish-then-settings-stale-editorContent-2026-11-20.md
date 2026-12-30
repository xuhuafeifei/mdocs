# publish 后进设置再回来正文回退 — 2026-11-20

## 现象

修改文章并发布成功后，进入设置再返回文档，正文变成**发布前**的旧内容。

## 根因

`finalizeAfterPublish` 为避免视口跳动：当服务端正文已等于刚发布内容时**不 bump `contentRevision`**，且原先也不更新 `editorContent.content`（依赖仍挂载的 live Editor DOM）。

`DocumentEditor` 的 `setDocument` effect 只依赖 `documentId` / `contentRevision`，不依赖 `initialContent`——所以发布当下看起来正常。

但 `view === "settings"` 会卸载整棵文档壳；返回时用过期的 `editorContent` 重挂，就喂回发布前的 React 态。`onContentChange` 相对 live 编辑器常有滞后，更容易踩中。

## 方案

发布成功且可跳过 bump 时，仍把 `editorContent`（及分屏 secondary）**同步为 GET 到的 `doc.content`**，不 bump revision。live 实例不重载；卸载再挂载用的是已发布正文。

> **后续（2026-12-30）**：该同步触发了新问题——`<Editor content>` prop 变化导致 lobe
> 编辑器重新初始化、全量重解析，mermaid/markmap 展开态被收拢。已收窄：
> `serverMatchesPublished` 时不再同步 content，设置往返兜底交由卸载
> `onContentChange`。见 [publish-mermaid-collapse-editor-reinit-2026-12-30](./publish-mermaid-collapse-editor-reinit-2026-12-30.md)。

未发布的本地编辑走另一条：卸载时才把 live JSON 写回 `editorContent`。见 [settings-roundtrip-stale-editor-content-2026-12-07](./settings-roundtrip-stale-editor-content-2026-12-07.md)。挂载中不能 set `initialContent`。

## 定位

| 路径 | 符号 |
|------|------|
| `src/web/app/App.tsx` | `finalizeAfterPublish` |
| `src/web/app/DocumentEditor.tsx` | `setDocument` effect（deps 无 `editorSafeContent`） |
