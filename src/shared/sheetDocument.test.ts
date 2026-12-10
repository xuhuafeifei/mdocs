import { describe, expect, it } from "vitest";
import {
  addSheetColumn,
  addSheetRow,
  addWorkbookSheet,
  collectSheetCellStyles,
  createEmptySheetDocument,
  getCellStyle,
  getCellValue,
  insertSheetRows,
  isCoveredCell,
  mergeSheetCells,
  overwriteSheetTab,
  parseSheetDocument,
  removeSheetColumns,
  removeSheetRows,
  removeWorkbookSheet,
  resolveSheetColumn,
  resolveSheetTab,
  serializeSheetDocument,
  setSheetCell,
  setSheetCellStyle,
  setSheetCells,
  unmergeSheetCells,
  updateSheetRow,
  upsertSheetRow,
} from "./sheetDocument.js";

describe("sheetDocument workbook", () => {
  it("round-trips empty workbook", () => {
    const doc = createEmptySheetDocument({ columnCount: 2, rowCount: 1 });
    expect(doc.sheets).toHaveLength(1);
    const again = parseSheetDocument(serializeSheetDocument(doc));
    expect(again.sheets).toHaveLength(1);
    expect(again.sheets[0]!.columns).toHaveLength(2);
    expect(again.sheets[0]!.rows).toHaveLength(1);
  });

  it("migrates v1 flat json", () => {
    const v1 = {
      version: 1,
      columns: [{ id: "c1", name: "A" }],
      rows: [{ id: "r1", cells: { c1: "x" } }],
    };
    const doc = parseSheetDocument(JSON.stringify(v1));
    expect(doc.version).toBe(2);
    expect(doc.sheets).toHaveLength(1);
    expect(getCellValue(doc.sheets[0]!.rows[0]!.cells.c1)).toBe("x");
  });

  it("adds and removes workbook sheets", () => {
    let doc = createEmptySheetDocument({ columnCount: 1, rowCount: 0 });
    const added = addWorkbookSheet(doc, "欲望");
    doc = added.doc;
    expect(doc.sheets).toHaveLength(2);
    expect(resolveSheetTab(doc, "欲望")?.id).toBe(added.tab.id);
    doc = removeWorkbookSheet(doc, added.tab.id);
    expect(doc.sheets).toHaveLength(1);
    expect(() => removeWorkbookSheet(doc, doc.sheets[0]!.id)).toThrow(/last sheet/);
  });

  it("patches cells and upserts rows on active tab", () => {
    let doc = createEmptySheetDocument({ columnCount: 2, rowCount: 1 });
    let tab = doc.sheets[0]!;
    const col = tab.columns[0]!;
    const rowId = tab.rows[0]!.id;
    expect(resolveSheetColumn(tab, col.name)?.id).toBe(col.id);
    const { tab: next, applied, errors } = setSheetCells(tab, [
      { rowId, column: col.name, value: "x" },
    ]);
    expect(applied).toBe(1);
    expect(errors).toEqual([]);
    tab = next;
    const up = upsertSheetRow(tab, { [col.name]: "y" });
    expect(up.created).toBe(true);
    const delRows = removeSheetRows(up.tab, [up.row.id]);
    expect(delRows.removed).toEqual([up.row.id]);
    const delCol = removeSheetColumns(delRows.tab, [delRows.tab.columns[1]!.name]);
    expect(delCol.tab.columns).toHaveLength(1);
  });

  it("grid helpers add row/column", () => {
    let tab = createEmptySheetDocument({ columnCount: 1, rowCount: 0 }).sheets[0]!;
    tab = addSheetRow(tab);
    tab = addSheetColumn(tab, "备注");
    expect(tab.columns).toHaveLength(2);
    tab = setSheetCell(tab, tab.rows[0]!.id, tab.columns[0]!.id, "hello");
    expect(getCellValue(tab.rows[0]!.cells[tab.columns[0]!.id])).toBe("hello");
  });

  it("falls back on invalid json", () => {
    const doc = parseSheetDocument("not-json");
    expect(doc.sheets[0]!.columns.length).toBeGreaterThan(0);
  });

  it("insertSheetRows appends and rejects unknown columns", () => {
    const tab = createEmptySheetDocument({ columnCount: 2, rowCount: 1 }).sheets[0]!;
    const col = tab.columns[0]!;
    const before = tab.rows.length;
    const inserted = insertSheetRows(tab, [
      { [col.name]: "a" },
      { [col.name]: "b" },
    ]);
    expect(inserted.inserted).toBe(2);
    expect(inserted.atIndex).toBe(before);
    expect(inserted.rowIds).toHaveLength(2);
    expect(inserted.tab.rows).toHaveLength(before + 2);
    expect(() => insertSheetRows(tab, [{ 不存在: "x" }])).toThrow(/unknown column/);
  });

  it("insertSheetRows afterRowId and updateSheetRow", () => {
    let tab = createEmptySheetDocument({ columnCount: 1, rowCount: 3 }).sheets[0]!;
    const col = tab.columns[0]!;
    const [r0, r1, r2] = tab.rows;
    tab = setSheetCell(tab, r0!.id, col.id, "A");
    tab = setSheetCell(tab, r1!.id, col.id, "B");
    tab = setSheetCell(tab, r2!.id, col.id, "C");

    const after = insertSheetRows(tab, [{ [col.name]: "Z" }], {
      afterRowId: r0!.id,
    });
    expect(after.atIndex).toBe(1);
    expect(
      after.tab.rows.map((r) => getCellValue(r.cells[col.id])),
    ).toEqual(["A", "Z", "B", "C"]);

    const updated = updateSheetRow(tab, r1!.id, { [col.name]: "BB" });
    expect(getCellValue(updated.row.cells[col.id])).toBe("BB");
    expect(() => updateSheetRow(tab, "missing", { [col.name]: "x" })).toThrow(
      /row not found/,
    );
  });

  it("overwriteSheetTab replaces columns and rows, keeps sheet id", () => {
    const other = addWorkbookSheet(
      createEmptySheetDocument({ columnCount: 1, rowCount: 2 }),
      "第二页",
    );
    const tab = other.doc.sheets[0]!;
    const sheetId = tab.id;
    const next = overwriteSheetTab(tab, {
      columns: ["姓名", "金额"],
      rows: [
        ["张三", "10"],
        ["李四", "20"],
        ["王五"],
      ],
    });
    expect(next.id).toBe(sheetId);
    expect(next.columns.map((c) => c.name)).toEqual(["姓名", "金额"]);
    expect(next.rows).toHaveLength(3);
    expect(getCellValue(next.rows[2]!.cells[next.columns[1]!.id])).toBe("");
    expect(() =>
      overwriteSheetTab(tab, { columns: ["A", "A"], rows: [] }),
    ).toThrow(/duplicate column/);
    expect(() =>
      overwriteSheetTab(tab, { columns: ["A"], rows: [["1", "2"]] }),
    ).toThrow(/too many cells/);
  });

  it("parses styled cells and compact-serializes plain values", () => {
    const raw = {
      version: 2,
      activeSheetId: "s1",
      sheets: [
        {
          id: "s1",
          name: "Sheet1",
          columns: [
            { id: "c1", name: "A" },
            { id: "c2", name: "B" },
          ],
          rows: [
            {
              id: "r1",
              cells: {
                c1: { v: "标题", style: { bg: "#E8F5E9", bold: true } },
                c2: "x",
              },
            },
            { id: "r2", cells: { c1: "", c2: "" } },
          ],
          merges: [
            {
              startRowId: "r1",
              startColId: "c1",
              endRowId: "r1",
              endColId: "c2",
            },
          ],
        },
      ],
    };
    const doc = parseSheetDocument(JSON.stringify(raw));
    const tab = doc.sheets[0]!;
    expect(getCellValue(tab.rows[0]!.cells.c1)).toBe("标题");
    expect(getCellStyle(tab.rows[0]!.cells.c1)).toEqual({
      bg: "#E8F5E9",
      bold: true,
    });
    expect(tab.merges).toHaveLength(1);
    const again = JSON.parse(serializeSheetDocument(doc));
    expect(again.sheets[0].rows[0].cells.c1).toEqual({
      v: "标题",
      style: { bg: "#E8F5E9", bold: true },
    });
    expect(again.sheets[0].rows[0].cells.c2).toBe("x");
  });

  it("merge / style / scrub on delete", () => {
    let tab = createEmptySheetDocument({ columnCount: 2, rowCount: 2 }).sheets[0]!;
    const [c0, c1] = tab.columns;
    const [r0, r1] = tab.rows;
    tab = setSheetCell(tab, r0!.id, c0!.id, "m");
    tab = setSheetCellStyle(tab, r0!.id, c0!.id, {
      bg: "#4CAF50",
      color: "#FFFFFF",
      bold: true,
      fontSize: 14,
    });
    expect(getCellStyle(tab.rows[0]!.cells[c0!.id])?.bg).toBe("#4CAF50");
    tab = mergeSheetCells(tab, {
      startRowId: r0!.id,
      startColId: c0!.id,
      endRowId: r1!.id,
      endColId: c1!.id,
    });
    expect(isCoveredCell(tab, r1!.id, c1!.id)).toBe(true);
    tab = setSheetCell(tab, r1!.id, c1!.id, "via-cover");
    expect(getCellValue(tab.rows[0]!.cells[c0!.id])).toBe("via-cover");
    const un = unmergeSheetCells(tab, r1!.id, c0!.id);
    expect(un.removed).not.toBeNull();
    tab = un.tab;
    expect(tab.merges ?? []).toHaveLength(0);

    tab = mergeSheetCells(tab, {
      startRowId: r0!.id,
      startColId: c0!.id,
      endRowId: r0!.id,
      endColId: c1!.id,
    });
    const del = removeSheetColumns(tab, [c1!.id]);
    expect(del.tab.merges ?? []).toHaveLength(0);
  });

  it("collectSheetCellStyles sparse / scopes", () => {
    let tab = createEmptySheetDocument({ columnCount: 2, rowCount: 2 }).sheets[0]!;
    const [c0, c1] = tab.columns;
    const [r0, r1] = tab.rows;
    tab = setSheetCellStyle(tab, r0!.id, c0!.id, { bg: "#E8F5E9", bold: true });
    tab = setSheetCellStyle(tab, r1!.id, c1!.id, { color: "#C62828" });

    const sheetSparse = collectSheetCellStyles(tab, { scope: "sheet" });
    expect(sheetSparse.styledCount).toBe(2);
    expect(sheetSparse.cells).toHaveLength(2);

    const rowSparse = collectSheetCellStyles(tab, {
      scope: "row",
      rowId: r0!.id,
    });
    expect(rowSparse.styledCount).toBe(1);
    expect(rowSparse.cells).toHaveLength(1);
    expect(rowSparse.cells[0]!.columnId).toBe(c0!.id);

    const colSparse = collectSheetCellStyles(tab, {
      scope: "column",
      column: c1!.name,
    });
    expect(colSparse.styledCount).toBe(1);
    expect(colSparse.cells[0]!.rowId).toBe(r1!.id);

    const cellEmpty = collectSheetCellStyles(tab, {
      scope: "cell",
      rowId: r0!.id,
      column: c1!.name,
    });
    expect(cellEmpty.styledCount).toBe(0);
    expect(cellEmpty.cells).toEqual([
      {
        rowId: r0!.id,
        column: c1!.name,
        columnId: c1!.id,
        style: null,
      },
    ]);

    const rowFull = collectSheetCellStyles(tab, {
      scope: "row",
      rowId: r0!.id,
      includeEmpty: true,
    });
    expect(rowFull.cells).toHaveLength(2);
    expect(rowFull.styledCount).toBe(1);

    expect(() =>
      collectSheetCellStyles(tab, { scope: "row", rowId: "missing" }),
    ).toThrow(/row not found/);
    expect(() =>
      collectSheetCellStyles(tab, { scope: "column", column: "nope" }),
    ).toThrow(/unknown column/);
  });

  it("写盘不含 activeSheetId（浏览位置不是文档内容）", () => {
    const doc = createEmptySheetDocument({ columnCount: 2, rowCount: 1 });
    const withTwo = addWorkbookSheet(doc, "第二张").doc;
    const json = JSON.parse(serializeSheetDocument(withTwo));
    expect(json).not.toHaveProperty("activeSheetId");
    expect(json.sheets).toHaveLength(2);
  });

  it("读到旧数据的 activeSheetId 时忽略，不报错", () => {
    const raw = {
      version: 2,
      activeSheetId: "s_second",
      sheets: [
        { id: "s_first", name: "Sheet1", columns: [{ id: "c1", name: "A" }], rows: [] },
        { id: "s_second", name: "Sheet2", columns: [{ id: "c1", name: "A" }], rows: [] },
      ],
    };
    const doc = parseSheetDocument(JSON.stringify(raw));
    expect(doc).not.toHaveProperty("activeSheetId");
    expect(doc.sheets.map((s) => s.id)).toEqual(["s_first", "s_second"]);
    // 未指定 sheet 时固定回落到第一张，不再跟着某个人的浏览位置走
    expect(resolveSheetTab(doc)?.id).toBe("s_first");
  });

  it("新增工作表不会改变任何人看到的当前表（无 active 字段）", () => {
    const doc = createEmptySheetDocument({ columnCount: 2, rowCount: 1 });
    const { doc: next, tab } = addWorkbookSheet(doc, "新增");
    expect(next).not.toHaveProperty("activeSheetId");
    expect(next.sheets[next.sheets.length - 1]!.id).toBe(tab.id);
    expect(resolveSheetTab(next)?.id).toBe(doc.sheets[0]!.id);
  });
});
