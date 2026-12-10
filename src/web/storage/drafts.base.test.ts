import { describe, expect, it } from "vitest";
import { resolveDraftBase } from "./drafts";

/**
 * 草稿基准必须跟着服务端 head 前进：
 * 发布过一次后 head 变了，草稿若还用旧基准提交，服务端一定 409。
 */
describe("resolveDraftBase", () => {
  it("没有旧草稿时用传入的 head", () => {
    expect(resolveDraftBase(undefined, "head_1")).toBe("head_1");
  });

  it("发布后 head 前进，草稿基准随之更新（修复二次发布必冲突）", () => {
    // 第一份草稿建立时停在 head_1
    const first = resolveDraftBase(undefined, "head_1");
    expect(first).toBe("head_1");
    // 发布成功后服务端变成 head_2，再次落盘时基准必须跟进
    const second = resolveDraftBase("head_1", "head_2");
    expect(second).toBe("head_2");
  });

  it("调用方没给 head 时保留旧基准，不倒退成 undefined", () => {
    expect(resolveDraftBase("head_2", undefined)).toBe("head_2");
    expect(resolveDraftBase("head_2", "")).toBe("head_2");
  });
});
