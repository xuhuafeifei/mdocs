import { describe, expect, it } from "vitest";
import {
  signAgentAttachmentShareUrl,
  verifyAgentAttachmentShare,
} from "./share.js";

describe("agent attachment share signing", () => {
  it("signs a short-lived URL that verifies for the same attachment only", () => {
    const now = 1_800_000_000_000;
    const url = signAgentAttachmentShareUrl("att-1", now);
    const parsed = new URL(url, "http://localhost");
    const exp = parsed.searchParams.get("exp")!;
    const sig = parsed.searchParams.get("sig")!;
    expect(parsed.pathname).toBe("/api/agent/attachments/share/att-1");
    expect(verifyAgentAttachmentShare("att-1", exp, sig, now)).toBe(true);
    expect(verifyAgentAttachmentShare("att-2", exp, sig, now)).toBe(false);
    expect(verifyAgentAttachmentShare("att-1", exp, `${sig}x`, now)).toBe(false);
    expect(verifyAgentAttachmentShare("att-1", exp, sig, now + 11 * 60 * 1000)).toBe(false);
    expect(verifyAgentAttachmentShare("att-1", "bad", sig, now)).toBe(false);
  });
});
