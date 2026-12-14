import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  type PreparedAsset,
  type ProviderData,
  type GalleryBuilder,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeLambdaParameters,
  linkLambda,
  lambdaAnchors,
  lambdaDesign,
  lambdaInspectionManifest,
  lambdaProvider,
  lambdaFields,
} from "@scenurgy/star-wars-pack/spacecraft/lambda";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";
/** Pin the inspection edition; never mutate a live save. */
async function setup() {
  const manifest = await lambdaInspectionManifest();
  const pin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const scope = { setting: starWarsSetting };
  const operation = new AssetRegistry(catalog, [linkLambda(pin)]).open(
    "star-wars:LambdaShuttle",
    lambdaProvider,
    scope,
  );
  const frame = parseDurableId("fixture:flight", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    writerEpoch: 1,
    revision: 0,
    branch: parseLocalId("root", ""),
    job: parseLocalId("lambda", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "bay/lambda",
    seed: parseWorldSeed(65),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-32, -32, -32], max: [32, 32, 32] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}
/** @param prepared - SDK output, not geometry internals. @returns A parked clearance oracle.
 * Invert each pitched or rolled box exactly. Overlapping 283 mm spheres at
 * <=50 mm intervals enclose a 280 mm radius, 1.78 m standing capsule.
 * Include a 40 mm allowance for anti-slip bars and the slope transition.
 * This does not simulate Havok movement or ladder animation. */
function obstruction(prepared: PreparedAsset) {
  const { parts, colliders } = prepared.construction;
  const origins = new Map<string, number[]>();
  for (const part of parts) {
    expect(part.pose.rotation).toEqual([0, 0, 0, 1]);
    const offset = part.parent ? origins.get(part.parent) : [0, 0, 0];
    if (!offset) throw Error("missing parent");
    origins.set(
      part.id,
      part.pose.position.map((v, i) => v + (offset[i] ?? NaN)),
    );
  }
  const solids = colliders.map((c) => {
    if (c.response !== "solid" || c.shape.kind !== "box") throw Error("Unexpected collider");
    const centre = origins.get(c.part);
    if (!centre) throw Error("missing owner");
    const [x = NaN, y = NaN, z = NaN] = c.pose.position.map((v, i) => v + (centre[i] ?? NaN));
    const [s, q, r, w] = c.pose.rotation;
    if (q !== 0 || (s !== 0 && r !== 0) || !Number.isFinite(x + y + z))
      throw Error("Not an axial tilt");
    const [width, height, length] = c.shape.size;
    return {
      id: c.id,
      x,
      y,
      z,
      c: 1 - 2 * s * s,
      roll: 1 - 2 * r * r,
      rs: 2 * r * w,
      s: 2 * s * w,
      w: width / 2,
      h: height / 2,
      d: length / 2,
    };
  });
  return (x: number, y: number, z: number) => {
    for (const b of solids) {
      for (let i = 0; i <= 25; i++) {
        const dy = y + 0.04 + 0.28 + (1.22 * i) / 25 - b.y,
          dz = z - b.z;
        const xx = x - b.x,
          dx = Math.max(Math.abs(b.roll * xx + b.rs * dy) - b.w, 0),
          h = Math.max(Math.abs(b.c * b.roll * dy - b.rs * xx + b.s * dz) - b.h, 0),
          l = Math.max(Math.abs(b.c * dz - b.s * dy) - b.d, 0);
        if (dx * dx + h * h + l * l < 0.283 ** 2) return b.id;
      }
    }
    return undefined;
  };
}
/** @param all - Indexed render batches, not collision proxies.
 * @param min - First corner. @param max - Opposite corner.
 * Conservative separation: check the three box axes and the facet normal.
 * A rejected box is inconclusive, a clear one excludes even tiny fittings. */
function clearBox(all: ReturnType<typeof draws>, min: readonly number[], max: readonly number[]) {
  for (const { mesh, range, part } of all) {
    for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
      const a = 3 * (mesh.indices[i] ?? NaN),
        b = 3 * (mesh.indices[i + 1] ?? NaN),
        c = 3 * (mesh.indices[i + 2] ?? NaN);
      let clear = false;
      for (let axis = 0; axis < 3; axis++) {
        const u = mesh.positions[a + axis] ?? NaN,
          v = mesh.positions[b + axis] ?? NaN,
          w = mesh.positions[c + axis] ?? NaN;
        if (Math.min(u, v, w) > (max[axis] ?? NaN) || Math.max(u, v, w) < (min[axis] ?? NaN)) {
          clear = true;
          break;
        }
      }
      if (!clear) {
        // A raked windshield has a large empty corner inside its bounding box.
        const delta = (j: number, k: number) =>
          (mesh.positions[j + k] ?? NaN) - (mesh.positions[a + k] ?? NaN);
        let distance = 0,
          radius = 0;
        for (let j = 0; j < 3; j++) {
          const u = (j + 1) % 3,
            v = (j + 2) % 3,
            n = delta(b, u) * delta(c, v) - delta(c, u) * delta(b, v);
          const lo = min[j] ?? NaN,
            hi = max[j] ?? NaN;
          distance += n * ((hi + lo) / 2 - (mesh.positions[a + j] ?? NaN));
          radius += (Math.abs(n) * (hi - lo)) / 2;
        }
        clear = Math.abs(distance) > radius + 1e-8;
      }
      if (!clear) throw Error("Optical obstruction: " + part + " in " + min.join(","));
    }
  }
}
it("makes a real through-opening and keeps a standing route from the apron to the aisle and both flight-deck approaches", async () => {
  const { prepare, build } = await setup();
  for (const [run, treadWidth, treads] of [
    [5.1, 1.3, 13],
    [5.45, 1.62, 18],
    [5.25, 1.5, 15],
  ] as const) {
    const p = { gear: true, fold: 100, ramp: 100, run, treadWidth, treads },
      a = lambdaAnchors(p);
    const recipe = await prepare(p),
      draw = draws(recipe, await build(recipe, 0)),
      blocked = obstruction(recipe);
    expect(a.foot).toEqual([0, 0, 0.25 + run]);
    expect(a.deck).toEqual([0, 0, 0]);
    expect(extents(draw, 1)[0]).toBeCloseTo(0, 5);
    for (const x of [-0.26, 0.013, 0.26]) {
      for (let i = 0; i < 340; i++) {
        const z = 8.7 - i * 0.048,
          y = 2.6 * Math.max(0, Math.min(1, (0.25 + run - z) / run));
        expect(blocked(x, y, z), "approach " + String(z)).toBeUndefined();
      }
      // Check optical headroom at actual tread elevations on both sides of the lip.
      for (let i = 0; i < treads; i++) {
        const y = 2.6 * (1 - i / treads),
          z = 0.25 + (run * (i + 0.5)) / treads;
        const contact = axisHit(draw, x, z, 1, 1, y + 0.03);
        expect(contact?.part).toBe("tread" + String(i));
        expect(contact?.height).toBeCloseTo(y, 5);
        for (const edge of [0.001, 0.501, 0.999]) {
          const station = 0.25 + (run * (i + edge)) / treads;
          const underfoot = axisHit(draw, x, station, 1, 1, y + 0.041),
            overhead = axisHit(draw, x, station, 1, -1, y + 0.041);
          expect((overhead?.height ?? NaN) - (underfoot?.height ?? NaN)).toBeGreaterThan(1.86);
        }
      }
      for (const station of [4.9 - 1e-4, 4.9 + 1e-4]) {
        const h = axisHit(draw, x, station, 1, 1, 1.38),
          lintel = axisHit(draw, x, station, 1, -1, 1.38);
        expect((lintel?.height ?? NaN) - (h?.height ?? NaN)).toBeGreaterThan(1.86);
      }
    }
    // From the sill, skirt the open stair, and approach the forward consoles.
    for (const k of [-1, 1]) {
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        expect(blocked(k * 1.17 * t, 2.6, -0.113)).toBeUndefined();
        expect(blocked(k * 1.17, 2.6, -0.113 + t * 5.463)).toBeUndefined();
        expect(blocked(k * 1.17 * t, 2.6, 5.35)).toBeUndefined();
        expect(blocked(0, 2.6, 5.35 + 2.58 * t)).toBeUndefined();
      }
      const x = 1.17 * k;
      clearBox(draw, [x - 0.28, 2.65, -0.39], [x + 0.28, 4.42, 5.63]);
      clearBox(draw, [-0.28, 2.65, 5.07], [0.28, 4.42, 7.97]);
    }
    clearBox(draw, [-0.28, 2.65, -7.78], [0.28, 4.42, 0.13]);
    const closed = await prepare({ ...p, ramp: 0 }),
      solid = draws(closed, await build(closed, 0));
    expect(axisHit(solid, 0.19, 3.4, 1, -1, 0.12)?.part).toMatch(/^apron/);
    expect(axisHit(draw, 0.19, 3.4, 1, -1, 0.12)?.height).toBeLessThan(1.35);
    expect(obstruction(closed)(0, 1.2, 3.4)).toBe("apron.solid");
    expect(solid.some((o) => o.part.startsWith("tread"))).toBe(false);
  }
}, 20000);
it("moves both rigid wings around fixed bearings while the dorsal and cockpit stay in place", async () => {
  const { prepare, build } = await setup();
  let base: number[] | undefined, fin: [number, number] | undefined;
  for (const fold of [0, 24, 50, 76, 100]) {
    const p = { fold, ramp: fold },
      a = lambdaAnchors(p),
      recipe = await prepare(p),
      g = draws(recipe, await build(recipe, 0));
    const dorsal = extents(
      g.filter((o) => o.part === "dorsal"),
      1,
    );
    expect(dorsal).toEqual(fin ?? dorsal);
    fin = dorsal;
    const left = extents(
        g.filter((o) => o.part === "port.wing"),
        0,
      ),
      right = extents(
        g.filter((o) => o.part === "starboard.wing"),
        0,
      );
    expect(left).toEqual([-right[1], -right[0]]);
    const blade = g.find((o) => o.part === "starboard.wing");
    if (!blade) throw Error("missing foil");
    const r: number[] = [];
    for (let i = blade.range.firstIndex; i < blade.range.firstIndex + blade.range.indexCount; i++) {
      const j = (blade.mesh.indices[i] ?? NaN) * 3;
      r.push(
        Math.hypot(
          (blade.mesh.positions[j] ?? NaN) - a.right[0],
          (blade.mesh.positions[j + 1] ?? NaN) - a.right[1],
        ),
      );
    }
    if (base)
      r.forEach((v, i) => {
        expect(v).toBeCloseTo(base?.[i] ?? NaN, 4);
      });
    else base = r;
    const height = extents(
      g.filter((o) => o.part === "port.wing"),
      1,
    );
    if (!fold) expect(height[0]).toBeLessThan(-8);
    if (fold === 100) expect(height[1]).toBeGreaterThan(19);
    if (fold === 50) expect(right[1]).toBeGreaterThan(20);
    if (fold > 0) {
      const tread = g.filter((o) => o.part === "tread14");
      expect(extents(tread, 1)[0]).toBeCloseTo(2.6 * (1 - fold / 100), 4);
    }
  }
}, 15000);
it("matches the six crew stations, aisle, sealed cargo and two banks of six passenger seats without adding another person", async () => {
  const { prepare, build } = await setup();
  const recipe = await prepare({ opacity: 67 }),
    g = draws(recipe, await build(recipe, 0)),
    a = lambdaAnchors();
  expect(g.filter((o) => /\.passenger\d$/.test(o.part))).toHaveLength(12);
  expect(g.filter((o) => /\.crew\d$/.test(o.part))).toHaveLength(4);
  expect(g.filter((o) => /\.hatch\d$/.test(o.part))).toHaveLength(8);
  for (const [seat, id] of [
    [a.seat, "pilot"],
    [a.copilot, "copilot"],
  ] as const) {
    if (!seat) throw Error("missing seat");
    const [x, y, z] = seat;
    expect(axisHit(g, x, z, 1, 1, y + 0.38)?.part).toBe(id);
    const visor = axisHit(g, x, y + 0.87, 2, -1, z);
    expect(visor?.part).toBe("visor");
    expect(recipe.construction.slots.find((o) => o.part === visor?.part)?.optical).toMatchObject({
      kind: "transmissive",
      transmittance: 1 - 0.67,
    });
  }
  expect(axisHit(g, 2.124, 8.31, 1, -1, 0)?.part).toBe("starboard.hood");
  expect(axisHit(g, 0.16, -1.21, 1, 1, 4)?.part).toBe("service.lid");
});
it("preserves exterior and semantic ownership at all LODs; no internal furnishings in the bare or distant variant", async () => {
  const { prepare, build } = await setup();
  const full = await prepare(),
    bare = await prepare({ interior: false });
  expect(starWarsManifest.symbols.some((s) => s.id === lambdaDesign)).toBe(false);
  expect(lambdaAnchors({ interior: false }).seat).toBeUndefined();
  expect(lambdaAnchors({ ramp: 99, gear: true, fold: 100 }).foot).toBeUndefined();
  let prev = 36000;
  for (const level of [0, 1, 2]) {
    const mesh = await build(full, level),
      g = draws(full, mesh),
      light = draws(bare, await build(bare, level));
    expect(validateBuiltAsset(full, mesh).bytes).toBeLessThan(2808000);
    expect(light.find((o) => o.part === "pilot")).toBeUndefined();
    if (level === 2)
      expect(g.some((o) => o.part === "pilot" || o.part.includes(".passenger"))).toBe(false);
    expect(new Set(g.map((o) => o.part))).toEqual(
      new Set(full.construction.lods[level]?.exactParts),
    );
    expect(mesh.geometry.length).toBeLessThanOrEqual(14);
    expect(triangleCount(mesh)).toBeLessThan(prev);
    prev = triangleCount(mesh);
    for (const axis of [0, 1, 2] as const) expect(extents(g, axis)).toEqual(extents(light, axis));
  }
}, 16000);
it("stresses the staged card at every LOD, endpoint and independent off-preset deployments", async () => {
  const card: GalleryBuilder | undefined = cards.find((c) => c.id === "lambda");
  if (!card) throw Error("missing card");
  expect(lambdaFields.length).toBe(46);
  const preset = card.presets[0];
  if (!preset) throw Error("no presets");
  const ranges = card.fields.filter((field) => field.kind === "range");
  const lo = Object.fromEntries(ranges.map((r) => [r.key, r.min])),
    hi = Object.fromEntries(ranges.map((r) => [r.key, r.max]));
  for (const vals of [
    ...card.presets.map((c) => c.values),
    { ...preset.values, ...lo },
    { ...preset.values, ...hi, gear: true },
  ]) {
    let prev = 36000;
    for (const lod of ["near", "mid", "far"]) {
      const m = await card.build(checkedGalleryValues(card, { ...vals, lod }));
      expect(m.stage?.profile).toBe(vals.gear ? "deck" : "orbit");
      const count = m.meshes.reduce((n, b) => n + b.indices.length / 3, 0);
      expect(count).toBeLessThan(prev);
      prev = count;
    }
  }
  for (let i = 0; i < 51; i++) {
    const m = await card.build(
      checkedGalleryValues(card, {
        ...preset.values,
        lod: ["near", "mid", "far"][i % 3] ?? "near",
        fold: (i * 27) % 101,
        ramp: (i * 9) % 101,
        treads: 13 + (i % 6),
        gear: i % 7 === 2,
        interior: i % 5 !== 1,
        auxiliary: i % 3,
        passengers: i % 8,
        panels: i % 4 !== 2,
        vents: 6 + (i % 15),
        run: 5.1 + 0.01 * (i % 36),
        racks: 2 + (i % 4),
        wingLength: 11 + 0.1 * (i % 41),
        finSweep: 4.1 + 0.05 * (i % 54),
        wear: i % 101,
      }),
    );
    expect(m.meshes.length).toBeLessThanOrEqual(14);
  }
}, 65000);
it("does not turn edits into a preset lookup; rejects malformed replay, unsupported LOD and exhausted work", async () => {
  const { operation, token, control, prepare, build } = await setup();
  const prepared = await prepare(),
    paint = await prepare({ ivory: 0x125633, polish: 23 });
  expect(prepared.digest).not.toBe(paint.digest);
  expect(geometryDigest(await build(prepared, 0))).toBe(geometryDigest(await build(paint, 0)));
  for (const bad of [
    null,
    { ramp: 102 },
    { treadWidth: -0.1 },
    { ribs: 4.3 },
    { grey: 1.073 },
    { gear: 0 },
    { fold: NaN },
    { style: "red" },
  ])
    expect(() => decodeLambdaParameters(bad)).toThrow();
  const input = { prepared, token, level: 0, budget };
  expect(decodeLambdaParameters({ ramp: 1e-10 }).ramp).toBe(0);
  await build(await prepare({ ramp: 0.001, treads: 18 }), 0);
  await build(await prepare({ ramp: 99.999, treads: 17 }), 0);
  const incomplete = { ...prepared, parameters: { design: lambdaDesign, nose: 2.9 } };
  await expect(operation.build({ ...input, prepared: incomplete }, control)).rejects.toThrow();
  expect(await operation.build({ ...input, level: 3 }, control)).toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  expect(
    await operation.build({ ...input, budget: { ...budget, work: 1 } }, control),
  ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  await expect(operation.build(input, { signal: AbortSignal.abort() })).rejects.toThrow();
});
it("slopes the entire bow while keeping the front approach, eye rays and twin recessed fairings clear", async () => {
  const { prepare, build } = await setup();
  for (const p of [
    { ramp: 100, fold: 100, gear: true },
    { nose: 1.85, beak: 3.15 },
    { nose: 3.85, beak: 4.4 },
  ]) {
    const q = decodeLambdaParameters(p),
      a = lambdaAnchors(p);
    const end = 9.62 + q.nose;
    const plan = await prepare(p);
    for (const lod of [0, 1, 2]) {
      const g = draws(plan, await build(plan, lod));
      const top = (z: number) => axisHit(g, 0.071, z, 1, 1, 8)?.height ?? NaN;
      const shoulder = top(4.92),
        crown = top(7.41),
        edge = top(end - 0.019);
      expect(shoulder).toBeGreaterThan(6);
      expect(shoulder - crown).toBeGreaterThan(0.455);
      expect(crown - edge).toBeGreaterThan(2.88);
      expect(edge).toBeLessThan(2.5);
      // The aft and forward ends of the lateral ridge must descend together;
      // a steeper windscreen alone cannot satisfy the two side section probes.
      const cheek = (z: number) => axisHit(g, 2.474, z, 1, -1, 0)?.height ?? NaN;
      expect(cheek(5.15) - cheek(9.334)).toBeGreaterThan(0.4);
      clearBox(g, [-0.35, 0.01, 5.86], [0.35, 1.9, end + 0.15]);
      for (const seat of [a.seat, a.copilot]) {
        if (!seat) throw Error("missing seat");
        const [x, y, z] = seat;
        expect(axisHit(g, x, y + 0.87, 2, -1, z)?.part).toBe("visor");
      }
      for (const k of [-1, 1]) {
        const x = 5.58 * k;
        const inside = axisHit(g, x + k * 1.046, 3.682, 2, 1, 4);
        const lip = axisHit(g, x + k * 1.248, 3.682, 2, 1, 4);
        expect((lip?.height ?? NaN) - (inside?.height ?? NaN)).toBeGreaterThan(1.15);
        expect(inside?.part).toContain("socket");
      }
    }
  }
}, 25000);
