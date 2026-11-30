/**
 * 写前规范化能力（一种能力 = 本文件）。
 * 每种文件类型一个函数；不需要转换的为空实现（原样返回）。
 * 对外只暴露 normalizeContentForWrite(fileType, …)。
 */
import { DocumentError } from "../access/access-control.js";
import { markdownToLexicalJson } from "../documents/utils/markdown-to-lexical.js";
import { ensureJobFileContent } from "../jobs/job-file.js";
import {
  createEmptySheetDocument,
  serializeSheetDocument,
} from "../../../shared/sheetDocument.js";
import { FILE_TYPE } from "../../../shared/file-types.js";

export type WriteContentFormat = "markdown" | "lexical";

export type NormalizeWriteContext = {
  documentId?: string;
};

type NormalizeFn = (
  content: string,
  contentFormat?: WriteContentFormat,
  ctx?: NormalizeWriteContext,
) => string;

function rejectMarkdownIfPresent(
  content: string,
  contentFormat?: WriteContentFormat,
): string {
  if (contentFormat === "markdown") {
    throw new DocumentError(
      "BAD_REQUEST",
      "raw 文档不支持 contentFormat=markdown",
      400,
    );
  }
  return content;
}

/** md */
function normalizeMd(
  content: string,
  contentFormat?: WriteContentFormat,
): string {
  return contentFormat === "markdown" ? markdownToLexicalJson(content) : content;
}

/** folder_desc：与 md 相同 */
function normalizeFolderDesc(
  content: string,
  contentFormat?: WriteContentFormat,
): string {
  return normalizeMd(content, contentFormat);
}

/** html */
function normalizeHtml(
  content: string,
  contentFormat?: WriteContentFormat,
): string {
  return rejectMarkdownIfPresent(content, contentFormat);
}

/** sheet：空 → 默认空表 */
function normalizeSheet(
  content: string,
  contentFormat?: WriteContentFormat,
): string {
  rejectMarkdownIfPresent(content, contentFormat);
  if (!(content?.trim())) {
    return serializeSheetDocument(createEmptySheetDocument());
  }
  return content;
}

/** job：空/坏 JSON → 默认壳；有正文则强制 jobId = documentId */
function normalizeJob(
  content: string,
  contentFormat?: WriteContentFormat,
  ctx?: NormalizeWriteContext,
): string {
  rejectMarkdownIfPresent(content, contentFormat);
  const jobId = ctx?.documentId?.trim();
  if (!jobId) {
    throw new DocumentError(
      "BAD_REQUEST",
      "job 写前规范化需要 documentId",
      400,
    );
  }
  return ensureJobFileContent(content, jobId);
}

/** dir：空实现 */
function normalizeDir(content: string): string {
  return content;
}

/** graph_file：空实现 */
function normalizeGraphFile(content: string): string {
  return content;
}

/** graph_dir：空实现 */
function normalizeGraphDir(content: string): string {
  return content;
}

const BY_FILE_TYPE: Record<string, NormalizeFn> = {
  [FILE_TYPE.DOCUMENT]: normalizeMd,
  [FILE_TYPE.FOLDER_DESC]: normalizeFolderDesc,
  [FILE_TYPE.HTML]: normalizeHtml,
  [FILE_TYPE.SHEET]: normalizeSheet,
  [FILE_TYPE.JOB]: normalizeJob,
  [FILE_TYPE.FOLDER]: normalizeDir,
  [FILE_TYPE.GRAPH_FILE]: normalizeGraphFile,
  [FILE_TYPE.GRAPH_DIR]: normalizeGraphDir,
};

/** 写前唯一入口：按 fileType 分发到本文件内各类型函数 */
export function normalizeContentForWrite(
  fileType: string,
  content: string,
  contentFormat?: WriteContentFormat,
  ctx?: NormalizeWriteContext,
): string {
  const impl = BY_FILE_TYPE[fileType];
  if (!impl) {
    throw new DocumentError(
      "BAD_REQUEST",
      `未知文件类型，无法规范化正文: ${fileType}`,
      400,
    );
  }
  return impl(content, contentFormat, ctx);
}
