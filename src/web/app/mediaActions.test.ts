import { describe, expect, it } from "vitest";
import { browserOpenableUrl, hasBlobMediaUrl, mediaDownloadTarget } from "./mediaActions";

const page = "http://127.0.0.1:4000/#/doc/abc";

describe("mediaDownloadTarget", () => {
  it("turns same-origin asset and agent attachment URLs into attachment downloads", () => {
    const asset = mediaDownloadTarget("/api/assets/a.png", "截图 1.png", page);
    expect(asset).toContain("/api/assets/a.png");
    expect(asset).toContain("download=1");
    expect(new URL(asset!).searchParams.get("name")).toBe("截图 1.png");

    const attachment = mediaDownloadTarget("/api/agent/attachments/att-1", "photo.jpg", page);
    expect(attachment).toContain("/api/agent/attachments/att-1");
    expect(new URL(attachment!).searchParams.get("name")).toBe("photo.jpg");
  });

  it("ignores blob, data, cross-origin and non-asset URLs", () => {
    expect(mediaDownloadTarget("blob:http://127.0.0.1:4000/x", "a.png", page)).toBeNull();
    expect(mediaDownloadTarget("data:image/png;base64,xx", "a.png", page)).toBeNull();
    expect(mediaDownloadTarget("https://example.com/a.png", "a.png", page)).toBeNull();
    expect(mediaDownloadTarget("/other/a.png", "a.png", page)).toBeNull();
  });
});

describe("browserOpenableUrl", () => {
  it("resolves relative http URLs and rejects page-local blob URLs", () => {
    expect(browserOpenableUrl("/api/assets/a.png", page)).toBe(
      "http://127.0.0.1:4000/api/assets/a.png",
    );
    expect(browserOpenableUrl("https://example.com/a.png", page)).toBe(
      "https://example.com/a.png",
    );
    expect(browserOpenableUrl("blob:http://127.0.0.1:4000/x", page)).toBeNull();
  });
});

describe("hasBlobMediaUrl", () => {
  it("detects blob media sources in lexical JSON and markdown", () => {
    expect(
      hasBlobMediaUrl(
        JSON.stringify({
          root: {
            children: [
              { type: "block-image", src: "blob:http://127.0.0.1:4000/abc" },
            ],
          },
        }),
      ),
    ).toBe(true);
    expect(hasBlobMediaUrl("![shot](blob:http://127.0.0.1:4000/abc)")).toBe(true);
  });

  it("ignores normal asset URLs and literal text mentioning blob:", () => {
    expect(
      hasBlobMediaUrl(
        JSON.stringify({
          root: {
            children: [
              { type: "block-image", src: "/api/assets/a.png" },
              { type: "text", text: "blob: is a browser URL scheme" },
            ],
          },
        }),
      ),
    ).toBe(false);
    expect(hasBlobMediaUrl("![shot](/api/assets/a.png)\n\nblob: example")).toBe(false);
  });
});
