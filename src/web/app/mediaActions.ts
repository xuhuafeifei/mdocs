/**
 * 图片 / 附件类资源的下载与「在浏览器中打开」。
 *
 * 桌面壳（WKWebView / WebView2）和 Android WebView 不处理 JS 里临时的
 * `blob:` 下载链接；同源资源应该改走带 `Content-Disposition: attachment`
 * 的真实 HTTP 地址，交给宿主原生下载器处理。
 */

const DOWNLOADABLE_PREFIXES = ["/api/assets/", "/api/agent/attachments/"];

function filenameFromUrl(pathname: string): string {
  const base = pathname.split("/").pop() ?? "";
  try {
    return decodeURIComponent(base) || "download";
  } catch {
    return base || "download";
  }
}

/** 同源资源生成强制下载地址；非资源地址返回 null。 */
export function mediaDownloadTarget(
  src: string,
  name: string | null,
  pageHref: string,
): string | null {
  if (!src || src.startsWith("blob:") || src.startsWith("data:")) return null;
  let page: URL;
  let url: URL;
  try {
    page = new URL(pageHref);
    url = new URL(src, pageHref);
  } catch {
    return null;
  }
  if (url.origin !== page.origin) return null;
  if (!DOWNLOADABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return null;
  }
  url.searchParams.set("download", "1");
  const requested = name?.trim();
  if (!url.searchParams.has("name")) {
    url.searchParams.set("name", requested || filenameFromUrl(url.pathname));
  }
  return url.toString();
}

/** 可用于系统浏览器打开的绝对 http(s) 地址。 */
export function browserOpenableUrl(src: string, pageHref: string): string | null {
  if (!src || src.startsWith("blob:") || src.startsWith("data:")) return null;
  try {
    const url = new URL(src, pageHref);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    // ignore
  }
  return null;
}

/**
 * 是否包含浏览器临时的 blob: 资源地址。
 * blob URL 只存在于创建它的页面会话，发布到服务器后其他浏览器/设备无法访问。
 */
export function hasBlobMediaUrl(content: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return /!\[[^\]]*\]\(blob:/i.test(content);
  }
  const stack: unknown[] = [parsed];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    if (Array.isArray(current)) {
      stack.push(...current);
      continue;
    }
    for (const [key, value] of Object.entries(current)) {
      if (
        (key === "src" || key === "url" || key === "fileUrl") &&
        typeof value === "string" &&
        value.startsWith("blob:")
      ) {
        return true;
      }
      if (value && typeof value === "object") stack.push(value);
    }
  }
  return false;
}

function clickHiddenAnchor(href: string, download: string, target?: string): void {
  const a = document.createElement("a");
  a.href = href;
  a.download = download;
  if (target) {
    a.target = target;
    a.rel = "noopener noreferrer";
  } else {
    a.rel = "noopener";
  }
  document.body.append(a);
  a.click();
  a.remove();
}

export async function downloadMedia(src: string, name?: string): Promise<void> {
  if (!src) return;
  const fallbackName = name?.trim() || "download";
  const direct = mediaDownloadTarget(src, fallbackName, window.location.href);
  if (direct) {
    window.location.assign(direct);
    return;
  }
  if (src.startsWith("data:")) {
    clickHiddenAnchor(src, fallbackName);
    return;
  }
  try {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    clickHiddenAnchor(objectUrl, fallbackName);
    // WebKit / 部分移动端在 click 后异步开始取数据，立即 revoke 会取消下载。
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  } catch {
    clickHiddenAnchor(src, fallbackName, "_blank");
  }
}

export function openMediaInBrowser(src: string): void {
  const url = browserOpenableUrl(src, window.location.href);
  if (!url) return;
  const opened = window.open(url, "_blank");
  if (opened) opened.opener = null;
}
