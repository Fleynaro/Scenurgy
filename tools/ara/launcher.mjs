import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

// A source release and its matching ready-made CC0 archive, not the unversioned
// MakeHuman checkout, master ZIP or a copy from the user's global Ara cache.
export const revision = "dffcad4e301f887a38b9631360f476deb87a7da3";
const repository = "https://github.com/olatunde85/3d-gen.git";
const lockBlob = "f6da1472eafa781a6932adbf18cf774a5c82f35b";
const archive = "148b8dc2f63977d4f9264d190b672499e2fa9a75ba4dd8ffa1cc68de5fdcfe5d";
const host = "127.0.0.1";
const project = realpathSync(resolve(import.meta.dirname, "../.."));
const json = (file) => JSON.parse(readFileSync(file, "utf8"));

/** @param input - Decimal environment override, never a URL or command.
 * @returns An unprivileged, fixed port. Do not silently open another instance. */
export function viewerPort(input = "5187") {
  if (!/^[1-9]\d{3,4}$/u.test(input) || Number(input) < 1024 || Number(input) > 65535)
    throw Error("SCENURGY_ARA_PORT must be 1024–65535.");
  return Number(input);
}

/** @param env - Local configuration. @returns Platform cache or an explicit external root. */
export function cachePath(env) {
  const base =
    process.platform === "win32"
      ? (env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"))
      : process.platform === "darwin"
        ? join(homedir(), "Library", "Caches")
        : (env.XDG_CACHE_HOME ?? join(homedir(), ".cache"));
  const path = env.SCENURGY_ARA_HOME ?? join(base, "scenurgy", "ara");
  if (!isAbsolute(path)) throw Error("SCENURGY_ARA_HOME must be absolute.");
  // Resolve the closest existing ancestor before creating any folders. This
  // also catches a cache path routed into a checkout through a symlink.
  let ancestor = resolve(path);
  while (!existsSync(ancestor)) {
    const parent = dirname(ancestor);
    if (ancestor === parent) throw Error("Cannot locate the external cache drive.");
    ancestor = parent;
  }
  const root = resolve(realpathSync(ancestor), relative(ancestor, path));
  const rel = relative(project, root);
  if (!(isAbsolute(rel) || rel === ".." || rel.startsWith(".." + sep)))
    throw Error("Choose a cache outside Scenurgy.");
  return root;
}

/** @param cwd - External Ara checkout. @param program - Git or this Node binary.
 * @param args - Each path is one argument, including on Windows.
 * @param capture - Read only a small Git identity instead of inheriting progress output.
 * @returns Trimmed identifier, or empty output. Never interpolate a shell command. */
function run(cwd, program, args, capture = false) {
  const env = { ...process.env, ARA3D_CACHE: join(cwd, ".data"), TSX_DISABLE_CACHE: "1" };
  // The launcher must not let an existing CLI cache or override bypass its pin.
  for (const key of [
    "ARA3D_DATA",
    "ARA3D_DATA_URL",
    "GIT_DIR",
    "GIT_INDEX_FILE",
    "GIT_WORK_TREE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "npm_config_local_prefix",
    "npm_config_workspace",
  ])
    delete env[key];
  const result = spawnSync(program, args, {
    cwd,
    env,
    shell: false,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(program + " failed: " + (result.signal ?? result.status));
  return result.stdout?.trim() ?? "";
}

/** @param root - The private checkout. Validate all pins before executing third-party code. */
function checkSource(root) {
  if (
    lstatSync(root).isSymbolicLink() ||
    run(root, "git", ["rev-parse", "HEAD"], true) !== revision ||
    run(root, "git", ["hash-object", "package-lock.json"], true) !== lockBlob
  )
    throw Error("Unexpected Ara source or lockfile.");
  run(root, "git", ["diff", "--quiet", "HEAD", "--"]);
  const pin = json(join(root, "packages/cli/src/data-version.json"));
  if (pin.sha256 !== archive || pin.size !== 74279770)
    throw Error("Unexpected Ara character data pin.");
}

/** @param root - Finished public/assets tree.
 * @returns A local receipt for all data and browser target slices, detecting partial copies. */
export function contentHash(root) {
  const hash = createHash("sha256");
  for (const name of readdirSync(root, { recursive: true }).sort()) {
    const file = join(root, name);
    const stat = lstatSync(file);
    if (stat.isDirectory()) continue;
    if (!stat.isFile()) throw Error("Unexpected asset type.");
    hash.update(JSON.stringify([name.split(sep).join("/"), stat.size])).update(readFileSync(file));
  }
  return hash.digest("hex");
}

/** @param root - One complete installation. Never execute or repair a partial installation. */
function verify(root) {
  if (!existsSync(join(root, ".scenurgy-ready")))
    throw Error("Missing standalone viewer. Run npm run ara:setup first.");
  checkSource(root);
  const lock = json(join(root, "package-lock.json")).packages;
  for (const pack of ["vite", "three", "tsx", "sharp", "fflate"]) {
    const entry = lock["node_modules/" + pack];
    if (
      !entry.integrity?.startsWith("sha512-") ||
      json(join(root, "node_modules", pack, "package.json")).version !== entry.version
    )
      throw Error("Unexpected Ara dependency: " + pack);
  }
  if (
    contentHash(join(root, "public/assets")) !== readFileSync(join(root, ".scenurgy-ready"), "utf8")
  )
    throw Error("Damaged Ara data. Choose a fresh external SCENURGY_ARA_HOME.");
}

/** @param home - External cache. @param root - Immutable revision-specific destination.
 * @param npm - Same npm CLI running the package script; no npm.cmd or npx resolution.
 * A failed setup may remove only its own new staging directory, never a user's checkout. */
function install(home, root, npm) {
  if (!npm || !isAbsolute(npm)) throw Error("Use npm run ara:setup from Scenurgy.");
  mkdirSync(home, { recursive: true });
  const stage = mkdtempSync(join(home, ".setup-"));
  try {
    run(stage, "git", ["init", "--quiet"]);
    run(stage, "git", ["fetch", "--depth=1", "--no-tags", repository, revision]);
    run(stage, "git", ["-c", "core.autocrlf=false", "checkout", "--quiet", "--detach", revision]);
    checkSource(stage);
    run(stage, process.execPath, [
      npm,
      "ci",
      "--ignore-scripts",
      "--include=dev",
      "--include=optional",
      "--no-audit",
      "--no-fund",
      "--workspaces=false",
      "--cache",
      join(home, ".npm"),
    ]);
    // Only the locked CLI downloader and the web slicer run here. Neither
    // the entire site's build nor setup-assets (raw inputs + videos) is needed.
    run(stage, process.execPath, ["--import", "tsx", join(import.meta.dirname, "prepare.mjs")]);
    run(stage, process.execPath, ["--import", "tsx", "scripts/build-web-assets.ts"]);
    const assets = join(stage, "public/assets");
    for (const item of [
      "catalog.json",
      "base.pack",
      "targets.pack",
      "web/index.json",
      "LICENSE.txt",
    ])
      if (!lstatSync(join(assets, item)).size) throw Error("Empty Ara asset: " + item);
    writeFileSync(join(stage, ".scenurgy-ready"), contentHash(assets), { flag: "wx" });
    verify(stage);
    renameSync(stage, root);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

/** @param server - Already configured standalone Vite instance.
 * @param port - Validated loopback port. @param request - Local HTTP reader, injectable in tests.
 * @returns The verified route only after the app and an actual character catalog respond. */
export async function serve(server, port, request = fetch) {
  const base = "http://" + host + ":" + port;
  const url = base + "/app/";
  try {
    await server.listen();
    const read = (path) => request(path, { redirect: "error", signal: AbortSignal.timeout(15000) });
    const html = await read(url);
    if (!html.ok || !(await html.text()).includes("/src/app/main.ts"))
      throw Error("The Ara builder page is unavailable.");
    const data = await read(base + "/assets/catalog.json");
    const catalog = data.ok && (await data.json());
    if (!catalog?.outfits?.length || !catalog?.sliders?.length)
      throw Error("Missing standalone Ara wardrobe or body data.");
    return url;
  } catch (error) {
    await server.close();
    throw error;
  }
}

/** @param action - Explicit package script. Viewer startup never installs or updates. */
export async function launch(action) {
  if (!["viewer", "setup"].includes(action)) throw Error("Expected setup or viewer.");
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (!(major === 20 && minor >= 19) && !(major === 22 && minor >= 12) && major < 23)
    throw Error("Use Scenurgy's Node 22.16+ (Vite requires Node 20.19+ or 22.12+).");
  const home = cachePath(process.env);
  const root = join(home, revision);
  if (action === "setup" && !existsSync(root)) install(home, root, process.env.npm_execpath);
  else verify(root);
  if (action === "setup") {
    console.log("Ara verified:", root, "\nRun npm run ara:viewer");
    return;
  }
  const port = viewerPort(process.env.SCENURGY_ARA_PORT);
  // Load only the external Vite, not Scenurgy's. The builder does not need
  // site publishing plugins, account proxies, Studio videos or a shared origin.
  const { createServer } = await import(
    pathToFileURL(join(root, "node_modules/vite/dist/node/index.js")).href
  );
  const server = await createServer({
    configFile: false,
    envFile: false,
    root,
    appType: "mpa",
    logLevel: "error",
    worker: { format: "es" },
    define: { "import.meta.env.VITE_ARA_ACCOUNTS": '""' },
    optimizeDeps: {
      include: [
        "three/examples/jsm/loaders/FBXLoader.js",
        "three/examples/jsm/loaders/GLTFLoader.js",
      ],
    },
    server: { host, port, strictPort: true, fs: { strict: true, allow: [root] } },
  });
  const url = await serve(server, port);
  console.log("Ara 3D Gen · local builder:", url, "\nCtrl+C to stop.");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  launch(process.argv[2]).catch((error) => {
    console.error("Ara:", error.message);
    process.exitCode = 1;
  });
}
