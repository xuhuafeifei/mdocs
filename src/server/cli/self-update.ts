/**
 * 全局安装原地升级：从选定 npm registry 拉最新包，保留 node_modules，再 npm install 同步新依赖。
 *
 * 查版本 / pack 必须绕开本机 npm cache：`--prefer-online` 仍可能命中旧 packument，
 * 因此这两步使用临时空 `--cache` 目录。
 *
 * 默认镜像：淘宝 npmmirror；可用 `--source npm` 或 `--registry <url>` 切换。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** 预置源别名 → registry URL */
export const MDOCS_UPDATE_SOURCES = {
  taobao: "https://registry.npmmirror.com",
  npmmirror: "https://registry.npmmirror.com",
  npm: "https://registry.npmjs.org",
  official: "https://registry.npmjs.org",
} as const;

export type MdocsUpdateSource = keyof typeof MDOCS_UPDATE_SOURCES;

/** @deprecated 使用 MDOCS_UPDATE_SOURCES.taobao；保留兼容旧测试/引用 */
export const MDOCS_UPDATE_REGISTRY = MDOCS_UPDATE_SOURCES.taobao;

/** 写死：要升级的包名 */
export const MDOCS_UPDATE_PACKAGE = "@xhff/mdocs";

export type SelfUpdateOptions = {
  /** 预置源：taobao（默认）| npm | npmmirror | official */
  source?: string;
  /** 自定义 registry URL；若设置则覆盖 --source */
  registry?: string;
};

type PackageJson = {
  name?: string;
  version?: string;
  bin?: string | Record<string, string>;
};

function log(msg: string): void {
  process.stdout.write(`${msg}\n`);
}

function fail(msg: string, code = 1): never {
  process.stderr.write(`mdocs update: ${msg}\n`);
  process.exit(code);
}

/**
 * 解析升级用 registry。
 * 优先级：`--registry` > `--source` > 默认 taobao。
 */
export function resolveUpdateRegistry(opts: SelfUpdateOptions = {}): string {
  const custom = typeof opts.registry === "string" ? opts.registry.trim() : "";
  if (custom) {
    if (!/^https?:\/\//i.test(custom)) {
      fail(`--registry 须为 http(s) URL，收到：${custom}`);
    }
    return custom.replace(/\/+$/, "");
  }
  const raw = (opts.source ?? "taobao").trim().toLowerCase() || "taobao";
  const mapped = MDOCS_UPDATE_SOURCES[raw as MdocsUpdateSource];
  if (!mapped) {
    fail(
      `未知 --source「${raw}」。可用：taobao（默认）、npm；或 --registry <url>`,
    );
  }
  return mapped;
}

/** dist/server/cli/self-update.js → 包根 */
export function resolveInstalledPackageRoot(
  fromUrl: string = import.meta.url,
): string {
  const here = path.dirname(fileURLToPath(fromUrl));
  // .../dist/server/cli → 上三级 = package root
  return path.resolve(here, "../../..");
}

function readPackageJson(pkgRoot: string): PackageJson {
  const p = path.join(pkgRoot, "package.json");
  if (!fs.existsSync(p)) fail(`package.json not found at ${pkgRoot}`);
  return JSON.parse(fs.readFileSync(p, "utf8")) as PackageJson;
}

/** 开发仓库存在 src/，拒绝原地覆盖 */
function assertNotDevWorkspace(pkgRoot: string): void {
  if (fs.existsSync(path.join(pkgRoot, "src", "server"))) {
    fail(
      "当前看起来是开发仓库（存在 src/server），拒绝原地覆盖。请在全局安装的 mdocs 上执行：npm install -g @xhff/mdocs 之后再 mdocs update",
      2,
    );
  }
  const pkg = readPackageJson(pkgRoot);
  if (pkg.name !== MDOCS_UPDATE_PACKAGE) {
    fail(
      `包名不是 ${MDOCS_UPDATE_PACKAGE}（got ${pkg.name ?? "?"}），拒绝升级`,
      2,
    );
  }
}

function npm(args: string[], cwd?: string): { status: number; stdout: string; stderr: string } {
  const r = spawnSync("npm", args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env },
  });
  return {
    status: r.status ?? 1,
    stdout: (r.stdout ?? "").trim(),
    stderr: (r.stderr ?? "").trim(),
  };
}

/** 空 cache 目录：避免全局 ~/.npm 把 latest 钉在旧版 */
function withFreshNpmCache<T>(fn: (cacheDir: string) => T): T {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "mdocs-npm-cache-"));
  try {
    return fn(cacheDir);
  } finally {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
}

function fetchLatestVersion(registry: string): string {
  return withFreshNpmCache((cacheDir) => {
    const r = npm([
      "view",
      MDOCS_UPDATE_PACKAGE,
      "version",
      `--registry=${registry}`,
      `--cache=${cacheDir}`,
      "--prefer-online",
      "--fetch-retries=2",
    ]);
    if (r.status !== 0 || !r.stdout) {
      fail(`无法从 ${registry} 查询版本：${r.stderr || r.stdout || "empty"}`);
    }
    return r.stdout.split("\n").pop()!.trim();
  });
}

function packTo(destDir: string, version: string, registry: string): string {
  fs.mkdirSync(destDir, { recursive: true });
  return withFreshNpmCache((cacheDir) => {
    const r = npm(
      [
        "pack",
        `${MDOCS_UPDATE_PACKAGE}@${version}`,
        `--registry=${registry}`,
        `--pack-destination=${destDir}`,
        `--cache=${cacheDir}`,
        "--prefer-online",
      ],
      destDir,
    );
    if (r.status !== 0) {
      fail(`npm pack 失败：${r.stderr || r.stdout}`);
    }
    const lines = r.stdout.split("\n").map((l) => l.trim()).filter(Boolean);
    const tgzName = lines[lines.length - 1];
    if (!tgzName?.endsWith(".tgz")) {
      fail(`npm pack 未产出 tgz：${r.stdout}`);
    }
    const tgzPath = path.isAbsolute(tgzName) ? tgzName : path.join(destDir, tgzName);
    if (!fs.existsSync(tgzPath)) fail(`找不到 pack 产物 ${tgzPath}`);
    return tgzPath;
  });
}

/** 保留 node_modules，其余用新包覆盖 */
function overlayPackage(pkgRoot: string, extractedPackageDir: string): void {
  for (const name of fs.readdirSync(pkgRoot)) {
    if (name === "node_modules") continue;
    fs.rmSync(path.join(pkgRoot, name), { recursive: true, force: true });
  }
  for (const name of fs.readdirSync(extractedPackageDir)) {
    const from = path.join(extractedPackageDir, name);
    const to = path.join(pkgRoot, name);
    fs.cpSync(from, to, { recursive: true });
  }
}

/** tarball / git 里 bin 常是 644；覆盖后必须补执行位，否则全局 mdocs 变成 Permission denied。 */
export function chmodPackageBins(pkgRoot: string): void {
  const bin = readPackageJson(pkgRoot).bin;
  const rels = !bin ? [] : typeof bin === "string" ? [bin] : Object.values(bin);
  for (const rel of rels) {
    const file = path.join(pkgRoot, rel);
    if (!fs.existsSync(file)) continue;
    fs.chmodSync(file, 0o755);
  }
}

function npmInstallProd(pkgRoot: string, registry: string): {
  status: number;
  stdout: string;
  stderr: string;
} {
  return npm(
    [
      "install",
      "--omit=dev",
      "--no-audit",
      "--no-fund",
      "--legacy-peer-deps",
      "--prefer-online",
      `--registry=${registry}`,
      "--fetch-retries=5",
      "--fetch-timeout=300000",
    ],
    pkgRoot,
  );
}

/**
 * 别名包 `@lobehub/editor → npm:@xhff/lobe-editor@…` 在残留 node_modules /
 * 陈旧 packument 下，npm arborist 会抛 `reading 'matches'` 或 ETARGET。
 * 用空 cache 单独 pack 目标版本，再落到 node_modules/@lobehub/editor。
 */
function forceInstallAliasedLobeEditor(pkgRoot: string, registry: string): void {
  const pkg = readPackageJson(pkgRoot) as PackageJson & {
    dependencies?: Record<string, string>;
  };
  const want = pkg.dependencies?.["@lobehub/editor"];
  if (!want) return;
  const m = /^npm:(@[^@]+@.+)$/.exec(want.trim());
  const realSpec = m?.[1] ?? want.trim();
  log(`强制安装别名编辑器 ${realSpec} → node_modules/@lobehub/editor …`);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "mdocs-lobe-"));
  try {
    const tgz = withFreshNpmCache((cacheDir) => {
      const r = npm(
        [
          "pack",
          realSpec,
          `--registry=${registry}`,
          `--pack-destination=${work}`,
          `--cache=${cacheDir}`,
          "--prefer-online",
          "--fetch-retries=5",
          "--fetch-timeout=300000",
        ],
        work,
      );
      if (r.status !== 0) {
        fail(`npm pack ${realSpec} 失败：${r.stderr || r.stdout}`);
      }
      const lines = r.stdout.split("\n").map((l) => l.trim()).filter(Boolean);
      const tgzName = lines[lines.length - 1];
      if (!tgzName?.endsWith(".tgz")) fail(`npm pack 未产出 tgz：${r.stdout}`);
      return path.isAbsolute(tgzName) ? tgzName : path.join(work, tgzName);
    });
    const extractDir = path.join(work, "extract");
    fs.mkdirSync(extractDir);
    const tar = spawnSync("tar", ["-xzf", tgz, "-C", extractDir], { encoding: "utf8" });
    if (tar.status !== 0) fail(`解压 lobe-editor 失败：${tar.stderr || tar.stdout}`);
    const inner = path.join(extractDir, "package");
    if (!fs.existsSync(inner)) fail("lobe-editor tgz 内无 package/");
    const dest = path.join(pkgRoot, "node_modules", "@lobehub", "editor");
    fs.rmSync(dest, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.cpSync(inner, dest, { recursive: true });
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/**
 * 只补差量依赖：不删 node_modules；新依赖（如 node-llama-cpp）必须装上。
 * 必须复用 ~/.npm（尤其 `_prebuilds`）；空 cache 会导致 native 包重下预编译超时，
 * 再回落 node-gyp 在 2G 内存机上 OOM。
 */
function installDepsPreferOffline(pkgRoot: string, registry: string): void {
  log("安装/同步依赖（保留已有 node_modules）…");
  // 不用 --prefer-offline：新增原生依赖未进本地缓存时会漏装，语义索引会报 Cannot find package
  let r = npmInstallProd(pkgRoot, registry);
  if (r.status !== 0) {
    const msg = r.stderr || r.stdout || "";
    if (/reading 'matches'|ETARGET|No matching version/i.test(msg)) {
      log("npm install 异常（别名包/缓存），改走强制 pack 编辑器后重试…");
      for (const rel of [
        "node_modules/@lobehub/editor",
        "node_modules/@fgbg/lobe-editor",
        "node_modules/@xhff/lobe-editor",
      ]) {
        fs.rmSync(path.join(pkgRoot, rel), { recursive: true, force: true });
      }
      forceInstallAliasedLobeEditor(pkgRoot, registry);
      r = npmInstallProd(pkgRoot, registry);
      if (r.status !== 0) {
        fail(`npm install 失败：${r.stderr || r.stdout || msg}`);
      }
    } else {
      fail(`npm install 失败：${msg}`);
    }
  }
  if (r.stdout) log(r.stdout);
  ensureListedDependency(pkgRoot, "node-llama-cpp", registry);
  rebuildNativeAddons(pkgRoot);
}

/** 用当前 Node 试加载 native 包；能 require 则跳过 rebuild（增量 update 常态）。 */
function nativeAddonLoadable(pkgRoot: string, depName: string): boolean {
  const r = spawnSync(
    process.execPath,
    ["-e", `require(${JSON.stringify(depName)})`],
    { cwd: pkgRoot, encoding: "utf8" },
  );
  return (r.status ?? 1) === 0;
}

/**
 * 仅当 native 绑定已坏/缺失时才 rebuild。
 * 保留 node_modules 的增量 update 下，版本未变时 npm 不会重跑 install 脚本，
 * 可能留下「有 package.json、无 .node」；正常情况探测通过则零成本跳过。
 */
function rebuildNativeAddons(pkgRoot: string): void {
  const candidates = ["better-sqlite3", "node-llama-cpp"].filter((name) => {
    const local = path.join(pkgRoot, "node_modules", ...name.split("/"));
    return fs.existsSync(path.join(local, "package.json"));
  });
  const broken = candidates.filter((name) => !nativeAddonLoadable(pkgRoot, name));
  if (broken.length === 0) {
    if (candidates.length > 0) {
      log(`原生模块正常（${candidates.join(", ")}），跳过 rebuild`);
    }
    return;
  }

  log(`检测到原生绑定缺失，重建：${broken.join(", ")} …`);
  const r = npm(["rebuild", ...broken, "--omit=dev"], pkgRoot);
  if (r.status !== 0) {
    process.stderr.write(
      `mdocs update: 警告 — npm rebuild 未完全成功（若启动报 bindings 缺失可手动执行）：\n` +
        `  cd ${pkgRoot} && npm rebuild ${broken.join(" ")}\n` +
        `  ${r.stderr || r.stdout || ""}\n`,
    );
    return;
  }
  if (r.stdout) log(r.stdout);
}

/**
 * 关键依赖若仍缺失（native 构建失败或镜像缺包），再单独装一次并打警告，不整次 update 失败。
 */
function ensureListedDependency(
  pkgRoot: string,
  depName: string,
  registry: string,
): void {
  const pkg = readPackageJson(pkgRoot) as PackageJson & {
    dependencies?: Record<string, string>;
  };
  const range = pkg.dependencies?.[depName];
  if (!range) return;

  const local = path.join(pkgRoot, "node_modules", ...depName.split("/"));
  if (fs.existsSync(path.join(local, "package.json"))) return;

  log(`缺少 ${depName}，尝试单独安装 ${depName}@${range} …`);
  const r = npm(
    [
      "install",
      `${depName}@${range}`,
      "--omit=dev",
      "--no-audit",
      "--no-fund",
      "--legacy-peer-deps",
      "--prefer-online",
      `--registry=${registry}`,
      "--fetch-retries=5",
      "--fetch-timeout=300000",
    ],
    pkgRoot,
  );
  if (r.status !== 0 || !fs.existsSync(path.join(local, "package.json"))) {
    process.stderr.write(
      `mdocs update: 警告 — ${depName} 仍未安装成功（语义搜索将不可用；关键词搜索不受影响）。\n` +
        `  可手动：cd ${pkgRoot} && npm install ${depName}@${range} --omit=dev\n` +
        `  ${r.stderr || r.stdout || ""}\n`,
    );
    return;
  }
  log(`${depName} 已安装`);
}

/**
 * `mdocs update`：从选定镜像原地升级当前全局安装。
 */
export function runSelfUpdate(opts: SelfUpdateOptions = {}): void {
  const registry = resolveUpdateRegistry(opts);
  const pkgRoot = resolveInstalledPackageRoot();
  assertNotDevWorkspace(pkgRoot);

  const current = readPackageJson(pkgRoot);
  const currentVersion = current.version ?? "?";
  log(`当前安装: ${pkgRoot}`);
  log(`当前版本: ${currentVersion}`);
  log(`镜像:     ${registry}`);

  const latest = fetchLatestVersion(registry);
  log(`最新版本: ${latest}`);

  if (latest === currentVersion) {
    log("已是最新，无需升级。");
    return;
  }

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "mdocs-update-"));
  try {
    log(`下载 ${MDOCS_UPDATE_PACKAGE}@${latest} …`);
    const tgz = packTo(work, latest, registry);
    const extractDir = path.join(work, "extract");
    fs.mkdirSync(extractDir);
    const tar = spawnSync("tar", ["-xzf", tgz, "-C", extractDir], { encoding: "utf8" });
    if (tar.status !== 0) {
      fail(`解压失败：${tar.stderr || tar.stdout}`);
    }
    const inner = path.join(extractDir, "package");
    if (!fs.existsSync(inner)) fail("tgz 内无 package/ 目录");

    log("原地覆盖包文件（保留 node_modules）…");
    overlayPackage(pkgRoot, inner);
    chmodPackageBins(pkgRoot);
    installDepsPreferOffline(pkgRoot, registry);

    const after = readPackageJson(pkgRoot);
    log(`升级完成: ${currentVersion} → ${after.version ?? latest}`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}
