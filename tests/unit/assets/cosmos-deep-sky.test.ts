import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { deepSkyGallery } from "@scenurgy/cosmos-pack/deep-sky";
import { checkedValues, discover, measure } from "../../../apps/client/gallery/catalog";

/** @param model - Actual generated buffers, not their self-reported facts.
 * @returns Deterministic fingerprint including attribution, indices and vertex data. */
function fingerprint(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes) {
    hash.update(JSON.stringify(mesh.surfaces));
    hash.update(mesh.positions).update(mesh.indices);
    if (mesh.colors) hash.update(mesh.colors);
    if (mesh.normals) hash.update(mesh.normals);
  }
  return hash.digest("hex");
}

/** @param model - Worker output to audit. @returns Independently measured geometry,
 * including vertex colours (the ordinary gallery measurement excludes that stream). */
function inspect(model: GalleryModel) {
  const summary = measure(model);
  let bytes = 0;
  const slots = new Set<string>();
  expect(model.presentation).toBe("space");
  expect(model.meshes.length).toBeLessThanOrEqual(8);
  for (const mesh of model.meshes) {
    const { positions: p, colors: c, normals: n, indices: t, surfaces } = mesh;
    if (!c || !n || !surfaces || !mesh.unlit)
      throw Error("Missing an optical or construction stream");
    bytes += p.byteLength + c.byteLength + n.byteLength + t.byteLength;
    expect(c.every((v, i) => v >= 0 && (i % 4 === 3 ? v < 1 : v <= 1))).toBe(true);
    let first = 0;
    for (const range of surfaces) {
      if (
        range.firstIndex !== first ||
        !range.indexCount ||
        range.indexCount % 3 ||
        slots.has(range.slot) ||
        !range.slot.startsWith(range.part + ".")
      )
        throw Error("Gap, overlap, invalid face boundary or unstable ownership");
      slots.add(range.slot);
      first += range.indexCount;
    }
    expect(first).toBe(t.length);
    // Independent triangle cross product catches a collapsed radial fan, a flipped
    // ring closure and invalid normals. Missing entries become NaN (fail closed).
    const at = (k: number) => p[k] ?? NaN;
    for (let j = 0; j < t.length; j += 3) {
      const a = (t[j] ?? NaN) * 3,
        b = (t[j + 1] ?? NaN) * 3,
        d = (t[j + 2] ?? NaN) * 3;
      const u = at(b) - at(a),
        v = at(b + 1) - at(a + 1),
        w = at(b + 2) - at(a + 2);
      const x = at(d) - at(a),
        y = at(d + 1) - at(a + 1),
        z = at(d + 2) - at(a + 2);
      const face =
        (v * z - w * y) * (n[a] ?? NaN) +
        (w * x - u * z) * (n[a + 1] ?? NaN) +
        (u * y - v * x) * (n[a + 2] ?? NaN);
      if (!(face > 0)) throw Error("Degenerate or inverted fan");
    }
  }
  expect(bytes).toBeLessThan(12 * 1024 * 1024);
  expect(summary.triangles).toBeLessThanOrEqual(192000);
  expect(model.facts).toMatchObject({
    bufferBytes: bytes,
    triangles: summary.triangles,
    primaryRadius: 1,
  });
  return { bytes, triangles: summary.triangles, slots };
}

/** @param model - One authored deep-sky asset.
 * @param layer - Optical population, independent of its batch order.
 * @returns Radii reconstructed from the actual vertices of three-plane peaks.
 * Check the normal triad as well: duplicate coincident fans would win a
 * brightness-only check but leave the same disappearing edge-on profile.
 */
function measuredPeaks(model: GalleryModel, layer: string) {
  const mesh = model.meshes.find((m) => m.material === layer);
  if (!mesh?.normals) throw Error("Missing peak population");
  const p = mesh.positions,
    n = mesh.normals;
  const radii = new Map<string, number>();
  const dot = (a: number, b: number) =>
    (n[a] ?? NaN) * (n[b] ?? NaN) +
    (n[a + 1] ?? NaN) * (n[b + 1] ?? NaN) +
    (n[a + 2] ?? NaN) * (n[b + 2] ?? NaN);
  // Five vertices per fan; all three centre coordinates must be bit-identical.
  const same = (a: number, b: number) =>
    p[a] === p[b] && p[a + 1] === p[b + 1] && p[a + 2] === p[b + 2];
  for (let a = 0; a + 44 < p.length; a += 15) {
    if (!same(a, a + 15) || !same(a, a + 30)) continue;
    if (
      !(Math.abs(dot(a, a + 15)) + Math.abs(dot(a, a + 30)) + Math.abs(dot(a + 15, a + 30)) < 1e-5)
    )
      throw Error("Peak does not span three orthogonal planes");
    const radius = Math.hypot(...[0, 1, 2].map((k) => (p[a + k] ?? NaN) - (p[a + 3 + k] ?? NaN)));
    radii.set(p.subarray(a, a + 3).join(","), radius);
    a += 30;
  }
  return radii;
}

it("discovers both builders and checks every complete preset against the actual editor", async () => {
  const { catalog } = await discover({
    "asset-packs/cosmos/gallery.ts": () => Promise.resolve({ default: deepSkyGallery }),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.map((item) => item.key)).toEqual(["cosmos/galaxy", "cosmos/nebula"]);
  for (const item of catalog.items) {
    expect(item.fields.length).toBeGreaterThanOrEqual(30);
    for (const preset of item.presets)
      expect(checkedValues(item, preset.values)).toEqual(preset.values);
  }
});

for (const builder of deepSkyGallery)
  describe(builder.id, () => {
    const base = builder.presets[0]?.values;
    if (!base) throw Error("Missing default");
    const build = (changes: GalleryValues = {}) => builder.build({ ...base, ...changes });

    it("checks all morphologies, measured data, winding and surface partitions", async () => {
      const distinct = new Set<string>();
      for (const preset of builder.presets) {
        const model = await builder.build({ ...preset.values, lod: "mid" });
        inspect(model);
        distinct.add(fingerprint(model));
      }
      expect(distinct.size).toBe(builder.presets.length);
    });
    it("reduces bytes and triangles at each LOD while retaining persistent owners", async () => {
      const near = inspect(await build()),
        mid = inspect(await build({ lod: "mid" })),
        far = inspect(await build({ lod: "far" }));
      for (const key of ["bytes", "triangles"] as const) {
        expect(mid[key]).toBeLessThan(near[key] * 0.5);
        expect(far[key]).toBeLessThan(mid[key] * 0.5);
      }
      for (const slot of far.slots) {
        expect(mid.slots.has(slot)).toBe(true);
        expect(near.slots.has(slot)).toBe(true);
      }
    });
    it("retains resolved high-energy peaks without scaling them like diffuse gas", async () => {
      const layer = builder.id === "galaxy" ? "galaxy.tracers" : "nebula.front";
      const near = measuredPeaks(await build(), layer);
      const far = measuredPeaks(await build({ lod: "far" }), layer);
      // Default seed and sample budget: only the last incomplete page may
      // choose a different peak in the shorter prefix. The prior common
      // diffuse spread was ~2.51×, visibly erasing narrow filament edges.
      expect(near.size).toBe(Math.ceil(11200 / 12));
      expect(far.size).toBe(Math.ceil(1120 / 12));
      let shared = 0;
      for (const [centre, r] of far) {
        const original = near.get(centre);
        if (original === undefined) continue;
        shared++;
        expect(r / original).toBeGreaterThan(1);
        expect(r / original).toBeLessThan(1.7);
      }
      expect(shared).toBeGreaterThanOrEqual(far.size - 1);
    });
    it("preserves scale-free geometry, rotates it and reproduces the same seed", async () => {
      const first = await build({ lod: "far" });
      const again = await build({ lod: "far", radiusLy: 500 });
      expect(again.facts?.radiusLy).toBe(500);
      expect(fingerprint(first)).toBe(fingerprint(again));
      expect(fingerprint(await build({ lod: "far", seed: 0 }))).not.toBe(fingerprint(first));
      const spun = await build({ lod: "far", spinDeg: 117 });
      const r = (m: GalleryModel) => {
        const p = m.meshes[0]?.positions;
        return Math.hypot(p?.[0] ?? NaN, p?.[1] ?? NaN, p?.[2] ?? NaN);
      };
      expect(r(spun)).toBeCloseTo(r(first), 6);
      expect(fingerprint(spun)).not.toBe(fingerprint(first));
    });
    it("bounds extreme realizations without materializing a draw per tracer", async () => {
      const high = Object.fromEntries(
        builder.fields.filter((f) => f.kind === "range").map((f) => [f.key, f.max]),
      );
      const witness = await build(high);
      inspect(witness);
      expect(witness.facts?.populationSamples).toBe(16000);
    });
    it("rejects malformed or off-step drafts before building", () => {
      for (const broken of [
        { samples: 1e9 },
        { seed: 12.000001 },
        { samples: 1201 },
        { seed: NaN },
        { lod: "ultra" },
        { radiusLy: Infinity },
        { extra: true },
      ])
        expect(() => build(broken)).toThrow(RangeError);
      expect(() => builder.build({})).toThrow(RangeError);
    });
    it("does not invent optical hits for omitted features", async () => {
      const values: GalleryValues =
        builder.id === "galaxy"
          ? {
              globularClusterCount: 0,
              dustLaneDensity: 0,
              nebulaDensity: 0,
              bulgeScale: 0,
              haloDensity: 0,
              coreGlow: 0,
            }
          : { dustOpacity: 0, centralSourceCount: 0, starFormationActivity: 0, haze: 0 };
      const reduced = await build({ ...values, lod: "far" });
      expect(reduced.meshes.map((m) => m.material).sort()).toEqual(
        builder.id === "galaxy" ? ["galaxy.starlight", "galaxy.tracers"] : ["nebula.front"],
      );
    });
  });
