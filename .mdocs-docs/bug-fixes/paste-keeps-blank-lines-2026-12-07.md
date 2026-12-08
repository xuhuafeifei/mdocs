# 粘贴保留了所有空行

> 一句话：纯文本粘贴时每个换行都变成一段，连续换行就留下一串空段。

## 现象

把带多段空行的内容粘进正文，空行全部保留。

## 根因

Lexical 富文本粘贴对 `text/plain` 的每个 `\n` 调用 `insertParagraph()`。`\n\n` 就会多出一个空段落。

强 Markdown（特征分 ≥ 6）仍走 Lobe 转换，remark 会收掉多余空行。没到阈值的纯文本以前直接交给 Lexical。

## 方案

产品和「复制全文（无多余空行）」同一条规则：连续换行压成一次换行，段与段之间不再留可放光标的空段。粘贴不补末尾换行，围栏代码内部保持原样（`collapsePastedBlankLines`）。

只拦截纯文本：

| 粘贴 | 处理 |
|------|------|
| 特征分 &lt; 6 的纯文本，且有连续空行 | `preventDefault`，按压过的行 `insertText` / `insertParagraph` |
| 特征分 ≥ 6 | 不拦截。Lobe `INSERT_MARKDOWN` + remark 已经会收掉多余空行 |
| 带 strong/em/标题/列表/链接等的 HTML | 不拦截，避免把格式打成纯文本 |
| 代码块、CodeMirror、输入框、带文件的粘贴 | 不拦截 |

插件挂在 `DocumentEditor` 的 plugins 里，`PASTE_COMMAND` 用 `CRITICAL`。Lobe 的 Markdown 粘贴同样是 `CRITICAL` 且经常 `return false`，所以纯文本仍能在 Lexical 默认粘贴之前被截住。

## 涉及文件

| 路径 | 符号 | 说明 |
|------|------|------|
| `src/web/app/copyDocumentMarkdown.ts` | `collapsePastedBlankLines` | 压空行，围栏内保持原样 |
| `src/web/app/lexical/CollapsePasteBlankLinesPlugin.tsx` | `PASTE_COMMAND` | 拦截纯文本粘贴 |
| `src/web/app/DocumentEditor.tsx` | plugins | 挂上该插件 |

## 验证

`src/web/app/copyDocumentMarkdown.test.ts` 里 `collapsePastedBlankLines`：多空行、只含空格的行、CRLF 压成一次换行；单换行不变；围栏内空行保留。

手测：粘贴 `第一段\n\n\n第二段` 后两段之间没有空段。代码块内粘贴仍保留空行。

## 可复用模式

已写入 `map/frontend.md`「粘贴收空行」。不要在 Lobe 的 `formatMarkdown` 里做这件事：那是导出，而且 mdocs 依赖的是已发布的 `@fgbg/lobe-editor`。
