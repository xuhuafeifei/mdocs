import { lexicalJsonToMarkdown } from "./src/server/modules/documents/lexical-to-markdown";
import { extractPlainTextFromLexical } from "./src/server/modules/documents/lexical-text";

const text = (t: string) => ({ type: "text", text: t, version: 1, detail: 0, format: 0, mode: "normal", style: "" });

// 与 Lobe「> 快捷键」产出的形状一致：text 直接挂 quote
const shortcutQuote = {
  root: {
    type: "root", version: 1, direction: "ltr", format: "", indent: 0,
    children: [{
      type: "quote", version: 1, direction: "ltr", format: "", indent: 0,
      children: [text("快捷键写的引用")],
    }],
  },
};

console.log("md  :", JSON.stringify(lexicalJsonToMarkdown(JSON.stringify(shortcutQuote))));
console.log("text:", JSON.stringify(extractPlainTextFromLexical(JSON.stringify(shortcutQuote))));
