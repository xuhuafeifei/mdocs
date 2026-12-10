import { describe, expect, it, vi } from "vitest";
import { createEmptySheetDocument, serializeSheetDocument, setSheetCell } from "@shared/sheetDocument";
import { publishSheetWholeChoice } from "./merge/sheet-whole-publish";

function makeSheet(withEdit: boolean): string {
  let doc = createEmptySheetDocument({ columnCount: 2, rowCount: 2 });
  const tab = doc.sheets[0]!;
  if (withEdit) {
    doc = {
      ...doc,
      sheets: [
        setSheetCell(tab, tab.rows[0]!.id, tab.columns[0]!.id, "用户刚改的值"),
      ],
    };
  }
  return serializeSheetDocument(doc);
}

describe("整表冲突「用我的」发布内容", () => {
  it("发布的是传入的当前内容（不是冲突快照）", async () => {
    const snapshot = makeSheet(false); // 冲突那一刻的快照
    const live = makeSheet(true); // 用户在编辑器里现在的表

    const updates: string[] = [];
    const updateDocument = vi.fn(async (_id: string, input: { content: string }) => {
      updates.push(input.content);
      return undefined;
    });
    const getDocument = vi.fn(async () => ({
      documentId: "d1",
      displayName: "表",
      content: live,
      headCommitId: "head-new",
      fileType: "sheet",
    })) as never;

    await publishSheetWholeChoice({
      documentId: "d1",
      displayName: "表",
      side: "local",
      localContent: live,
      localBaseCommitId: "head-old",
      getDocument,
      updateDocument,
    });

    expect(updates).toHaveLength(1);
    expect(updates[0]).toBe(live);
    expect(updates[0]).not.toBe(snapshot);
    expect(updates[0]).toContain("用户刚改的值");
  });
});
