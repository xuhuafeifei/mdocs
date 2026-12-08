import { describe, expect, it } from "vitest";
import { DocumentError } from "../access/access-control.js";
import { FILE_TYPE } from "../../../shared/file-types.js";
import {
  assertFileTypeMovableForMove,
  assertFileTypeMovableForRename,
} from "./assert-movable.js";

describe("assertFileTypeMovable", () => {
  it("allows movable types", () => {
    expect(() => assertFileTypeMovableForMove(FILE_TYPE.DOCUMENT)).not.toThrow();
    expect(() => assertFileTypeMovableForRename(FILE_TYPE.HTML)).not.toThrow();
    expect(() => assertFileTypeMovableForMove(FILE_TYPE.JOB)).not.toThrow();
  });

  it("rejects non-movable with fixed messages", () => {
    try {
      assertFileTypeMovableForMove(FILE_TYPE.FOLDER);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DocumentError);
      expect((e as DocumentError).code).toBe("INVALID_TYPE");
      expect((e as DocumentError).message).toBe("该类型文件不支持移动");
    }
    try {
      assertFileTypeMovableForRename(FILE_TYPE.FOLDER_DESC);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DocumentError);
      expect((e as DocumentError).message).toBe("该类型文件不支持重命名");
    }
  });
});
