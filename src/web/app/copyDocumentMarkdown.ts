/**
 * 文档「复制全文」：标准 MD 仍走 Lobe getDocument("markdown")；
 * 紧凑版在 mdocs 侧清掉段间空行（\n\n… → \n），不改 Lobe 导出。
 */

/** 去掉多余空行：连续换行压成单个 \n（段与段之间不再空一行） */
export function stripExcessBlankLinesFromMarkdown(md: string): string {
  return md.replace(/\r\n/g, "\n").replace(/\n{2,}/g, "\n").replace(/\n+$/g, "\n");
}

/**
 * 粘贴：连续空行（含只含空格的行）压成一次换行。
 * 围栏代码内部保持原样。不补末尾换行。
 */
export function collapsePastedBlankLines(text: string): string {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const parts = normalized.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part, index) =>
      index % 2 === 1 ? part : part.replace(/(?:\n[ \t]*){2,}/g, "\n"),
    )
    .join("");
}
