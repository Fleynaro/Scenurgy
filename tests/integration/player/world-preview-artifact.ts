import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";

const digest = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const previewId = /^[a-z][a-z0-9-]{0,47}$/u;
const maxPreviewBytes = 4 * 1024 ** 2;

/** @param id - One known offline producer selection.
 * @returns False in ordinary app imports or normal test runs; do no pixel work then. */
export function wantsWorldPreview(id: string): boolean {
  const selection = process.env.SCENURGY_WORLD_PREVIEW_CASES;
  return (
    !!process.env.SCENURGY_WORLD_PREVIEW_STAGE &&
    !!selection &&
    previewId.test(id) &&
    selection.split(",").includes(id)
  );
}

interface MeasuredPreview {
  readonly id: string;
  readonly bytes: Uint8Array | string;
  /** Exact imported preset bytes, not a reserialized or substituted fixture. */
  readonly input: string;
  /** Actual lock validated by the cold receiver. */
  readonly lock: string;
  /** Seed used to generate the verified cold result. */
  readonly seed: string;
}

/** @param result - Bytes emitted only after the actual cold geometry checks.
 * @returns Staged artifact and deterministic provenance, never a repository write. */
export async function emitWorldPreview({ id, bytes, input, lock, seed }: MeasuredPreview) {
  const stage = process.env.SCENURGY_WORLD_PREVIEW_STAGE;
  if (!stage || !isAbsolute(stage) || !wantsWorldPreview(id))
    throw Error("No explicit World preview staging selection");
  const { lock: expected, seed: selected } = readGenerationPreset(input);
  if (expected !== lock || String(selected) !== seed)
    throw Error("World preview provenance did not match the imported preset");
  const image = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes;
  if (!image.byteLength || image.byteLength > maxPreviewBytes)
    throw Error("World preview exceeded its artifact bound");
  const receipt = {
    id,
    catalogLock: lock,
    seed,
    inputSha256: digest(input),
    outputSha256: digest(image),
    bytes: image.byteLength,
  };
  // Exclusive creation makes two producers for one output an error. The
  // CLI consumes the receipt only after all selected producers exit cleanly.
  await writeFile(join(stage, id + ".image"), image, { flag: "wx" });
  await writeFile(join(stage, id + ".json"), JSON.stringify(receipt) + "\n", { flag: "wx" });
}

function word(n: number) {
  const encoded = Buffer.alloc(4);
  encoded.writeUInt32BE(n);
  return encoded;
}

function chunk(type: string, bytes: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type, "ascii"), bytes]);
  return Buffer.concat([word(bytes.byteLength), body, word(crc32(body))]);
}

/** @param width - Number of 8-bit RGB pixels per row. @param height - Row count.
 * @param rgb - Exact packed row-major render output. @param title - Optional ASCII PNG title.
 * @returns Bounded PNG with deterministic Sub-filtered rows and no time or host metadata. */
export function encodeWorldPreviewPng(
  width: number,
  height: number,
  rgb: Uint8Array,
  title?: string,
) {
  if (
    ![width, height].every((n) => Number.isSafeInteger(n) && n >= 1 && n <= 2048) ||
    rgb.length !== width * height * 3 ||
    (title !== undefined && (title.length > 240 || !/^[ -~]*$/u.test(title)))
  )
    throw Error("Invalid World preview PNG input");
  const stride = width * 3;
  const filtered = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const read = y * stride;
    const row = y * (stride + 1);
    filtered[row] = 1;
    for (let i = 0; i < stride; i++)
      filtered[row + i + 1] =
        (Number(rgb[read + i]) - (i < 3 ? 0 : Number(rgb[read + i - 3]))) & 255;
  }
  const ihdr = Buffer.concat([word(width), word(height), Buffer.from([8, 2, 0, 0, 0])]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    ...(title ? [chunk("tEXt", Buffer.from("Title\0" + title, "ascii"))] : []),
    chunk("IDAT", deflateSync(filtered, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
