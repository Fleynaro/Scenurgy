import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { deflateSync, crc32 } from "node:zlib";
import test from "node:test";
import { parseWorldPreviewArgs, verifyWorldPreview, worldPreviewCases } from "./world-previews.mjs";

const sum = (value) => createHash("sha256").update(value).digest("hex");
const lock = "6".repeat(64);
const selectedPreset = Buffer.from(
  JSON.stringify({
    kind: "Scenurgy.GenerationPreset",
    schemaVersion: 1,
    catalogLock: lock,
    defaultSeed: "421711",
  }),
);
const provenance = (id, image, input = selectedPreset) => ({
  id,
  catalogLock: lock,
  seed: "421711",
  inputSha256: sum(input),
  outputSha256: sum(image),
  bytes: image.byteLength,
});
const svg = (content) =>
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1460" height="1200">' + content + "</svg>\n",
  );
const word = (n) => {
  const result = Buffer.alloc(4);
  result.writeUInt32BE(n);
  return result;
};
const chunk = (name, data) => {
  const body = Buffer.concat([Buffer.from(name), data]);
  return Buffer.concat([word(data.length), body, word(crc32(body))]);
};
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", Buffer.concat([word(2), word(1), Buffer.from([8, 2, 0, 0, 0])])),
  chunk("IDAT", deflateSync(Buffer.from([0, 12, 34, 56, 255, 120, 40]))),
  chunk("IEND", Buffer.alloc(0)),
]);

test("selects only explicit supported cases in stable order, and has no implicit write mode", () => {
  assert.deepEqual(parseWorldPreviewArgs(["--check"]), {
    mode: "check",
    selected: Object.keys(worldPreviewCases),
  });
  assert.deepEqual(
    parseWorldPreviewArgs(["--case", "native-lounge", "--write", "--case", "west-gallery"]),
    { mode: "write", selected: ["west-gallery", "native-lounge"] },
  );
  assert.equal(parseWorldPreviewArgs(["--list"]).mode, "list");
  assert.throws(() => parseWorldPreviewArgs([]), /Choose --check or --write/);
  assert.throws(() => parseWorldPreviewArgs(["--check", "--write"]), /exactly one/);
  assert.throws(() => parseWorldPreviewArgs(["--write", "--case", "../models"]), /Unknown/);
  assert.throws(() => parseWorldPreviewArgs(["--check", "--case", "constructor"]), /Unknown/);
  assert.throws(
    () => parseWorldPreviewArgs(["--check", "--case", "west-gallery", "--case", "west-gallery"]),
    /Duplicate/,
  );
  assert.throws(() => parseWorldPreviewArgs(["--write", "--out", "/tmp"]), /Unknown option/);
});

test("binds exact input, seed, lock, bytes and a fixed authored output path", () => {
  const image = svg('<path fill="url(#grid)" d="M0 0H2Z"/>');
  const proof = provenance("west-gallery", image);
  assert.deepEqual(verifyWorldPreview("west-gallery", selectedPreset, image, proof), {
    schemaVersion: 1,
    source: "apps/client/player/examples/west-gallery.json",
    output: "apps/client/player/examples/results/west-gallery.svg",
    kind: "plan",
    width: 1460,
    height: 1200,
    ...proof,
  });
  for (const altered of [
    { ...proof, seed: "1" },
    { ...proof, catalogLock: "0".repeat(64) },
    { ...proof, inputSha256: "0".repeat(64) },
    { ...proof, outputSha256: "0".repeat(64) },
    { ...proof, output: "a/foreign/path.svg" },
    { ...proof, bytes: image.length + 1 },
  ])
    assert.throws(
      () => verifyWorldPreview("west-gallery", selectedPreset, image, altered),
      /provenance/,
    );
  assert.throws(
    () =>
      verifyWorldPreview(
        "west-gallery",
        Buffer.concat([selectedPreset, Buffer.from("\n")]),
        image,
        proof,
      ),
    /provenance/,
  );
});

test("fails closed on stale/wrong format, SVG active elements, invalid dimensions or PNG CRCs", () => {
  const named = provenance("thicket-trail", png);
  assert.deepEqual(verifyWorldPreview("thicket-trail", selectedPreset, png, named), {
    schemaVersion: 1,
    source: "apps/client/player/examples/thicket-trail.json",
    output: "apps/client/player/examples/results/thicket-trail.png",
    kind: "cpu",
    width: 2,
    height: 1,
    ...named,
  });
  const crc = Buffer.from(png);
  crc[29] ^= 1;
  assert.throws(
    () =>
      verifyWorldPreview("thicket-trail", selectedPreset, crc, provenance("thicket-trail", crc)),
    /PNG.*chunk/,
  );
  const enormous = Buffer.concat([
    png.subarray(0, 8),
    chunk("IHDR", Buffer.concat([word(2049), word(1), Buffer.from([8, 2, 0, 0, 0])])),
    png.subarray(33),
  ]);
  assert.throws(
    () =>
      verifyWorldPreview(
        "thicket-trail",
        selectedPreset,
        enormous,
        provenance("thicket-trail", enormous),
      ),
    /dimension/,
  );
  for (const nodes of [
    "<script/>",
    "<foreignObject/>",
    '<use xlink:href="https://example.invalid/a"/>',
    '<path onload="bad()"/>',
    '<path fill="url(https://example.invalid/a)"/>',
  ]) {
    const active = svg(nodes);
    assert.throws(
      () =>
        verifyWorldPreview(
          "west-gallery",
          selectedPreset,
          active,
          provenance("west-gallery", active),
        ),
      /SVG/,
    );
  }
  assert.throws(
    () => verifyWorldPreview("west-gallery", selectedPreset, png, provenance("west-gallery", png)),
    /SVG/,
  );
});
