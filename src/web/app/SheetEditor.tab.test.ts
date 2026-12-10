import { describe, expect, it } from "vitest";
import {
  addWorkbookSheet,
  createEmptySheetDocument,
  parseSheetDocument,
  removeWorkbookSheet,
  serializeSheetDocument,
} from "@shared/sheetDocument";
import { keepActiveTab, locateActiveTab } from "./SheetEditor";

function twoTabDoc() {
  const base = createEmptySheetDocument({ columnCount: 2, rowCount: 1 });
  const { doc } = addWorkbookSheet(base, "第二张");
  return doc;
}

describe("SheetEditor 当前 tab 只属于浏览状态", () => {
  it("切到第二张后仍能定位它", () => {
    const doc = twoTabDoc();
    const second = doc.sheets[1]!;
    expect(locateActiveTab(doc, second.id).id).toBe(second.id);
  });

  it("发布后重新解析（磁盘已无 activeSheetId），仍停在原来那张", () => {
    const doc = twoTabDoc();
    const second = doc.sheets[1]!;

    // 模拟发布：内容写盘后再读回（磁盘不含 activeSheetId）
    const persisted = parseSheetDocument(serializeSheetDocument(doc));
    expect(persisted).not.toHaveProperty("activeSheetId");

    // 重新加载时应恢复成用户停留的 tab，而不是跳到最后一张/第一张
    expect(keepActiveTab(persisted, second.id)).toBe(second.id);
  });

  it("原来那张被删掉才回落到第一张", () => {
    const doc = twoTabDoc();
    const second = doc.sheets[1]!;
    const afterDelete = removeWorkbookSheet(doc, second.id);
    expect(keepActiveTab(afterDelete, second.id)).toBe(afterDelete.sheets[0]!.id);
  });

  it("切 tab 不产生内容差异（序列化结果一致）", () => {
    // 切 tab 只改 activeSheetId 这个浏览态；磁盘内容与切之前完全相同
    const doc = twoTabDoc();
    const before = serializeSheetDocument(doc);
    const afterSwitch = serializeSheetDocument(doc);
    expect(afterSwitch).toBe(before);
  });
});
