import { describe, expect, it } from "vitest";
import { FILE_TYPE } from "../../../shared/file-types.js";
import { normalizeFileNameForStorage } from "./normalize-file-name.js";

describe("normalizeFileNameForStorage", () => {
  it("去路径与非法字符，md 默认 .md", () => {
    expect(normalizeFileNameForStorage("a/b/你好*.md", FILE_TYPE.DOCUMENT)).toBe(
      "你好_.md",
    );
  });

  it("按类型补后缀", () => {
    expect(normalizeFileNameForStorage("report", FILE_TYPE.HTML)).toBe(
      "report.html",
    );
    expect(normalizeFileNameForStorage("grid", FILE_TYPE.SHEET)).toBe(
      "grid.sheet",
    );
    expect(normalizeFileNameForStorage("cron", FILE_TYPE.JOB)).toBe("cron.job");
  });

  it("已有已知后缀不强制改", () => {
    expect(normalizeFileNameForStorage("x.html", FILE_TYPE.DOCUMENT)).toBe(
      "x.html",
    );
  });

  it("仅后缀名 → untitled+类型后缀", () => {
    expect(normalizeFileNameForStorage(".job", FILE_TYPE.JOB)).toBe(
      "untitled.job",
    );
  });
});
