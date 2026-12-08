import { describe, expect, it } from "vitest";
import {
  collapsePastedBlankLines,
  stripExcessBlankLinesFromMarkdown,
} from "./copyDocumentMarkdown";

describe("stripExcessBlankLinesFromMarkdown", () => {
  it("collapses paragraph blank lines to single newlines", () => {
    const md = "第一段\n\n第二段\n\n\n第三段\n";
    expect(stripExcessBlankLinesFromMarkdown(md)).toBe("第一段\n第二段\n第三段\n");
  });

  it("normalizes CRLF", () => {
    expect(stripExcessBlankLinesFromMarkdown("a\r\n\r\nb\r\n")).toBe("a\nb\n");
  });
});

describe("collapsePastedBlankLines", () => {
  it("collapses extra blank lines but keeps single newlines", () => {
    expect(collapsePastedBlankLines("第一段\n\n第二段\n\n\n第三段")).toBe(
      "第一段\n第二段\n第三段",
    );
  });

  it("collapses whitespace-only lines and CRLF", () => {
    expect(collapsePastedBlankLines("a\r\n \r\n\r\nb")).toBe("a\nb");
  });

  it("leaves a single newline and fenced code blank lines alone", () => {
    expect(collapsePastedBlankLines("a\nb")).toBe("a\nb");
    expect(collapsePastedBlankLines("```\nline\n\n\nline2\n```\n\n\nafter")).toBe(
      "```\nline\n\n\nline2\n```\nafter",
    );
  });
});
