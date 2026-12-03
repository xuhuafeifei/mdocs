/**
 * 创建/重命名用文件名规范化（一种能力 = 本文件）。
 * 共有：去路径、非法字符、空名兜底；按 fileType 决定后缀。
 */
import { FILE_TYPE } from "../../../shared/file-types.js";

const KNOWN_EXTS = [".md", ".html", ".sheet", ".job"] as const;

/** 各类型默认后缀（含点） */
const EXT_BY_FILE_TYPE: Record<string, string> = {
  [FILE_TYPE.DOCUMENT]: ".md",
  [FILE_TYPE.FOLDER_DESC]: ".md",
  [FILE_TYPE.HTML]: ".html",
  [FILE_TYPE.SHEET]: ".sheet",
  [FILE_TYPE.JOB]: ".job",
};

function defaultExt(fileType?: string): string {
  if (fileType && EXT_BY_FILE_TYPE[fileType]) return EXT_BY_FILE_TYPE[fileType];
  return ".md";
}

/** 只留文件名段，替换非法字符 */
function sanitizeBaseName(fileName: string): string {
  let normalized = fileName.trim();
  normalized = normalized.split(/[\\/]/).pop() || "untitled";
  normalized = normalized.replace(/[^\w\u4e00-\u9fa5\-_.]/g, "_");
  return normalized;
}

function hasKnownExt(name: string): boolean {
  const lower = name.toLowerCase();
  return KNOWN_EXTS.some((ext) => lower.endsWith(ext));
}

function isExtOnlyName(name: string): boolean {
  const lower = name.toLowerCase();
  return (KNOWN_EXTS as readonly string[]).includes(lower);
}

/**
 * 规范化存储用文件名：合法基名 + 类型对应后缀。
 * 已带 .md/.html/.sheet/.job 时不强制改后缀（与现网一致）。
 */
export function normalizeFileNameForStorage(
  fileName: string,
  fileType?: string,
): string {
  const ext = defaultExt(fileType);
  let normalized = sanitizeBaseName(fileName);

  if (!hasKnownExt(normalized)) {
    normalized += ext;
  }

  if (isExtOnlyName(normalized)) {
    normalized = "untitled" + ext;
  }

  return normalized;
}
