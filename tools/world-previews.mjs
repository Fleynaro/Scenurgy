import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const examples = "apps/client/player/examples";
const results = examples + "/results";
const maxImageBytes = 4 * 1024 ** 2;
const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const sha = (value) => createHash("sha256").update(value).digest("hex");

export const worldPreviewCases = Object.freeze({
  "west-gallery": Object.freeze({
    producer: "west-gallery.test.ts",
    test: "reopens both linked graphs and walks the raised loop",
    format: "svg",
    kind: "plan",
  }),
  "thicket-trail": Object.freeze({
    producer: "thicket-trail.test.ts",
    test: "rebinds the trail and walks from the restored ridge",
    format: "png",
    kind: "cpu",
  }),
  "linked-turned": Object.freeze({
    producer: "linked-cores.test.ts",
    test: "imports the 'east' urban core at '729'",
    format: "png",
    kind: "cpu",
  }),
  "native-lounge": Object.freeze({
    producer: "native-lounge.test.ts",
    test: "imports the optional lounge",
    format: "png",
    kind: "cpu",
  }),
});
const cases = Object.keys(worldPreviewCases);
const usage =
  "npm run previews:world -- --check|--write [--case <id> …]\n" +
  "npm run previews:world -- --list";

export function parseWorldPreviewArgs(args) {
  if (args.length === 1 && args[0] === "--list") return { mode: "list", selected: cases.slice() };
  if (args.length === 1 && args[0] === "--help") return { mode: "help", selected: [] };
  let mode;
  const selected = new Set();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--check" || arg === "--write") {
      if (mode) throw Error("Select exactly one of --check and --write.");
      mode = arg.slice(2);
    } else if (arg === "--case") {
      const id = args[++i];
      if (!id || !Object.hasOwn(worldPreviewCases, id))
        throw Error("Unknown World preview: " + String(id));
      if (selected.has(id)) throw Error("Duplicate World preview: " + id);
      selected.add(id);
    } else throw Error("Unknown option: " + arg);
  }
  if (!mode) throw Error("Choose --check or --write.");
  return { mode, selected: selected.size ? cases.filter((id) => selected.has(id)) : cases.slice() };
}

function dimensions(image, format) {
  if (format === "svg") {
    const source = image.toString("utf8");
    const tag =
      /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]* width="(\d+)" height="(\d+)"[^>]*>/u.exec(
        source,
      );
    // This one known floor-plan producer has a small static SVG vocabulary.
    // Reject references/foreign elements rather than treating metadata as a
    // guarantee that arbitrary supplied SVG is safe to publish.
    const markup = /<\/?(?:svg|title|desc|defs|pattern|path|rect|g|text|circle)\b[^<>]*>/gu;
    if (
      !tag ||
      !source.endsWith("</svg>\n") ||
      source.replace(markup, "").includes("<") ||
      /\s(?:[a-z]+:)?(?:href|src|style|on[a-z]+)\s*=|url\((?!#[\w-]+\))|@import/iu.test(source)
    )
      throw Error("Invalid or external SVG World preview");
    return [Number(tag[1]), Number(tag[2])];
  }
  if (!image.subarray(0, 8).equals(pngMagic)) throw Error("Invalid PNG World preview signature");
  let width = 0,
    height = 0,
    seenData = false,
    end = false;
  for (let at = 8; !end && at + 12 <= image.byteLength; ) {
    const n = image.readUInt32BE(at);
    const bodyEnd = at + 8 + n;
    if (
      bodyEnd + 4 > image.byteLength ||
      crc32(image.subarray(at + 4, bodyEnd)) !== image.readUInt32BE(bodyEnd)
    )
      throw Error("Invalid PNG World preview chunk");
    const kind = image.toString("ascii", at + 4, at + 8);
    if (at === 8) {
      if (
        kind !== "IHDR" ||
        n !== 13 ||
        !image.subarray(at + 16, at + 21).equals(Buffer.from([8, 2, 0, 0, 0]))
      )
        throw Error("Expected the bounded 8-bit RGB preview profile");
      width = image.readUInt32BE(at + 8);
      height = image.readUInt32BE(at + 12);
    } else if (kind === "IDAT") seenData = true;
    else if (kind === "IEND") end = n === 0 && bodyEnd + 4 === image.byteLength;
    else if (kind !== "tEXt") throw Error("Unexpected PNG World preview chunk");
    at = bodyEnd + 4;
  }
  if (!seenData || !end) throw Error("Incomplete PNG World preview");
  return [width, height];
}

/** Only known files and successful, exactly attributable producers can be installed. */
export function verifyWorldPreview(id, preset, image, receipt) {
  if (!Object.hasOwn(worldPreviewCases, id)) throw Error("Unknown World preview: " + id);
  const entry = worldPreviewCases[id];
  if (!image.byteLength || image.byteLength > maxImageBytes)
    throw Error("World preview byte bound exceeded: " + id);
  const { kind, schemaVersion, catalogLock, defaultSeed } = JSON.parse(preset.toString("utf8"));
  if (
    kind !== "Scenurgy.GenerationPreset" ||
    schemaVersion !== 1 ||
    typeof catalogLock !== "string" ||
    !/^[a-f0-9]{64}$/u.test(catalogLock) ||
    typeof defaultSeed !== "string" ||
    !/^\d{1,39}$/u.test(defaultSeed)
  )
    throw Error("Invalid original World preset: " + id);
  const expected = {
    id,
    catalogLock,
    seed: defaultSeed,
    inputSha256: sha(preset),
    outputSha256: sha(image),
    bytes: image.byteLength,
  };
  if (
    !receipt ||
    typeof receipt !== "object" ||
    Object.keys(receipt).length !== Object.keys(expected).length ||
    Object.entries(expected).some(([key, value]) => receipt[key] !== value)
  )
    throw Error("Staged World preview provenance mismatch: " + id);
  const [width, height] = dimensions(image, entry.format);
  if (![width, height].every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 2048))
    throw Error("World preview dimension bound exceeded: " + id);
  return {
    schemaVersion: 1,
    source: examples + "/" + id + ".json",
    output: results + "/" + id + "." + entry.format,
    kind: entry.kind,
    width,
    height,
    ...expected,
  };
}

function readBounded(path, limit) {
  const state = lstatSync(path);
  if (!state.isFile() || state.size < 1 || state.size > limit)
    throw Error("Invalid staged file: " + path);
  return readFileSync(path);
}

function sameFile(path, bytes) {
  try {
    const file = lstatSync(path);
    if (!file.isFile()) throw Error("Expected an ordinary checked-in preview file: " + path);
    return file.size === bytes.byteLength && readFileSync(path).equals(bytes);
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

function install(path, content) {
  const temp = path + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temp, content, { flag: "wx" });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

function main() {
  try {
    const { mode, selected } = parseWorldPreviewArgs(process.argv.slice(2));
    if (mode === "help") {
      console.log(usage);
      return;
    }
    if (mode === "list") {
      console.log(selected.join("\n"));
      return;
    }
    const stage = mkdtempSync(join(tmpdir(), "scenurgy-world-previews-"));
    try {
      const producers = [
        ...new Set(
          selected.map((id) => "tests/integration/player/" + worldPreviewCases[id].producer),
        ),
      ];
      const titles = selected.map((id) =>
        worldPreviewCases[id].test.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"),
      );
      // Legacy fixture flags can target the repository directly; suppress them
      // even if the caller enabled one in their shell. Preview stages independently.
      const env = Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !name.startsWith("SCENURGY_WRITE_")),
      );
      const run = spawnSync(
        process.execPath,
        [
          join(root, "node_modules/vitest/vitest.mjs"),
          "run",
          "--minWorkers=1",
          "--maxWorkers=1",
          "--testNamePattern",
          titles.join("|"),
          ...producers,
        ],
        {
          cwd: root,
          stdio: "inherit",
          timeout: 300_000,
          env: {
            ...env,
            SCENURGY_WORLD_PREVIEW_STAGE: stage,
            SCENURGY_WORLD_PREVIEW_CASES: selected.join(","),
          },
        },
      );
      if (run.error) throw run.error;
      if (run.status !== 0) throw Error("World preview producers failed; no results installed.");

      // Collect and independently check EVERY selected receipt before touching
      // any checked-in output, even if an earlier producer completed.
      const artifacts = selected.flatMap((id) => {
        const preset = readBounded(join(root, examples, id + ".json"), 512 * 1024);
        const image = readBounded(join(stage, id + ".image"), maxImageBytes);
        const receipt = JSON.parse(readBounded(join(stage, id + ".json"), 4096).toString("utf8"));
        const provenance = verifyWorldPreview(id, preset, image, receipt);
        return [
          { path: provenance.output, bytes: image },
          {
            path: results + "/" + id + ".provenance.json",
            bytes: Buffer.from(JSON.stringify(provenance, null, 2) + "\n"),
          },
        ];
      });
      const drift = artifacts.filter(({ path, bytes }) => !sameFile(join(root, path), bytes));
      if (mode === "check" && drift.length) {
        console.error(
          "Missing or stale World previews:\n" + drift.map(({ path }) => path).join("\n"),
        );
        console.error("Regenerate with --write and review the resulting diff.");
        process.exitCode = 1;
        return;
      }
      if (drift.length) {
        mkdirSync(join(root, results), { recursive: true });
        for (const { path, bytes } of drift) {
          install(join(root, path), bytes);
          console.log("Wrote " + path);
        }
      }
      console.log("Verified " + selected.length + " World preview(s) from admitted cold geometry.");
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(usage);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
