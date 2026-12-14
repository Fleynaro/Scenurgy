import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { expect, it, vi } from "vitest";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import input from "../../apps/client/player/examples/west-gallery.json?raw";
import {
  emitWorldPreview,
  encodeWorldPreviewPng,
  wantsWorldPreview,
} from "../integration/player/world-preview-artifact";

it("encodes reproducible PNG pixels instead of attaching time or environment metadata", () => {
  const rgb = Uint8Array.of(10, 20, 30, 14, 19, 27, 255, 120, 10, 0, 0, 0);
  const picture = encodeWorldPreviewPng(2, 2, rgb, "CPU example");
  expect(encodeWorldPreviewPng(2, 2, rgb, "CPU example")).toEqual(picture);
  const bytes = Buffer.from(picture);
  const index = bytes.indexOf("IDAT", 8, "ascii");
  expect(index).toBeGreaterThan(8);
  const len = bytes.readUInt32BE(index - 4);
  // Reconstruct the actual packed scanlines, including per-row reset of the
  // predictor and signed component differences. These are data, not a scene.
  const decoded = inflateSync(bytes.subarray(index + 4, index + 4 + len));
  expect([...decoded]).toEqual([1, 10, 20, 30, 4, 255, 253, 1, 255, 120, 10, 1, 136, 246]);
  expect(() => encodeWorldPreviewPng(2, 3, rgb)).toThrow(/Invalid/);
  expect(() => encodeWorldPreviewPng(2, 2, rgb, "title\0tail")).toThrow(/Invalid/);
  expect(() => encodeWorldPreviewPng(4096, 1, rgb)).toThrow(/Invalid/);
});

it("stages one exact verified preview only when explicitly selected", async () => {
  const stage = await mkdtemp(join(tmpdir(), "world-preview-emitter-"));
  const { lock, seed } = readGenerationPreset(input);
  const request = { id: "west-gallery", bytes: "validated plan", input, lock, seed: String(seed) };
  const hash = (bytes: string) => createHash("sha256").update(bytes).digest("hex");
  try {
    vi.stubEnv("SCENURGY_WORLD_PREVIEW_STAGE", stage);
    vi.stubEnv("SCENURGY_WORLD_PREVIEW_CASES", "");
    expect(wantsWorldPreview("west-gallery")).toBe(false);
    await expect(emitWorldPreview(request)).rejects.toThrow(/explicit/);
    expect(await readdir(stage)).toEqual([]);
    vi.stubEnv("SCENURGY_WORLD_PREVIEW_CASES", "west-gallery,native-lounge");
    expect(wantsWorldPreview("west-gallery")).toBe(true);
    expect(wantsWorldPreview("west")).toBe(false);
    expect(wantsWorldPreview("../west-gallery")).toBe(false);
    await expect(emitWorldPreview({ ...request, lock: "0".repeat(64) })).rejects.toThrow(
      /provenance/,
    );
    await expect(emitWorldPreview({ ...request, seed: "0" })).rejects.toThrow(/provenance/);
    expect(await readdir(stage)).toEqual([]);
    await emitWorldPreview(request);
    expect((await readdir(stage)).sort()).toEqual(["west-gallery.image", "west-gallery.json"]);
    expect(await readFile(join(stage, "west-gallery.image"), "utf8")).toBe(request.bytes);
    expect(JSON.parse(await readFile(join(stage, "west-gallery.json"), "utf8"))).toEqual({
      id: request.id,
      catalogLock: lock,
      seed: String(seed),
      inputSha256: hash(input),
      outputSha256: hash(request.bytes),
      bytes: request.bytes.length,
    });
    await expect(emitWorldPreview(request)).rejects.toMatchObject({ code: "EEXIST" });
  } finally {
    vi.unstubAllEnvs();
    await rm(stage, { recursive: true, force: true });
  }
});
