# 图片下载 blob URL 在桌面/手机壳无效 + 在浏览器中打开

> 一句话：编辑器图片下载把 `blob:` 地址塞进 `<a download>` 并在 WebView 里立即 `revokeObjectURL`，WKWebView / Android WebView 都不走这条下载；改为同源资源带 `Content-Disposition: attachment` 的真实 HTTP 下载，并补「在浏览器中打开」。

## 现象

- 上传的图片 URL 是 `blob:http://<host>:4000/<uuid>`。
- macOS 桌面版点击图片下载无反应；Android 手机端点下载也无反应。
- 需要额外的「在浏览器中打开」能力。

## 根因

1. 编辑器图片插件 `downloadImage(src)` 用 `fetch(src) → blob → URL.createObjectURL → <a download>`，点击后立刻 `revokeObjectURL`：
   - Tauri/WKWebView 对 JS 创建的 blob 锚点下载不可靠，且立即 revoke 会把下载取消；
   - Android WebView 的 `DownloadListener` 无法把 `blob:` 交给 `DownloadManager`；
   - 桌面/Android 壳的附件判断只认 `/api/assets/` 非图片，图片被当作站内资源，也不走下载。
2. 图片上传走编辑器默认 `defaultUpload`（先生成 blob 再 `needRehost` 二次上传），文档图片短暂/异常时可能停留在 blob；AI 聊天附件预览也直接保存了 `URL.createObjectURL(file)`，并一直用 blob 渲染缩略图/预览。
3. 桌面/Android 壳没有把同源图片资源交给系统浏览器打开的分支；AI 附件 GET 需要访客 cookie，外部浏览器打不开。

## 方案

- **编辑器（fork.47 pnpm patch）**：
  - 同源 `/api/assets/` 图片下载改为跳转 `?download=1&name=...`，由宿主原生下载器处理；blob/data/外链保留 fallback，延长 revoke 到 60s。
  - 图片编辑浮层与选中态按钮新增「在浏览器中打开」。
- **服务端**：
  - `/api/assets/:id` 图片带 `name` 参数时返回 `attachment` + `octet-stream`，与 WKWebView/Android 下载回调对齐；
  - AI 附件增加短期 HMAC 签名分享地址（`/api/agent/attachments/share/:id?exp=&sig=`），下载同样支持 `name`。
- **前端**：
  - 文档图片上传直接走 `uploadAssetApi`，不再经历 blob 中转；
  - AI 附件移除 blob `previewUrl`，直接用 `/api/agent/attachments/:id`；预览弹层补「下载 / 在浏览器中打开」；
  - 新增 `mediaActions` 统一处理受控 HTTP 下载与浏览器打开。
- **桌面壳 / Android 壳**：
  - 带 `download=1` / `name` 的图片按附件下载；图片资源的新窗口请求交给系统浏览器；
  - 桌面菜单新增「在浏览器中打开」（当前页）。

## 涉及文件

| 路径 | 说明 |
|------|------|
| `patches/@fgbg__lobe-editor@1.0.0-fork.47.patch` | 编辑器下载 + 打开浏览器按钮 |
| `pnpm-workspace.yaml` / `pnpm-lock.yaml` | `patchedDependencies` |
| `src/server/modules/assets/asset-headers.ts` | 图片下载头 |
| `src/server/modules/agent/controller/agent-attachments.controller.ts` | 分享地址 + 下载头 |
| `src/server/modules/agent/core/attachments/share.ts` | 短期签名 |
| `src/web/app/DocumentEditor.tsx` | 图片上传直接走服务器 |
| `src/web/app/AgentChatPanel.tsx` | 移除 blob 预览；下载/浏览器打开 |
| `src/web/app/mediaActions.ts` | 下载/浏览器打开工具 |
| `desktop/src-tauri/src/{lib,url_util}.rs` | 下载分流 + 菜单 |
| `android/.../MainActivity.kt` | 下载分流 + 图片新窗口走系统浏览器 |

## 验证

- 上传图片后 img src 为 `/api/assets/...`，不再出现 `blob:`；
- 点击下载触发 `GET /api/assets/<id>?download=1&name=...`，响应含 `Content-Disposition: attachment`；
- 桌面/Android 点击「在浏览器中打开」走系统浏览器；
- 单测：`asset-headers.test.ts`、`mediaActions.test.ts`、`share.test.ts`。

## 补充：换浏览器看不到图片

- `blob:` 地址只存在于创建它的浏览器会话；上传完成前编辑器节点仍是临时 blob URL，
  此时发布/自动保存会把 blob 写进文档，服务器和别的浏览器都解析不了。
- 保存/发布/自动保存前现在会等待进行中的图片上传完成；序列化内容仍含 blob 媒体地址时
  拒绝写入草稿或发布（`hasBlobMediaUrl` + `useAutoSave.beforeSave`）。
- 线上旧包不包含本修复，已重新构建并部署到 ECS；已落库的 blob 图片无法恢复，需重新上传。
- 桌面 `.app` / Android APK 仍需重新打包后生效。
