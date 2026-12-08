/**
 * 可移动性断言（一种能力 = 本文件）。
 * 读 policy.movable；不可移动则直接抛 DocumentError。
 */
import { DocumentError } from "../access/access-control.js";
import { getPolicy } from "../../../shared/file-type-policy.js";

function assertMovable(fileType: string, message: string): void {
  if (!getPolicy(fileType as any).movable) {
    throw new DocumentError("INVALID_TYPE", message, 400);
  }
}

/** move：不可移动 → INVALID_TYPE 400 */
export function assertFileTypeMovableForMove(fileType: string): void {
  assertMovable(fileType, "该类型文件不支持移动");
}

/** rename：不可移动 → INVALID_TYPE 400 */
export function assertFileTypeMovableForRename(fileType: string): void {
  assertMovable(fileType, "该类型文件不支持重命名");
}
