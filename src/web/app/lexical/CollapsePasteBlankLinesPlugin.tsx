import { useLexicalEditor } from "@lobehub/editor";
import {
  $getSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_CRITICAL,
  PASTE_COMMAND,
} from "lexical";
import { collapsePastedBlankLines } from "../copyDocumentMarkdown";

/** 与 Lobe MarkdownPlugin 的强特征阈值对齐：达到后交给它转换，remark 会收掉多余空行。 */
function markdownPasteScore(text: string): number {
  let score = 0;
  if (/^#{1,6}\s+\S+/m.test(text)) score += 3;
  if (/(\*\*|__)[\s\S]+?\1/.test(text)) score += 2;
  if (/`[^`]+`/.test(text)) score += 2;
  if (/^```[\w+-]*\s*$/m.test(text) && /^```\s*$/m.test(text)) score += 4;
  if (/^[*+-]\s+\S+/m.test(text)) score += 2;
  if (/^\d+\.\s+\S+/m.test(text)) score += 2;
  if (/^>\s+\S+/m.test(text)) score += 2;
  if (/^[*_-]{3,}\s*$/m.test(text)) score += 2;
  return score;
}

function isRichHtml(html: string): boolean {
  if (!html) return false;
  if (/data-vscode|vscode-/i.test(html)) return false;
  return /<(strong|em|b|i|h[1-6]|ul|ol|table|img|blockquote|pre|a)\b/i.test(html);
}

function pasteTargetSkipsCollapse(event: ClipboardEvent): boolean {
  const target = event.target;
  const el =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;
  return Boolean(
    el?.closest("textarea, input, select, .cm-editor, .cm-content, .CodeMirror"),
  );
}

/**
 * 纯文本粘贴时，Lexical 把每一个换行都做成新段落，连续换行就变成一串空段。
 * 这里把多余空行压成一次换行再插入。代码块、富文本 HTML、强 Markdown 不拦截。
 */
export function CollapsePasteBlankLinesPlugin() {
  useLexicalEditor((lexical) => {
    return lexical.registerCommand(
      PASTE_COMMAND,
      (event) => {
        if (!(event instanceof ClipboardEvent) || pasteTargetSkipsCollapse(event)) return false;
        const data = event.clipboardData;
        if (!data || (data.files?.length ?? 0) > 0) return false;

        const raw = data.getData("text/plain");
        if (!raw || isRichHtml(data.getData("text/html"))) return false;

        let inCode = false;
        lexical.getEditorState().read(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return;
          let node = selection.anchor.getNode();
          while (node) {
            if (node.getType() === "code") {
              inCode = true;
              return;
            }
            const parent = node.getParent();
            if (!parent) return;
            node = parent;
          }
        });
        if (inCode) return false;

        const normalized = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
        const collapsed = collapsePastedBlankLines(raw);
        if (collapsed === normalized || markdownPasteScore(normalized) >= 6) return false;

        event.preventDefault();
        lexical.update(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return;
          const lines = collapsed.split("\n");
          if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
          selection.insertText(lines[0] ?? "");
          for (let i = 1; i < lines.length; i += 1) {
            const line = lines[i];
            const current = $getSelection();
            if (!$isRangeSelection(current)) return;
            current.insertParagraph();
            if (!line) continue;
            const next = $getSelection();
            if ($isRangeSelection(next)) next.insertText(line);
          }
        });
        return true;
      },
      COMMAND_PRIORITY_CRITICAL,
    );
  }, []);

  return null;
}

CollapsePasteBlankLinesPlugin.displayName = "CollapsePasteBlankLinesPlugin";
