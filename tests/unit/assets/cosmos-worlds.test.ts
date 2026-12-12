import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { GalleryBuilder, GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { cosmosRelief } from "@scenurgy/cosmos-pack/geometry";
import { worldsGallery } from "@scenurgy/cosmos-pack/worlds";

/** Tests read only the public recipes; no separate assumptions about hidden mesh ordering. */
function builder(id: string): GalleryBuilder {
  const b = worldsGallery.find((item) => item.id === id);
  if (!b) throw new Error("Missing Cosmos source: " + id);
  return b;
}
const planet = builder("planet"),
  rock = builder("small-body");
function draw(b: GalleryBuilder, overrides: GalleryValues = {}, preset?: string) {
  const choice = preset ? b.presets.find((p) => p.name === preset) : b.presets[0];
  if (!choice) throw new Error("Missing preset");
  return b.build({ ...choice.values, lod: "mid", ...overrides });
}
function mesh(model: GalleryModel, part: string) {
  const result = model.meshes.find((m) => m.part === part);
  if (!result) throw new Error("Missing " + part);
  return result;
}
/** Hash actual linear colours, indices, normals and positions, not just projected metadata. */
function signature(draw: GalleryMesh) {
  const h = createHash("sha256");
  for (const a of [
    draw.positions,
    draw.indices,
    draw.normals,
    draw.colors,
    draw.surfaceMap?.uv,
    draw.surfaceMap?.rgba,
  ])
    if (a) h.update(a);
  return h.digest("hex");
}
function at(a: ArrayLike<number>, i: number) {
  const x = a[i];
  if (x === undefined) throw new Error("Illegal index");
  return x;
}
/** An independent check following the SDK CCW rule: even at extreme deformation no
 * triangle may collapse or point against its averaged vertex normal. */
function inspect(model: GalleryModel) {
  let triangles = 0,
    bytes = 0;
  expect(model.presentation).toBe("space");
  expect(model.facts?.primaryRadius).toBe(1);
  for (const m of model.meshes) {
    const { positions: p, normals: n, indices: i, colors: c } = m;
    if (!n || (!c && !m.surfaceMap) || !m.surfaces?.length)
      throw new Error("Missing streams or semantics: " + m.part);
    expect(i.length % 3).toBe(0);
    expect(i.length).toBeGreaterThan(0);
    if (c) {
      expect(c.length).toBe((p.length / 3) * 4);
      expect(c.every((x) => x >= 0 && x <= 1)).toBe(true);
    }
    if (m.surfaceMap) {
      const { rgba, uv, width, height, alpha } = m.surfaceMap;
      expect(model.facts?.lod).toBe("near");
      expect(c).toBeUndefined();
      expect(width).toBe(m.part === "weather" ? 512 : 1024);
      expect(height).toBe(width / 2);
      expect(!!alpha).toBe(m.part === "weather");
      expect(rgba.byteLength).toBe(width * height * 4);
      expect(uv.length).toBe((p.length / 3) * 2);
      expect(uv.every((v) => v >= 0 && v <= 1)).toBe(true);
      bytes += uv.byteLength + rgba.byteLength;
      // Detect a UV seam bridging almost the full globe, including a pole-fan
      // face with an incorrect single U. One triangle spans at most one sector.
      for (let j = 0; j < i.length; j += 3) {
        const a = at(uv, at(i, j) * 2),
          b = at(uv, at(i, j + 1) * 2),
          d = at(uv, at(i, j + 2) * 2);
        if (Math.max(a, b, d) - Math.min(a, b, d) > 1 / 100)
          throw new Error("Meridian crosses triangle");
      }
      if (!alpha) {
        for (let j = 3; j < rgba.length; j += 4)
          if (rgba[j] !== 255) throw new Error("Unexpected optical hole");
      }
    }
    expect(n.length).toBe(p.length);
    expect(p.every(Number.isFinite)).toBe(true);
    triangles += i.length / 3;
    bytes += i.byteLength + n.byteLength + p.byteLength + (c?.byteLength ?? 0);
    let cursor = 0;
    for (const range of m.surfaces) {
      if (
        !range.part ||
        !range.slot ||
        range.firstIndex !== cursor ||
        range.indexCount <= 0 ||
        range.indexCount % 3 !== 0
      )
        throw new Error("Illegal partition");
      cursor += range.indexCount;
    }
    expect(cursor).toBe(i.length);
    for (let j = 0; j < n.length; j += 3) {
      const norm = at(n, j) ** 2 + at(n, j + 1) ** 2 + at(n, j + 2) ** 2;
      if (!(Math.abs(norm - 1) < 1e-5)) throw new Error("Non-unit normal: " + m.part);
    }
    for (let j = 0; j < i.length; j += 3) {
      const a = at(i, j) * 3,
        b = at(i, j + 1) * 3,
        d = at(i, j + 2) * 3;
      const abx = at(p, b) - at(p, a),
        aby = at(p, b + 1) - at(p, a + 1),
        abz = at(p, b + 2) - at(p, a + 2);
      const acx = at(p, d) - at(p, a),
        acy = at(p, d + 1) - at(p, a + 1),
        acz = at(p, d + 2) - at(p, a + 2);
      const x = aby * acz - abz * acy,
        y = abz * acx - abx * acz,
        z = abx * acy - aby * acx;
      const dot =
        x * (at(n, a) + at(n, b) + at(n, d)) +
        y * (at(n, a + 1) + at(n, b + 1) + at(n, d + 1)) +
        z * (at(n, a + 2) + at(n, b + 2) + at(n, d + 2));
      if (!(dot > 0)) throw new Error("Degenerate or reversed face " + m.part + " @ " + String(j));
    }
  }
  return { triangles, bytes };
}
describe("Cosmos world gallery", () => {
  for (const b of worldsGallery) {
    for (const recipe of b.presets) {
      it(
        b.id +
          " / " +
          recipe.name +
          " covers all LODs with stable owners, bounded streams and deterministic rebuilding",
        async () => {
          expect(Object.keys(recipe.values).sort()).toEqual(b.fields.map((f) => f.key).sort());
          let previous = { triangles: 180000, bytes: 5 * 1024 * 1024 };
          let owners: string[] | undefined;
          for (const lod of ["near", "mid", "far"]) {
            const values = { ...recipe.values, lod };
            const model = await b.build(values),
              cost = inspect(model);
            expect(cost.triangles).toBeLessThan(previous.triangles);
            expect(cost.bytes).toBeLessThan(previous.bytes);
            if (lod !== "near") expect(cost.triangles).toBeLessThan(lod === "mid" ? 10000 : 4000);
            const parts = model.meshes.map((m) => m.part);
            expect(parts).toEqual(owners ?? parts);
            owners = parts;
            previous = cost;
            const repeat = await b.build(values);
            expect(repeat.meshes.map(signature)).toEqual(model.meshes.map(signature));
            expect(repeat.meshes.map((m) => m.surfaces)).toEqual(
              model.meshes.map((m) => m.surfaces),
            );
          }
        },
        15000,
      );
    }
    it(
      b.id +
        " admits both slider endpoints together, defends its allocation budget and rejects malformed choices",
      async () => {
        for (const side of ["min", "max"] as const) {
          const limits = Object.fromEntries(
            b.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[side]]] : [])),
          );
          for (const lod of ["near", "mid", "far"]) {
            const values = { ...limits, lod };
            const model = await draw(b, values);
            const cost = inspect(model);
            expect(cost.triangles).toBeLessThan(180000);
            expect(cost.bytes).toBeLessThan(5 * 1024 * 1024);
          }
        }
        for (const bad of [
          { seed: -1 },
          { seed: 2 ** 32 },
          { seed: 2.2 },
          { radiusM: Infinity },
          { radiusM: NaN },
          { tilt: -181 },
          { lod: "farther" },
          { unknown: 1 },
        ]) {
          expect(() => draw(b, bad)).toThrow(RangeError);
        }
        expect(() => b.build({})).toThrow(RangeError);
      },
      15000,
    );
    it(b.id + " keeps SI scale independent of preview geometry", async () => {
      const a = await draw(b, { radiusM: 1000 }),
        scaled = await draw(b, { radiusM: 2000 });
      expect(a.meshes.map(signature)).toEqual(scaled.meshes.map(signature));
      expect(scaled.facts?.referenceMassKg).toBeCloseTo(Number(a.facts?.referenceMassKg) * 8);
      expect(scaled.facts?.referenceGravityMS2).toBeCloseTo(
        Number(a.facts?.referenceGravityMS2) * 2,
      );
    });
  }
  it("keeps the eight reusable Solar templates in stable gallery order", () => {
    expect(planet.presets.slice(0, 8).map((p) => p.name)).toEqual([
      "Earth",
      "Mercury",
      "Venus",
      "Mars",
      "Jupiter",
      "Saturn",
      "Uranus",
      "Neptune",
    ]);
  });
  it("can independently resolve a dry world, a global sea and a moving coastal threshold", async () => {
    const shared = { clouds: 0, atmosphere: 0, frost: 0, snow: 1 };
    for (const seas of [0, 0.31, 0.76, 1]) {
      const p = mesh(await draw(planet, { ...shared, seas }), "planet");
      const water =
        p.surfaces
          ?.filter((s) => s.part === "planet.ocean" || s.part === "planet.shelf")
          .reduce((k, s) => k + s.indexCount, 0) ?? 0;
      if (seas === 0 || seas === 1) expect(water / p.indices.length).toBe(seas);
      else expect(Math.abs(water / p.indices.length - seas)).toBeLessThan(0.13);
    }
    const a = await draw(planet),
      q = await draw(planet, { clouds: 0.91 });
    expect(signature(mesh(a, "planet"))).toBe(signature(mesh(q, "planet")));
    expect(signature(mesh(a, "weather"))).not.toBe(signature(mesh(q, "weather")));
  });
  it("cuts an actual, spin-invariant annular void and keeps previous moon IDs when a new moon arrives", async () => {
    const setup = {
      ringOpacity: 0.9,
      ringInner: 1.2,
      ringWidth: 1,
      division: 0.5,
      gap: 0.1,
      tilt: 81,
      longitude: -76,
    };
    const a = await draw(planet, { ...setup, moonCount: 2 }),
      b = await draw(planet, { ...setup, moonCount: 6 });
    for (const id of ["moon.0", "moon.1", "planet", "rings.inner", "rings.outer"])
      expect(signature(mesh(a, id))).toBe(signature(mesh(b, id)));
    for (const [id, start, end] of [
      ["rings.inner", 1.2, 1.65],
      ["rings.outer", 1.75, 2.2],
    ] as const) {
      const p = mesh(a, id).positions,
        distances = [];
      for (let i = 0; i < p.length; i += 3)
        distances.push(Math.hypot(at(p, i), at(p, i + 1), at(p, i + 2)));
      expect(Math.min(...distances)).toBeCloseTo(start, 5);
      expect(Math.max(...distances)).toBeCloseTo(end, 5);
    }
  });
  it("keeps a connected primary, secondary and neck at the narrowest allowed contact", async () => {
    const model = await draw(rock, {
      form: "contact",
      neck: 0.87,
      secondary: 0.36,
      depth: 0.2,
      breadth: 0.25,
      impactDepth: 1,
      impacts: 180,
      basin: 0.56,
      seed: 0xffffffff,
    });
    inspect(model);
    const m = mesh(model, "nucleus"),
      parts = m.surfaces?.map((s) => s.part) ?? [];
    for (const label of ["primary", "neck", "secondary"])
      expect(parts.some((x) => x.startsWith("nucleus." + label + "."))).toBe(true);
    // Every undirected edge has two incidents, including both poles and the seam.
    const edges = new Map<number, number>();
    for (let i = 0; i < m.indices.length; i += 3)
      for (let j = 0; j < 3; j++) {
        const a = at(m.indices, i + j),
          b = at(m.indices, i + ((j + 1) % 3)),
          key = 65536 * Math.min(a, b) + Math.max(a, b);
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
    expect(m.positions.length / 3 - edges.size + m.indices.length / 3).toBe(2);
  });
  it("batches fragment identities and bends dust without shifting the ion streamer or nucleus", async () => {
    const a = await draw(rock, { debrisCount: 42 }, "Icy comet"),
      b = await draw(rock, { debrisCount: 42, bend: -0.6 }, "Icy comet");
    expect(mesh(a, "fragments").surfaces).toHaveLength(42);
    for (const id of ["tail.ion", "nucleus", "fragments"])
      expect(signature(mesh(a, id))).toBe(signature(mesh(b, id)));
    expect(signature(mesh(a, "tail.dust"))).not.toBe(signature(mesh(b, "tail.dust")));
    expect(
      (await draw(rock, { activity: 0 }, "Icy comet")).meshes.some((m) =>
        m.part.startsWith("tail."),
      ),
    ).toBe(false);
  });

  it("preserves the exact reference field through a north-first, seam-safe close map", async () => {
    const model = await draw(planet, {
      lod: "near",
      seas: 1,
      frost: 0,
      snow: 1,
      clouds: 0,
      seed: 41,
      continents: 4.2,
      ocean: 0xffffff,
    });
    const body = mesh(model, "planet"),
      map = body.surfaceMap;
    if (!map || !body.normals) throw new Error("Missing close map");
    const { width, height, rgba, uv } = map;
    // The pure ocean recipe is a known analytical probe: .94 plus .19 times
    // the detail field. Check texel centres on both sides of the seam and at
    // both poles against the independent, scalar public kernel.
    for (const row of [0, 1, 77, 201, 303, height - 2, height - 1])
      for (const col of [0, 1, 28, 253, 616, width - 2, width - 1]) {
        const phi = (Math.PI * (row + 0.5)) / height,
          r = Math.sin(phi),
          a = (2 * Math.PI * (col + 0.5)) / width;
        const detail = cosmosRelief(
          [r * Math.cos(a), Math.cos(phi), r * Math.sin(a)],
          41 + 917,
          1,
          4.2 * 4,
        );
        const linear = Math.min(1, 0.94 + 0.19 * detail);
        const expected = 255 * (1.055 * linear ** (1 / 2.4) - 0.055);
        expect(Math.abs(at(rgba, (row * width + col) * 4) - expected)).toBeLessThan(0.6);
      }
    const seam = new Map<number, number>();
    for (let i = 0; i < uv.length; i += 2) {
      if (uv[i] === 0) seam.set(at(uv, i + 1), i / 2);
      if (uv[i] === 1) {
        const left = seam.get(at(uv, i + 1));
        if (left === undefined) throw new Error("Missing meridian partner");
        for (const stream of [body.positions, body.normals]) {
          for (let k = 0; k < 3; k++)
            expect(at(stream, left * 3 + k)).toBe(at(stream, (i * 3) / 2 + k));
        }
      }
    }
    expect(seam.size).toBeGreaterThan(80);
  }, 15000);
  it("retains transparent, translucent and opaque fronts without tinting the planet twice", async () => {
    const a = await draw(planet, { lod: "near" });
    const air = mesh(a, "weather").surfaceMap;
    if (!air?.alpha) throw new Error("Missing coverage map");
    let clear = 0,
      soft = 0,
      opaque = 0,
      transitions = 0;
    for (let i = 3; i < air.rgba.length; i += 4) {
      const alpha = at(air.rgba, i);
      if (alpha === 255) opaque++;
      else if (alpha === 0) clear++;
      else soft++;
      if (i >= 7 && Math.abs(alpha - at(air.rgba, i - 4)) > 60) transitions++;
    }
    expect(Math.min(clear, soft, opaque)).toBeGreaterThan(1000);
    expect(transitions).toBeGreaterThan(1000);
    const mid = await draw(planet, { lod: "mid" });
    expect(mid.meshes.every((m) => !m.surfaceMap && m.colors !== undefined)).toBe(true);
    expect(mesh(a, "weather").colors).toBeUndefined();
  }, 15000);
});
