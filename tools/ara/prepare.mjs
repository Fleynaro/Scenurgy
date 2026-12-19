import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

/** @param root - Private checkout with verified identity and npm lock.
 * @param archive - Local copy of the exact upstream ZIP, never an unpacked folder.
 * @param assets - New, unshared public/assets directory.
 * Use the locked decompressor only after matching the full archive pin. */
function unpack(root, archive, assets) {
  const pin = JSON.parse(readFileSync(join(root, "packages/cli/src/data-version.json"), "utf8"));
  if (!isAbsolute(archive) || statSync(archive).size !== pin.size)
    throw Error("Expected an absolute SCENURGY_ARA_ARCHIVE with the pinned byte length.");
  const data = readFileSync(archive);
  if (createHash("sha256").update(data).digest("hex") !== pin.sha256)
    throw Error("Wrong SCENURGY_ARA_ARCHIVE checksum.");
  const { unzipSync } = createRequire(join(root, "package.json"))("fflate");
  const files = unzipSync(data);
  for (const [name, bytes] of Object.entries(files)) {
    if (name.endsWith("/")) continue;
    const file = resolve(assets, name);
    if (!file.startsWith(assets + sep)) throw Error("Invalid release entry.");
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes, { flag: "wx" });
  }
}

// Called only in a fresh staging checkout, via its locked tsx. The upstream CLI
// uses the same Git-pinned byte count and SHA-256 before extracting the download.
const root = process.cwd();
const assets = join(root, "public/assets");
if (process.env.ARA3D_CACHE !== join(root, ".data") || process.env.ARA3D_DATA || existsSync(assets))
  throw Error("Run npm run ara:setup in a fresh external cache.");
if (process.env.SCENURGY_ARA_ARCHIVE) {
  unpack(root, process.env.SCENURGY_ARA_ARCHIVE, assets);
} else {
  const { dataFolder } = await import(pathToFileURL(join(root, "packages/cli/src/data.ts")).href);
  renameSync(await dataFolder(), assets);
}

// The official CLI archive omits website-only thumbnails. Use Ara's native
// named fallback buttons rather than broken image links. Keep real textures,
// geometry, proxies, selectors and the full-resolution 3D preview untouched.
const file = join(assets, "catalog.json");
const catalog = JSON.parse(readFileSync(file, "utf8"));
writeFileSync(
  file,
  JSON.stringify(catalog, (key, value) => (key === "thumb" ? undefined : value)),
);
