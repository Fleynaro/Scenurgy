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
  decodeFiresprayParameters,
  linkFirespray,
  firesprayAnchors,
  firesprayDesign,
  firesprayInspectionManifest,
  firesprayProvider,
  firesprayFields,
} from "@scenurgy/star-wars-pack/spacecraft/slave-i";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** Pin the opt-in inspection edition; never mutate the live save lock. */
async function setup() {
  const manifest = await firesprayInspectionManifest();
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
  const operation = new AssetRegistry(catalog, [linkFirespray(pin)]).open(
    "star-wars:FiresprayPatrolCraft",
    firesprayProvider,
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
    job: parseLocalId("firespray", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "bay/firespray",
    seed: parseWorldSeed(65),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, -16, -16], max: [32, 32, 32] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}
/** @param prepared - SDK output, not geometry internals. @returns A parked
 * clearance oracle. The orientation of each pitched box is inverted exactly.
 * A chain of overlapping 283 mm spheres at <=50 mm intervals encloses a
 * 280 mm radius, 1.78 m standing capsule (hypot(.28,.025) < .283).
 * Include the 40 mm allowance for anti-slip bars and the slope transition.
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
    if (q !== 0 || r !== 0 || !Number.isFinite(x + y + z)) throw Error("Not an X pitch");
    const [width, height, length] = c.shape.size;
    return {
      id: c.id,
      x,
      y,
      z,
      c: 1 - 2 * s * s,
      s: 2 * s * w,
      w: width / 2,
      h: height / 2,
      d: length / 2,
    };
  });
  return (x: number, y: number, z: number) => {
    for (const b of solids) {
      const dx = Math.max(Math.abs(x - b.x) - b.w, 0);
      if (dx > 0.283) continue;
      for (let i = 0; i <= 25; i++) {
        const dy = y + 0.04 + 0.28 + (1.22 * i) / 25 - b.y,
          dz = z - b.z;
        const h = Math.max(Math.abs(b.c * dy + b.s * dz) - b.h, 0),
          l = Math.max(Math.abs(b.c * dz - b.s * dy) - b.d, 0);
        if (dx * dx + h * h + l * l < 0.283 ** 2) return b.id;
      }
    }
    return undefined;
  };
}
/** @param all - Indexed render batches, not the collision proxies.
 * @param min - First corner of an empty passage. @param max - Opposite corner.
 * Conservative separation: even the per-triangle bounds must miss the
 * specified swept box. This also tests small fittings without colliders. */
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
      if (!clear) throw Error("Optical obstruction: " + part + " in " + min.join(","));
    }
  }
}
it("fits a standing visitor from the ground through the hold and up the open well; shut leaves stop both collision and optical rays", async () => {
  const { prepare, build } = await setup();
  for (const [width, run, ladderWidth] of [
    [1.92, 5.45, 0.68],
    [2.44, 6.75, 0.92],
    [2.07, 6.147, 0.821],
  ] as const) {
    const params = { gear: true, door: 100, width, run, ladderWidth, cargo: 3, lockers: 6 };
    const prepared = await prepare(params),
      all = draws(prepared, await build(prepared, 0)),
      blocked = obstruction(prepared);
    const { threshold, foot, upper, ladder } = firesprayAnchors(params);
    if (!foot || !upper || !ladder) throw Error("Missing boarding stations");
    const [, floor, sill] = threshold.position,
      [, deck, well] = upper.position;
    expect(foot.position).toEqual([0, 0, sill + run]);
    expect(extents(all, 1)[0]).toBeCloseTo(0, 6);
    for (const x of [-0.33, 0, 0.33]) {
      for (let i = 0; i <= 150; i++) {
        const z = foot.position[2] - ((foot.position[2] - well) * i) / 150;
        const y = floor * Math.min(1, (foot.position[2] - z) / run);
        expect(blocked(x, y, z), "approach " + String(z)).toBeUndefined();
      }
      for (const i of [0.05, 0.25, 0.45, 0.65, 0.85, 0.95]) {
        const contact = axisHit(all, x, sill + run * i, 1, 1, floor * (1 - i) + 0.11);
        expect(contact?.part).toMatch(/^ramp/);
        expect(Math.abs((contact?.height ?? NaN) - floor * (1 - i))).toBeLessThan(0.019);
      }
      expect(axisHit(all, x, floor + 1.32, 2, 1, sill + 0.3)?.height).toBeLessThan(-3.7);
      expect(axisHit(all, x, well, 1, -1, floor + 1.3)?.height).toBeGreaterThan(deck + 1.77);
    }
    // Turn away from the ladder grips on the way to starboard. Verify
    // continuous empty volumes, including trim, not just probes at eye level.
    const turn = well + 0.31;
    clearBox(all, [-0.61, floor + 0.04, well - 0.28], [0.61, floor + 1.82, sill + 0.22]);
    clearBox(all, [-0.28, floor + 0.04, well - 0.28], [0.28, deck + 1.82, turn + 0.28]);
    clearBox(all, [-0.28, deck + 0.04, turn - 0.28], [1.47, deck + 1.82, turn + 0.28]);
    clearBox(all, [0.91, deck + 0.04, turn - 0.28], [1.47, deck + 1.82, well + 2.44]);
    for (let i = 0; i <= 55; i++) {
      const k = i / 55;
      expect(blocked(0, floor + k * (deck - floor), well)).toBeUndefined();
      expect(blocked(0, deck, well + (turn - well) * k)).toBeUndefined();
      expect(blocked(k * 1.19, deck, turn)).toBeUndefined();
      expect(blocked(1.19, deck, turn + 1.85 * k)).toBeUndefined();
    }
    const closed = await prepare({ ...params, door: 0 }),
      closedDraw = draws(closed, await build(closed, 0));
    expect(obstruction(closed)(0, floor, sill)).toContain("leaf");
    expect(axisHit(closedDraw, 0.021, 2.62, 2, 1, sill + 0.3)?.part).toContain("leaf");
  }
}, 20000);
it("rotates the airframe once, keeps the seat and its real floor upright and the flight sightline transparent", async () => {
  const { prepare, build } = await setup();
  for (const gear of [false, true])
    for (const seatSlide of [-0.12, 0.09]) {
      const p = { gear, seatSlide, opacity: 37, backrest: 13 };
      const recipe = await prepare(p),
        { seat, eye } = firesprayAnchors(p);
      if (!seat || !eye) throw Error("No pilot frame");
      expect(eye.rotation).toEqual([0, 0, 0, 1]);
      expect(seat.rotation).toEqual(eye.rotation);
      expect(eye.position[1] - seat.position[1]).toBeCloseTo(0.92, 6);
      const all = draws(recipe, await build(recipe, 0));
      const [x, y, z] = eye.position;
      expect(axisHit(all, x, z, 1, 1, y)?.part).toBe("pilot");
      const foot = axisHit(all, 0.247, z + 0.35, 1, 1, seat.position[1] - 0.41);
      expect(foot?.part).toMatch(/^cradle/);
      expect((foot?.height ?? 0) - seat.position[1]).toBeCloseTo(-0.86, 1);
      if (!gear) {
        const forward = axisHit(all, x + 0.016, y, 2, -1, z);
        expect(forward?.part).toBe("starboard.spine.visor");
        expect(recipe.construction.slots.find((o) => o.part === forward?.part)?.optical).toEqual({
          kind: "transmissive",
          transmittance: 0.63,
        });
        expect(
          extents(
            all.filter((o) => o.part === "port.bearing.wing.vane"),
            1,
          )[1],
        ).toBeGreaterThan(y + 1);
      }
    }
});
it("omits the full interior at far, removes even its logical identities when disabled and preserves common contours", async () => {
  const { prepare, build } = await setup();
  expect(starWarsManifest.symbols.some((s) => s.id === firesprayProvider)).toBe(false);
  for (const gear of [true, false]) {
    const params = { gear, door: 100 },
      fitted = await prepare(params),
      bare = await prepare({ ...params, interior: false });
    expect(bare.construction.attachments.map((a) => a.id)).toEqual(
      gear ? ["deck", "foot", "threshold"] : ["threshold"],
    );
    const room =
      /^(pilot|dashboard|cradle|walk|service|cargo|hold|transfer|cabin|workshop|aft|ladder|bank)/;
    expect(bare.construction.parts.some((p) => room.test(p.id))).toBe(false);
    let prior = 26000;
    for (const level of [0, 1, 2]) {
      const built = await build(structuredClone(fitted), level),
        all = draws(fitted, built),
        external = draws(bare, await build(bare, level));
      expect(geometryDigest(await build(fitted, level))).toBe(geometryDigest(built));
      expect(validateBuiltAsset(fitted, built).bytes).toBeLessThan(1800000);
      expect(new Set(all.map((r) => r.part))).toEqual(
        new Set(fitted.construction.lods[level]?.exactParts),
      );
      expect(built.geometry.length).toBeLessThanOrEqual(14);
      expect(triangleCount(built)).toBeLessThan(prior);
      prior = triangleCount(built);
      expect(all.some((o) => room.test(o.part))).toBe(level !== 2);
      expect(external.some((o) => room.test(o.part))).toBe(false);
      for (const axis of [0, 1, 2] as const)
        expect(extents(all, axis)).toEqual(extents(external, axis));
    }
  }
}, 16000);
it("exercises 108 non-preset drawings through the staged Models inspector with varied dimensions, detail and independent doors", async () => {
  const card: GalleryBuilder | undefined = cards.find((c) => c.id === "slave-i");
  if (!card) throw Error("missing Firespray card");
  expect(firesprayFields.length).toBeGreaterThan(36);
  for (const preset of card.presets) {
    let previous = 26000;
    for (const lod of ["near", "mid", "far"]) {
      const m = await card.build(checkedGalleryValues(card, { ...preset.values, lod }));
      expect(m.stage?.profile).toBe(preset.values.gear ? "deck" : "orbit");
      const count = m.meshes.reduce((n, b) => n + b.indices.length / 3, 0);
      expect(count).toBeLessThan(previous);
      previous = count;
    }
  }
  for (let i = 0; i < 108; i++) {
    const dense = i % 2 === 0,
      gear = i % 5 < 3;
    const m = await card.build(
      checkedGalleryValues(card, {
        ...card.presets[0]?.values,
        gear,
        door: (i * 19) % 101,
        cargo: i % 4,
        stem: 7 + (i % 30) / 10,
        span: dense ? 22.6 : 19.5,
        interior: i % 7 !== 3,
        ribs: dense ? 14 : 4,
        lockers: 2 + (i % 5),
        treads: dense ? 35 : 10,
        louvers: dense ? 9 : 2,
        panels: i % 11 !== 2,
        screens: 2 + (i % 4),
        wear: dense ? 100 : 0,
        wingChord: dense ? 107 : 85,
        width: dense ? 2.44 : 1.92,
        hoodWidth: dense ? 118 : 82,
        beam: dense ? 9.8 : 11.6,
        rimHeight: dense ? 0.3 : 0.15,
        run: dense ? 6.75 : 5.45,
        shoulder: dense ? 2.7 : 2.45,
        lod: ["near", "mid", "far"][i % 3] ?? "near",
      }),
    );
    expect(m.stage?.profile).toBe(gear ? "deck" : "orbit");
    expect(m.meshes.length).toBeLessThanOrEqual(14);
  }
}, 65000);
it("does not turn edits into a preset lookup; rejects malformed replay, unsupported LOD and exhausted work", async () => {
  const { operation, token, control, prepare, build } = await setup();
  const prepared = await prepare(),
    paint = await prepare({ scarlet: 0x125633, polish: 23 });
  expect(prepared.digest).not.toBe(paint.digest);
  expect(geometryDigest(await build(prepared, 0))).toBe(geometryDigest(await build(paint, 0)));
  for (const bad of [
    null,
    { door: 102 },
    { width: -0.1 },
    { ribs: 4.3 },
    { sage: 1.073 },
    { gear: 0 },
    { nozzle: NaN },
    { style: "red" },
  ])
    expect(() => decodeFiresprayParameters(bad)).toThrow();
  const input = { prepared, token, level: 0, budget };
  const incomplete = { ...prepared, parameters: { design: firesprayDesign, stem: 9.2 } };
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
