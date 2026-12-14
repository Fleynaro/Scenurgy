import { describe, it, expect } from "vitest";
import { starlightGallery } from "@scenurgy/cosmos-pack/starlight";
import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";

/** Fail early on a missing public card or a missing default instead of testing empty data. */
function card(id: string) {
  const item = starlightGallery.find((b) => b.id === id);
  const defaults = item?.presets[0]?.values;
  if (!item || !defaults) throw Error("Missing starlight example");
  return {
    item,
    defaults,
    build: async (patch: GalleryValues = {}) => item.build({ ...defaults, ...patch }),
  };
}
const star = card("star"),
  sky = card("star-sky");
const lods = ["near", "mid", "far"];

/** Look up a real constructed draw by its semantic key, not by array position. */
function draw(model: GalleryModel, part: string): GalleryMesh {
  const mesh = model.meshes.find((m) => m.part === part);
  if (!mesh) throw Error("Expected emitted draw: " + part);
  return mesh;
}
/** Check that geometry, ownership and colours agree independently of the builder's counters. */
function inspect(model: GalleryModel) {
  expect(model.presentation).toBe("space");
  let triangles = 0,
    vertices = 0,
    bytes = 0;
  const owners = new Set<string>();
  for (const m of model.meshes) {
    const { indices: t, positions: p, normals: n, colors: c, surfaces } = m;
    expect(m.unlit).toBe(true);
    if (!n || (!c && !m.surfaceMap) || !surfaces) throw Error("Missing optical data");
    expect(n.length).toBe(p.length);
    if (c) {
      expect(c.length).toBe((4 * p.length) / 3);
      expect(c.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)).toBe(true);
    }
    if (m.surfaceMap) {
      const { width, height, rgba, uv } = m.surfaceMap;
      expect(m.part).toBe("star.photosphere");
      expect(c).toBeUndefined();
      expect(m.color).toEqual([1, 1, 1]);
      expect(uv.length).toBe((2 * p.length) / 3);
      expect(uv.every((value) => Number.isFinite(value) && value >= 0 && value <= 1)).toBe(true);
      expect(rgba.length).toBe(4 * width * height);
      expect(rgba.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
      bytes += rgba.byteLength + uv.byteLength;
    }
    expect(t.length).toBeGreaterThan(0);
    expect(t.length % 3).toBe(0);
    let offset = 0;
    for (const r of surfaces) {
      if (
        !r.slot ||
        !r.part ||
        r.firstIndex !== offset ||
        r.indexCount <= 0 ||
        r.indexCount % 3 ||
        owners.has(r.part)
      )
        throw Error("Invalid or duplicate semantic range in " + m.part);
      offset += r.indexCount;
      owners.add(r.part);
    }
    expect(offset).toBe(t.length);
    for (let i = 0; i < p.length; i += 3) {
      const length = Math.hypot(n[i] ?? NaN, n[i + 1] ?? NaN, n[i + 2] ?? NaN);
      if (!(Math.abs(length - 1) < 1e-5)) throw Error("Nonunit normal in " + m.part);
    }
    // One signed cross-product test catches invalid indices, non-finite coordinates,
    // duplicate pole triangles, accidental reflections and inverted tube sections.
    for (let i = 0; i < t.length; i += 3) {
      const a = (t[i] ?? NaN) * 3,
        b = (t[i + 1] ?? NaN) * 3,
        d = (t[i + 2] ?? NaN) * 3;
      const ux = (p[b] ?? NaN) - (p[a] ?? NaN),
        uy = (p[b + 1] ?? NaN) - (p[a + 1] ?? NaN),
        uz = (p[b + 2] ?? NaN) - (p[a + 2] ?? NaN);
      const vx = (p[d] ?? NaN) - (p[a] ?? NaN),
        vy = (p[d + 1] ?? NaN) - (p[a + 1] ?? NaN),
        vz = (p[d + 2] ?? NaN) - (p[a + 2] ?? NaN);
      const nx = (n[a] ?? NaN) + (n[b] ?? NaN) + (n[d] ?? NaN);
      const ny = (n[a + 1] ?? NaN) + (n[b + 1] ?? NaN) + (n[d + 1] ?? NaN);
      const nz = (n[a + 2] ?? NaN) + (n[b + 2] ?? NaN) + (n[d + 2] ?? NaN);
      const facing = nx * (uy * vz - uz * vy) + ny * (uz * vx - ux * vz) + nz * (ux * vy - uy * vx);
      if (!(facing > 0)) throw Error("Invalid triangle in " + m.part);
    }
    triangles += t.length / 3;
    vertices += p.length / 3;
    bytes += p.byteLength + t.byteLength + n.byteLength + (c?.byteLength ?? 0);
  }
  return { triangles, vertices, bytes, ranges: owners.size };
}

/** Maximum/minimum controls use the actual public dial definitions, not stale fixture bounds. */
function extreme(b: GalleryBuilder, key: "min" | "max"): GalleryValues {
  return Object.fromEntries(b.fields.map((f) => [f.key, f.kind === "range" ? f[key] : "near"]));
}

describe("Cosmos starlight gallery", () => {
  it("keeps public IDs and full independent examples", () => {
    expect(starlightGallery.map((b) => b.id)).toEqual(["star", "star-sky"]);
    for (const b of starlightGallery) {
      const keys = b.fields.map((f) => f.key).sort();
      expect(keys.length).toBeGreaterThanOrEqual(24);
      expect(new Set(keys).size).toBe(keys.length);
      for (const p of b.presets) expect(Object.keys(p.values).sort()).toEqual(keys);
    }
  });
  for (const b of starlightGallery) {
    for (const p of b.presets)
      it(b.id + ": " + p.name + " has three valid descending optical budgets", async () => {
        let previous = { triangles: Infinity, bytes: Infinity, vertices: Infinity };
        for (const lod of lods) {
          const model = await b.build({ ...p.values, lod });
          const costs = inspect(model);
          expect(model.meshes.every((m) => Boolean(m.background) === (b.id === "star-sky"))).toBe(
            true,
          );
          expect(costs.triangles).toBeLessThan(previous.triangles);
          expect(costs.vertices).toBeLessThan(previous.vertices);
          expect(costs.bytes).toBeLessThan(previous.bytes);
          previous = costs;
        }
      });
    it(b.id + ": validates direct calls before allocating", async () => {
      const c = card(b.id);
      for (const patch of [
        { seed: -1 },
        { seed: NaN },
        { seed: 1.0000001 },
        { seed: 0x100000000 },
        { lod: "extra" },
        { imaginary: true },
      ]) {
        await expect(c.build(patch)).rejects.toThrow(RangeError);
      }
      await expect(Promise.resolve().then(() => b.build({}))).rejects.toThrow(RangeError);
    });
    it(b.id + ": checks lower and upper bounds including all companions and loops", async () => {
      inspect(await b.build(extreme(b, "min")));
      const cost = inspect(await b.build(extreme(b, "max")));
      expect(cost).toEqual(
        b.id === "star"
          ? { triangles: 144648, vertices: 75159, bytes: 5738112, ranges: 108 }
          : { triangles: 296960, vertices: 308865, bytes: 15918120, ranges: 32001 },
      );
    });
  }
  it("derives thermal facts independently of spin, optical layers, LOD and filter", async () => {
    const a = await star.build({ lod: "far", solarFilter: 0 });
    const b = await star.build({ lod: "mid", massSolar: 2, radiusSolar: 20, flattening: 0.2 });
    expect(a.facts?.primaryRadius).toBe(1);
    expect(b.facts?.primaryRadius).toBe(1);
    expect(a.facts?.luminositySolar).toBe(1);
    expect(b.facts?.luminositySolar).toBe(400);
    expect(a.facts?.peakWavelengthNm).toBeCloseTo(502, 0);
    expect(Number(b.facts?.surfaceGravityMS2) / Number(a.facts?.surfaceGravityMS2)).toBeCloseTo(
      2 / 400,
      8,
    );
  });
  it("omits absent features, and cool and hot stars emit opposite channel biases", async () => {
    const quiet = {
      lod: "far",
      prominenceCount: 0,
      coronaBrightness: 0,
      limbDarkening: 0,
      spotCoverage: 0,
      faculaBrightness: 0,
      solarFilter: 0,
    };
    const cool = await star.build({ ...quiet, effectiveTemperatureK: 2800 });
    const hot = await star.build({ ...quiet, effectiveTemperatureK: 35000 });
    expect(cool.meshes.length).toBe(1);
    const m = draw(cool, "star.photosphere");
    expect(m.surfaces?.map((s) => s.part)).toEqual(["star.photosphere.quiet"]);
    expect(m.surfaceMap?.rgba[0]).toBeGreaterThan(m.surfaceMap?.rgba[2] ?? NaN);
    const n = draw(hot, "star.photosphere");
    expect(n.surfaceMap?.rgba[2]).toBeGreaterThan(n.surfaceMap?.rgba[0] ?? NaN);
  });
  it("bounds the real stellar map and triangle costs and never interpolates through the U seam", async () => {
    for (const [lod, width, triangles, bytes] of [
      ["near", 1024, 82080, 4160064],
      ["mid", 512, 21856, 1090920],
      ["far", 256, 4240, 244792],
    ] as const) {
      const model = await star.build({ lod });
      expect(inspect(model)).toMatchObject({ triangles, bytes });
      const body = draw(model, "star.photosphere");
      const map = body.surfaceMap;
      if (!map) throw Error("Expected a surface map");
      expect([map.width, map.height]).toEqual([width, width / 2]);
      for (const row of [0, map.height - 1]) {
        const start = 4 * row * width;
        // All longitudes at each pole represent exactly one physical point.
        expect(
          map.rgba
            .subarray(start, start + 4 * width)
            .every((value, i) => value === map.rgba[start + (i % 4)]),
        ).toBe(true);
      }
      // UV meridians are duplicated, not welded. No triangle takes a shortcut
      // across an entire atlas while interpolating a +/- one-cell neighbourhood.
      const t = body.indices,
        uv = map.uv;
      let span = 0;
      for (let k = 0; k < t.length; k += 3) {
        const a = uv[2 * (t[k] ?? NaN)] ?? NaN,
          b = uv[2 * (t[k + 1] ?? NaN)] ?? NaN,
          c = uv[2 * (t[k + 2] ?? NaN)] ?? NaN;
        span = Math.max(span, Math.max(a, b, c) - Math.min(a, b, c));
      }
      expect(span).toBeLessThanOrEqual(1 / ((width * 192) / 1024) + 1e-6);
    }
  });
  it("bakes seeded convection smaller than a geometry cell, with no forced grain on a quiet star", async () => {
    const settings = {
      segments: 64,
      lod: "mid",
      spotCoverage: 0,
      faculaBrightness: 0,
      supergranulation: 0,
    };
    const pixels = async (patch: GalleryValues) => {
      const map = draw(await star.build({ ...settings, ...patch }), "star.photosphere").surfaceMap;
      if (!map) throw Error("Expected stellar granules");
      return map.rgba;
    };
    const a = await pixels({}),
      same = await pixels({ azimuthDeg: 52, inclinationDeg: -32 }),
      other = await pixels({ seed: 45 }),
      quiet = await pixels({ granulation: 0 });
    expect(a.every((x, i) => x === same[i])).toBe(true);
    expect(a.some((x, i) => x !== other[i])).toBe(true);
    expect(quiet.every((value, i) => value === quiet[i % 4])).toBe(true);
    // Even with 32 meridians at mid detail the image should vary within a
    // 16-texel triangle edge. Avoid a snapshot tied to a specific engine's gamma.
    let detail = 0;
    for (let i = 4; i < a.length; i += 4) detail += Math.abs((a[i + 1] ?? 0) - (a[i - 3] ?? 0));
    expect(detail / (a.length / 4)).toBeGreaterThan(6);
  });
  // Every topology/LOD pair has its own winding oracle and timeout. A slow
  // near-tier texture build must not prevent inspection of the other five.
  for (const lod of lods) {
    it.each([
      { shape: "maximum-height needles", prominenceHeight: 0.65, prominenceSpanDeg: 1 },
      { shape: "wide, low arches", prominenceHeight: 0.01, prominenceSpanDeg: 40 },
    ])("keeps windings for $shape at " + lod, async ({ prominenceHeight, prominenceSpanDeg }) => {
      inspect(
        await star.build({
          segments: 64,
          prominenceCount: 96,
          prominenceHeight,
          prominenceSpanDeg,
          filamentRadius: 0.006,
          limbDarkening: prominenceSpanDeg === 1 ? 0.68 : 0,
          lod,
        }),
      );
    });
  }
  it("retains each surviving direction and address through resampling or enabling companions", async () => {
    const v = { systems: 256, binaryFraction: 0, skyRadius: 5 };
    const single = draw(await sky.build(v), "sky.catalogue");
    const pairs = draw(
      await sky.build({ ...v, lod: "far", binaryFraction: 1, separationDeg: 2 }),
      "sky.catalogue",
    );
    expect(pairs.surfaces).toHaveLength(128);
    for (let i = 0; i < 64; i++) {
      const a = i * 9 * 3,
        b = i * 2 * 5 * 3;
      const first = pairs.positions.slice(b, b + 3),
        second = pairs.positions.slice(b + 15, b + 18);
      expect(first).toEqual(single.positions.slice(a, a + 3));
      expect(pairs.surfaces?.[2 * i]?.part).toBe(single.surfaces?.[i]?.part);
      const cosine = first.reduce((s, x, j) => s + x * (second[j] ?? NaN), 0) / 25;
      expect((Math.acos(cosine) * 180) / Math.PI).toBeCloseTo(2, 3);
    }
  });
  it("never introduces a solid sky; the catalogue is deterministic and the dial changes the distribution", async () => {
    const v = { systems: 512, seed: 710, discFraction: 0, binaryFraction: 0 };
    const a = await sky.build(v),
      b = await sky.build(v),
      c = await sky.build({ ...v, discFraction: 1, airglow: 0 });
    const ribbon = draw(a, "sky.unresolved");
    expect(ribbon.colors?.every((x, i) => i % 4 !== 3 || x <= 0.351)).toBe(true);
    expect(c.meshes).toHaveLength(1);
    const points = draw(a, "sky.catalogue");
    expect(points.positions).toEqual(draw(b, "sky.catalogue").positions);
    expect(points.colors).toEqual(draw(b, "sky.catalogue").colors);
    expect(points.positions).not.toEqual(draw(c, "sky.catalogue").positions);
  });
});
