# bug-fixes

事后修复记录（现象 / 根因 / 方案）。不走设计门控。

可复用模式请另抽到 [`../map/`](../map/)。

| 文件 | 一句话 |
|------|--------|
| [login-state-invalidation-2026-05-09](./login-state-invalidation-2026-05-09.md) | 刷新后登录态失效 |
| [layout-editor-right-blank-2026-05-10](./layout-editor-right-blank-2026-05-10.md) | 主界面右侧空白 |
| [open-document-race-condition-2026-05-10](./open-document-race-condition-2026-05-10.md) | 快切文档内容与 URL 不一致 |
| [comments-panel-performance-2026-05-10](./comments-panel-performance-2026-05-10.md) | 评论列表 O(n*m) |
| [handle-init-duplicate-parse-2026-05-10](./handle-init-duplicate-parse-2026-05-10.md) | handleInit 重复 JSON.parse |
| [editor-memory-leak-2026-05-11](./editor-memory-leak-2026-05-11.md) | Lexical 实例内存泄漏 |
| [react-strictmode-editor-lifecycle-2026-05-11](./react-strictmode-editor-lifecycle-2026-05-11.md) | StrictMode destroy 报错 |
| [async-unmount-guard-pattern-2026-05-11](./async-unmount-guard-pattern-2026-05-11.md) | 异步卸载保护模式 |
| [browser-resource-cleanup-2026-05-11](./browser-resource-cleanup-2026-05-11.md) | 浏览器资源泄漏清理 |
| [meta2d-preview-misalignment-2026-05-11](./meta2d-preview-misalignment-2026-05-11.md) | Meta2d 预览错位 |
| [editor-scroll-bottom-padding-2026-05-11](./editor-scroll-bottom-padding-2026-05-11.md) | 编辑器底部滚动留白 |
| [colorpicker-value-snaps-to-black-2026-05-11](./colorpicker-value-snaps-to-black-2026-05-11.md) | 取色器跳黑 |
| [block-image-cursor-issue-2026-05-12](./block-image-cursor-issue-2026-05-12.md) | 块级图片光标问题 |
| [graph-task-id-dir-vs-folder-mismatch-2026-08-29](./graph-task-id-dir-vs-folder-mismatch-2026-08-29.md) | 图谱任务 ID dir/folder 拼错致 not_found |
| [table-paste-scroll-to-bottom-2026-09-02](./table-paste-scroll-to-bottom-2026-09-02.md) | 表格粘贴后滚到底 |
| [pull-sync-silent-noop-with-draft-2026-09-05](./pull-sync-silent-noop-with-draft-2026-09-05.md) | 有草稿时拉取更新静默无反应 |
| [sidebar-tree-scroll-header-footer-2026-09-10](./sidebar-tree-scroll-header-footer-2026-09-10.md) | 左侧树整栏滚动，头尾未固定 |
| [overwrite-html-markdown-rejected-2026-09-11](./overwrite-html-markdown-rejected-2026-09-11.md) | Ask 覆写 html 误传 markdown 被 400 |
| [graph-missing-import-blank-screen-2026-09-13](./graph-missing-import-blank-screen-2026-09-13.md) | 图谱页漏 import 致编译失败，永远「加载中」且无 network |
| [ai-write-confirm-desktop-2026-09-19](./ai-write-confirm-desktop-2026-09-19.md) | 桌面端帮写完成/取消被 window.confirm 吞掉 |
| [mobile-sheet-toolbar-covered-2026-10-14](./mobile-sheet-toolbar-covered-2026-10-14.md) | 窄屏 sheet 加行/加列被 DocChrome 浮层盖住 |
| [mobile-doc-search-ui-2026-10-14](./mobile-doc-search-ui-2026-10-14.md) | 手机搜索输入被挤没；模式改 MiniSelect；取消全屏 |
| [mobile-nav-push-vs-table-swipe-2026-10-14](./mobile-nav-push-vs-table-swipe-2026-10-14.md) | 窄屏目录 push；表先滚；收拢压缝；首滑要先点一下 |
| [comments-slot-and-docchrome-tooltip-2026-10-27](./comments-slot-and-docchrome-tooltip-2026-10-27.md) | 评论须挂 with-comments；顶栏 overflow 裁 CSS tooltip→portal |
| [vite-mermaid-cjs-dep-blank-screen-2026-10-28](./vite-mermaid-cjs-dep-blank-screen-2026-10-28.md) | mermaid 被 exclude 后其 CJS 依赖裸发→白屏，永远「加载中」 |
| [lobehub-ui-deep-import-named-export-2026-10-28](./lobehub-ui-deep-import-named-export-2026-10-28.md) | `@lobehub/ui/es/*` 只有 default，写成具名导入→白屏，症状与上一条相同 |
| [overwrite-all-false-diff-hunks-2026-10-28](./overwrite-all-false-diff-hunks-2026-10-28.md) | overwrite_all 假 Diff + 红绿贴紧；比较放宽不强制同源 JSON（fork.35） |
| [quote-md-export-clears-lines-2026-11-08](./quote-md-export-clears-lines-2026-11-08.md) | 多段引用导出 MD 只给首行加 `>`，往返像清空（fork.40） |
| [batch-diff-full-doc-false-hunks-2026-11-06](./batch-diff-full-doc-false-hunks-2026-11-06.md) | batch_update_slots 整篇 MD 往返导致全文假 Diff（fork.39） |
| [batch-slot-ranges-surgical-hunks-2026-11-20](./batch-slot-ranges-surgical-hunks-2026-11-20.md) | batch 仍整篇 LCS + toJSON/export 双源假 Diff；改为区间外科手术 hunk（fork.45） |
| [git-clone-tty-auth-hang-2026-11-02](./git-clone-tty-auth-hang-2026-11-02.md) | git_clone 向 tty 要 Username 卡死；禁交互 + 进程组 SIGKILL |
| [member-picker-scroll-mobile-2026-11-03](./member-picker-scroll-mobile-2026-11-03.md) | 成员弹窗不滚动 + 手机被 transform 带偏；portal + minmax(0,1fr) + 上下分 |
| [publish-then-settings-stale-editorContent-2026-11-20](./publish-then-settings-stale-editorContent-2026-11-20.md) | 发布后进设置再回，正文回到发布前 |
| [settings-roundtrip-stale-editor-content-2026-12-07](./settings-roundtrip-stale-editor-content-2026-12-07.md) | 改完正文进设置再回，显示打开时的旧正文 |
| [paste-keeps-blank-lines-2026-12-07](./paste-keeps-blank-lines-2026-12-07.md) | 粘贴多换行时多余空行全部保留 |
| [doc-scroll-restore-bottom-and-settings-2026-11-20](./doc-scroll-restore-bottom-and-settings-2026-11-20.md) | 打开文档默认置底；进出设置丢滚动 |
| [pull-merge-diff-hunk-blank-screen-2026-11-04](./pull-merge-diff-hunk-blank-screen-2026-11-04.md) | Diff/Keep All 后拉取进合并，桥遇 diff-hunk 抛错→整页「mdocs 加载中」 |
| [image-download-blob-webview-2026-12-30](./image-download-blob-webview-2026-12-30.md) | 图片 blob 下载在桌面/手机壳无效；改 HTTP 下载并加在浏览器中打开 |
| [publish-mermaid-collapse-editor-reinit-2026-12-30](./publish-mermaid-collapse-editor-reinit-2026-12-30.md) | 发布收拢 mermaid/markmap 展开态；Editor content prop 变化触发重初始化 |
