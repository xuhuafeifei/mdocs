/**
 * 正文形态互转（不写库）：markdown ↔ Lexical。
 * 供 POST /api/documents/convert 与前端 merge / 版本历史使用。
 */
import { DocumentError } from "../../access/access-control.js";
import { lexicalJsonToMarkdown } from "./lexical-to-markdown.js";
import { markdownToLexicalJson } from "./markdown-to-lexical.js";

export function convertDocumentContent(params: {
  content: string;
  from: "markdown" | "lexical";
  to: "markdown" | "lexical";
}): string {
  if (params.from === params.to) return params.content;
  if (params.from === "markdown" && params.to === "lexical") {
    return markdownToLexicalJson(params.content);
  }
  if (params.from === "lexical" && params.to === "markdown") {
    return lexicalJsonToMarkdown(params.content);
  }
  throw new DocumentError("BAD_REQUEST", "unsupported conversion", 400);
}
