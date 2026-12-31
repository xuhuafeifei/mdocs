import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getConfig } from "../../../../infra/config/index.js";

const SHARE_TTL_MS = 10 * 60 * 1000;
let cachedKey: Buffer | null = null;

function signingKey(): Buffer {
  if (cachedKey) return cachedKey;
  try {
    const dir = path.join(getConfig().dataDir, "secrets");
    const file = path.join(dir, "attachment-share.key");
    if (fs.existsSync(file)) {
      const existing = fs.readFileSync(file);
      if (existing.length >= 32) {
        cachedKey = existing;
        return existing;
      }
    }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const key = crypto.randomBytes(32);
    fs.writeFileSync(file, key, { mode: 0o600 });
    cachedKey = key;
    return key;
  } catch {
    // 数据目录不可写时退化为进程内随机密钥（重启后旧链接失效）
    cachedKey = crypto.randomBytes(32);
    return cachedKey;
  }
}

function signature(id: string, exp: number): string {
  return crypto
    .createHmac("sha256", signingKey())
    .update(`${id}:${exp}`)
    .digest("base64url");
}

/** 生成可在系统浏览器直接打开的短期签名地址（仅当前进程/数据目录可验签）。 */
export function signAgentAttachmentShareUrl(
  id: string,
  now = Date.now(),
): string {
  const exp = now + SHARE_TTL_MS;
  const sig = signature(id, exp);
  return `/api/agent/attachments/share/${encodeURIComponent(id)}?exp=${exp}&sig=${sig}`;
}

export function verifyAgentAttachmentShare(
  id: string,
  expRaw: string | undefined,
  sig: string | undefined,
  now = Date.now(),
): boolean {
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < now || !sig) return false;
  const expected = signature(id, exp);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
