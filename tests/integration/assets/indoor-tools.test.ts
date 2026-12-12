import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { GalleryField, GalleryModel } from "@scenurgy/asset-sdk";
import { parseSymbol } from "@scenurgy/contracts";
import { articles } from "@scenurgy/indoor-props-pack/technical";

/** Hash positions and topology, not finish or recipe labels. A colour-only variation cannot pass. */
function shape(model: GalleryModel): string {
  const digest = createHash("sha256");
  for (const mesh of model.meshes) digest.update(mesh.positions).update(mesh.indices);
  return digest.digest("hex");
}
/** Numeric controls on their real step lattice, including held-out mixtures of opposite endpoints. */
function endpoint(f: GalleryField, high: boolean): number {
  if (f.kind !== "range") throw Error("Unexpected nonnumeric control");
  return high ? f.max : f.min;
}
for (const b of articles) {
  it("validates all stock, presets, picks and held-out geometry: " + b.id, () => {
    const [first] = b.presets;
    if (!first) throw Error("Missing default");
    const shapes = new Set<string>();
    const trials = [
      ...b.presets.map((entry) => entry.values),
      ...[0, 1, 2, 3].map((index) =>
        Object.fromEntries(
          b.fields.map((f, k) => [
            f.key,
            endpoint(f, index === 1 || (index >= 2 && (k + index) % 2 === 0)),
          ]),
        ),
      ),
    ];
    for (const [design, params] of trials.entries()) {
      const reference = b.build({ ...params, lod: 0 });
      if (design < b.presets.length) shapes.add(shape(reference));
      let previous = 30000;
      for (const level of [0, 1, 2]) {
        const model = level === 0 ? reference : b.build({ ...params, lod: level });
        // Synthetic SDK validation envelope only. There is deliberately no installed
        // provider pin here; pretending to exercise a persisted World would hide errors.
        const digest = "a".repeat(64);
        const report = validateBuiltAsset(
          {
            provider: parseSymbol("test:inspection", "fixture"),
            recipeVersion: 1,
            packageDigest: digest,
            catalog: digest,
            dependencyFingerprint: digest,
            digest,
            construction: reference.construction,
          },
          { schemaVersion: 1, recipe: digest, level, geometry: model.geometry },
        );
        expect(report.triangles).toBeLessThan(previous);
        expect(report.bytes).toBeLessThan(1600000);
        expect(report.triangles).toBe(reference.construction.lods[level]?.maxTriangles);
        expect(report.bytes).toBe(model.facts?.bytes);
        previous = report.triangles;
        expect(model.construction).toEqual(reference.construction);
        expect(model.meshes.length).toBeLessThanOrEqual(12);
        for (const mesh of model.meshes) {
          if (!mesh.surfaces?.length || mesh.surfaces.some((hit) => hit.part !== hit.slot))
            throw Error("Ambiguous hit ownership");
        }
      }
    }
    expect(shapes.size).toBe(b.presets.length);
    expect(shapes.size).toBeGreaterThanOrEqual(3);
    const defaults = b.build(first.values);
    expect(shape(b.build(first.values))).toEqual(shape(defaults));
    const extent = b.fields[0];
    if (!extent) throw Error("Missing geometry axis");
    const changed = endpoint(extent, first.values[extent.key] === endpoint(extent, false));
    expect(shape(b.build({ ...first.values, [extent.key]: changed }))).not.toEqual(shape(defaults));
    expect(() => b.build({ ...first.values, lod: 1.5 })).toThrow();
    expect(() => b.build({ ...first.values, style: "made-up" })).toThrow();
    const folder = "asset-packs/indoor-props/" + b.category.toLowerCase() + "/" + b.id + "/";
    expect(readFileSync(folder + "preview.jpg").readUInt16BE()).toBe(0xffd8);
    const doc = readFileSync(folder + "README.md", "utf8");
    expect(doc).toContain("(preview.jpg)");
    for (const field of b.fields) expect(doc).toContain("`" + field.key + "`");
  });
}

it("resolves two independent chip contacts through the actual batched triangles", () => {
  const chip = articles.find((b) => b.id === "integrated-circuit");
  const first = chip?.presets[0];
  if (!chip || !first) throw Error("Missing chip");
  const model = chip.build({ ...first.values, pins: 9, pitch: 2.8, reach: 2.4, bodyWidth: 8 });
  // Shoot through each lead shoulder from +Y. Project the actual triangles on XZ
  // and retain the uppermost barycentric hit, not a collider or truth-table lookup.
  function pick(x: number, z: number) {
    let top = -Infinity,
      owner: string | undefined;
    for (const mesh of model.meshes) {
      const { indices, positions } = mesh;
      const value = (i: number, k: number) => positions[3 * (indices[i] ?? -1) + k] ?? NaN;
      for (let i = 0; i < indices.length; i += 3) {
        const x0 = value(i, 0),
          z0 = value(i, 2),
          ax = value(i + 1, 0) - x0,
          az = value(i + 1, 2) - z0;
        const bx = value(i + 2, 0) - x0,
          bz = value(i + 2, 2) - z0;
        const det = ax * bz - az * bx;
        if (Math.abs(det) < 1e-15) continue;
        const u = ((x - x0) * bz - (z - z0) * bx) / det,
          v = ((z - z0) * ax - (x - x0) * az) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const y = (1 - u - v) * value(i, 1) + u * value(i + 1, 1) + v * value(i + 2, 1);
        if (y > top) {
          top = y;
          owner = mesh.surfaces?.find(
            (s) => i >= s.firstIndex && i < s.firstIndex + s.indexCount,
          )?.part;
        }
      }
    }
    return owner;
  }
  expect(pick(-0.0112, 0.0052)).toBe("pins.pin1.shoulder");
  expect(pick(-0.0084, 0.0052)).toBe("pins.pin2.shoulder");
  expect(pick(-0.0098, 0.0052)).toBeUndefined();
});

// These combinations crossed an inner bend radius in a wider deterministic sweep.
// Keep the independent mixed extrema, not a list of blessed preset names.
it("retains outward faces at the tightest mixed radii", () => {
  const variants: readonly [string, Record<string, number>][] = [
    ["wire", { radius: 14, gauge: 6, turns: 8, flatten: 0.6, gap: 0 }],
    ["headphones", { gap: 85, pad: 4, cupDepth: 15, arch: 206, band: 17 }],
    ["radio", { width: 530, handle: 1 }],
    ["iron", { length: 156, gripHeight: 96, gripRadius: 21 }],
    ["rotary-phone", { width: 159, height: 42, depth: 153, coils: 18, lift: 19 }],
  ];
  for (const [key, changes] of variants) {
    const builder = articles.find((b) => b.id === key);
    const first = builder?.presets[0];
    if (!first) throw Error("Missing article");
    for (const lod of [0, 1, 2]) {
      const model = builder.build({ ...first.values, ...changes, lod });
      const digest = "0".repeat(64);
      const measured = validateBuiltAsset(
        {
          provider: parseSymbol("test:inspection", "fixture"),
          recipeVersion: 1,
          packageDigest: digest,
          catalog: digest,
          dependencyFingerprint: digest,
          digest,
          construction: model.construction,
        },
        { schemaVersion: 1, recipe: digest, level: lod, geometry: model.geometry },
      );
      expect(measured.triangles).toBeGreaterThan(0);
    }
  }
});

it("changes the emitter without replacing lamp geometry, controls or optical ownership", () => {
  const lights = articles.filter((b) => b.category === "Lighting");
  expect(lights).toHaveLength(6);
  for (const lamp of lights) {
    const first = lamp.presets[0];
    if (!first) throw Error("Missing lamp example");
    const dark = lamp.build({ ...first.values, brightness: 0 });
    const blue = lamp.build({ ...first.values, brightness: 1.25, lightColor: 0x3388ff });
    expect(shape(dark)).toEqual(shape(blue));
    expect(dark.meshes.find((m) => m.material === "glow")?.emission).toBe(0);
    const luminous = blue.meshes.find((m) => m.material === "glow");
    expect(luminous?.emission).toBe(1.25);
    expect(luminous?.color).toEqual([51 / 255, 136 / 255, 1]);
    expect(dark.construction.slots).toEqual(blue.construction.slots);
  }
});
