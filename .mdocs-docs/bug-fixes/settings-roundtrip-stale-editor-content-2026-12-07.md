# 改完正文进设置再回来显示旧内容

> 一句话：编辑器卸载前没把 live 正文写回 `editorContent`，设置往返重挂时喂的是打开文档时的那份。

## 现象

修改正文后进入设置，再返回文档，编辑器显示修改前的内容。

## 根因

`view === "settings"` 会卸载整棵文档壳。返回时 `DocumentEditor` 只用 App 里的 `editorContent` 做 `setDocument`。

Markdown 编辑器没有把 live JSON 回写到这份 state（`onInit` 依赖 `initialContent`，挂载中更新会再 `setDocument` 并跳动视口）。发布路径在 `finalizeAfterPublish` 里补过一次同步，普通编辑没有。

## 方案

重挂只认 `editorContent`。IndexedDB 草稿不会在「设置 → 返回」时被读回来（那条路不走 `openDocument`）。所以卸载前必须把 live JSON 写进这份 state。

挂载期间不能 `setEditorContent`。`ReactEditor` 的 effect 依赖 `onInit`；`handleInit` 又依赖 `initialContent`。state 一变，effect 会再跑 `onInit` → `setDocument`，视口跳动。发布路径因此只在 `finalizeAfterPublish` 里同步、且不 bump `contentRevision`（见 [publish-then-settings-stale-editorContent-2026-11-20](./publish-then-settings-stale-editorContent-2026-11-20.md)）。普通编辑没有那一次同步。

做法：

1. 文本真的变了，`onLiveJson` 只把 JSON 放进 `liveJsonRef`，不 setState。
2. `saveDraft`（进设置前的 `guardNavigate` 会调它）即使不算 dirty，也先刷新这个 ref。
3. 编辑器卸载时才 `onContentChange`。App 用当时的 `documentId` 对上才写入，避免切文档时把旧稿盖进新文档。
4. 空 root 不交回。

分屏下栏走同一条 `onContentChange`。

## 涉及文件

| 路径 | 符号 | 说明 |
|------|------|------|
| `src/web/app/hooks/useAutoSave.ts` | `onLiveJson` | 文本变化时交出 JSON，不 setState |
| `src/web/app/DocumentEditor.tsx` | 卸载 effect | 把 ref 交回 App |
| `src/web/app/App.tsx` | `onContentChange` | 仅当 `documentId` 仍匹配时更新 |
| `src/web/app/EditorPaneHost.tsx` | `DocumentEditor` | 把 `onContentChange` 传进 Markdown 编辑器 |

## 验证

改一段正文 → 设置 → 返回，正文仍是刚改的内容。未编辑就进出设置，`editorContent` 字符串不变（live JSON 与已加载的相同则跳过写入）。

## 可复用模式

已写入 `map/frontend.md`「设置往返 · editorContent」。不要在 Markdown 编辑器还挂着的时候用 live JSON 去 set `initialContent`。
