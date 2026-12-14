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
  decodeLucrehulkParameters,
  linkLucrehulk,
  lucrehulkFinishes,
  lucrehulkDesign,
  lucrehulkInspectionManifest,
  lucrehulkProvider,
  lucrehulkFields,
  lucrehulkAnchors,
} from "@scenurgy/star-wars-pack/spacecraft/lucrehulk";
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
  const manifest = await lucrehulkInspectionManifest();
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
  const operation = new AssetRegistry(catalog, [linkLucrehulk(pin)]).open(
    "cruiser",
    lucrehulkProvider,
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
    job: parseLocalId("transport", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "bay/transport",
    seed: parseWorldSeed(65),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-4000, -4000, -4000], max: [4000, 4000, 4000] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}
it("keeps the opt-in ring open, deterministic and within the Venator-sized default beam", async () => {
  expect(starWarsManifest.symbols.some((s) => s.id === lucrehulkProvider)).toBe(false);
  const { prepare, build } = await setup(),
    prepared = await prepare();
  let prior = 35000;
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(prepared), level),
      all = draws(prepared, built);
    expect(geometryDigest(built)).toBe(geometryDigest(await build(prepared, level)));
    expect(validateBuiltAsset(prepared, built).bytes).toBeLessThan(2000000);
    expect(new Set(all.map((x) => x.part))).toEqual(
      new Set(prepared.construction.lods[level]?.exactParts),
    );
    expect(built.geometry.length).toBeLessThanOrEqual(12);
    expect(triangleCount(built)).toBeLessThan(prior);
    prior = triangleCount(built);
    expect(extents(all, 0)).toEqual([-568.5, 568.5]);
    expect(axisHit(all, 0.5, 460, 1, 1)).toBeUndefined();
    expect(axisHit(all, 13, 0.8, 2, -1)?.part).toBe("drive.disk");
  }
}, 20000);

it("traces through both actual openings and measures the clear deck and roof across LODs", async () => {
  const { prepare, build } = await setup();
  for (const patch of [
    {},
    { gap: 47, depth: 98, inner: 284, diameter: 3009, bayWidth: 48, bayHeight: 37 },
  ]) {
    const prepared = await prepare(patch),
      p = decodeLucrehulkParameters(patch),
      k = p.diameter / 1000,
      r = p.inner + (500 - p.inner) * 0.48,
      a = (p.gap * Math.PI) / 360;
    for (const level of [0, 1, 2]) {
      const all = draws(prepared, await build(prepared, level));
      for (const side of [-1, 1]) {
        const name = (side < 0 ? "port" : "starboard") + ".hangar.";
        // The first hit must be well past the lip: painting an aperture on
        // a solid wall (even a black, emissive one) cannot satisfy this test.
        const reach = axisHit(all, 0.1, k * r * Math.cos(a), 0, side === 1 ? -1 : 1, 0);
        expect(Math.abs(reach?.height ?? 0)).toBeGreaterThan(k * (r * Math.sin(a) + 0.7 * p.depth));
        expect(reach?.part.startsWith(name)).toBe(true);
        const q = side * (a + (0.35 * p.depth) / r),
          x = k * r * Math.sin(q),
          z = k * r * Math.cos(q);
        const down = axisHit(all, x, z, 1, 1, 0),
          up = axisHit(all, x, z, 1, -1, 0);
        expect(down?.part).toBe(name + "deck");
        expect(up?.part).toBe(name + "ceiling");
        expect(down?.height).toBeCloseTo((-k * p.bayHeight) / 2, 4);
        expect(up?.height).toBeCloseTo((k * p.bayHeight) / 2, 4);
      }
    }
  }
}, 20000);

it("retracts the carrier coupling before lowering the independent Core Ship", async () => {
  const { prepare, build } = await setup();
  const values = { radius: 146, inner: 243, gear: 0.74, legs: 11 };
  for (const release of [0, 0.125, 0.25, 0.57, 1]) {
    const patch = { ...values, release };
    const anchors = lucrehulkAnchors(patch),
      berth = anchors.find((a) => a.id === "berth"),
      socket = anchors.find((a) => a.id === "socket");
    if (!berth || !socket) throw Error("Missing coupler");
    expect(berth.contract).toBe(socket.contract);
    if (release === 0) expect(berth.position).toEqual(socket.position);
    else expect(berth.position[2]).toBeLessThan(socket.position[2]);
    if (release <= 0.25) expect(socket.position[1]).toBe(0);
    else expect(socket.position[1]).toBeLessThan(0);
    const a = await prepare(patch);
    for (const level of [0, 1, 2]) {
      const all = draws(a, await build(a, level)),
        core = all.filter((r) => r.part.startsWith("core")),
        arm = all.filter((r) => r.part.startsWith("arm"));
      // Open gear extends aft below the coupler, so probe the actual seat
      // faces during withdrawal. Before descent, even the complete gear
      // envelope must clear the arm, not only the socket.
      const face = extents(
        core.filter((r) => r.part === "core.socket"),
        2,
      )[0];
      const cap = extents(
        arm.filter((r) => r.part === "arm.seat"),
        2,
      )[1];
      expect(face).toBeCloseTo(socket.position[2], 3);
      expect(cap).toBeCloseTo(berth.position[2], 3);
      const dz = face - cap;
      if (release >= 0.25) expect(extents(core, 2)[0]).toBeGreaterThan(extents(arm, 2)[1]);
      if (release === 0) expect(dz).toBeCloseTo(0, 3);
      else expect(dz).toBeGreaterThan(0);
      if (release === 1)
        expect(extents(core, 1)[1]).toBeLessThan(
          extents(
            all.filter((r) => !r.part.startsWith("core")),
            1,
          )[0],
        );
    }
  }
}, 30000);

it("keeps the largest docking rim clear of both aft fairings on the smallest fully deployed sphere", async () => {
  const { prepare, build } = await setup();
  const a = await prepare({
    diameter: 1000,
    sockets: 121,
    radius: 108,
    gear: 1,
    legs: 12,
    fairingSwing: 43,
  });
  for (const level of [0, 1, 2]) {
    const all = draws(a, await build(a, level)),
      rim = all.filter((r) => r.part === "arm.seat"),
      covers = all.filter((r) => r.part.endsWith(".flap"));
    // Probe towards the nose just inside the lower lip, where a short
    // socket would leave the two adjacent curved panels intersecting it.
    for (const x of [-18.5, 18.5]) {
      for (const y of [-24.9, -24.5, -24]) {
        // Compare against the entire front plane. At far LOD the octagonal
        // rim cuts these corners off but must not relax the clearance.
        const leaf = axisHit(covers, x, y, 2, -1);
        if (!leaf) throw Error("Missing aft cover");
        expect(leaf.height).toBeGreaterThan(extents(rim, 2)[1]);
      }
    }
  }
}, 15000);

it("opens real fairings and unfolds articulated gear; only fully extended feet publish level sole frames", async () => {
  const { prepare, build } = await setup();
  const positions: number[] = [];
  for (const gear of [0, 0.1532, 0.48, 0.7125, 1]) {
    const patch = { ring: false, gear, legs: 9, clearance: 23, padReach: 104 };
    const p = decodeLucrehulkParameters(patch),
      a = await prepare(patch);
    const soles = lucrehulkAnchors(patch).filter((row) => row.id.endsWith(".sole"));
    expect(soles).toHaveLength(gear === 1 ? p.legs : 0);
    expect(a.construction.attachments.find((r) => r.id === "berth")).toBeUndefined();
    for (const level of [0, 1, 2]) {
      const all = draws(a, await build(a, level));
      expect(all.every((d) => d.part.startsWith("core"))).toBe(true);
      expect(all.filter((d) => d.part.endsWith(".flap"))).toHaveLength(p.legs);
      const feet = all.filter((d) => d.part.endsWith(".shoe"));
      expect(feet).toHaveLength(gear ? p.legs : 0);
      if (gear && level === 0) positions.push(extents(feet, 1)[0]);
      if (gear === 1)
        expect(extents(all, 1)[0]).toBeCloseTo((-p.diameter * p.radius * 1.23) / 1000, 4);
      for (const sole of soles) {
        const [x, y, z] = sole.position,
          owner = sole.id.replace(".sole", ".shoe");
        const under = axisHit(all, x, z, 1, -1);
        expect(under?.part).toBe(owner);
        expect(under?.height).toBeCloseTo(y, 4);
        expect(
          a.construction.colliders.some((c) => c.id === owner + ".contact" && c.part === owner),
        ).toBe(true);
      }
    }
  }
  expect(positions[0]).toBeCloseTo(positions[1] ?? NaN, 4);
  expect(positions[1]).toBeGreaterThan(positions[2] ?? NaN);
  expect(positions[2]).toBeGreaterThan(positions[3] ?? NaN);
}, 30000);

it("edits pigments and lamp circuits independently of mesh topology", async () => {
  const { prepare, build } = await setup();
  const patch = { beltPaint: 92, corePaint: 74, windowLight: 0, driveLight: 0, beaconLight: 0 };
  const a = await prepare({ beltPaint: 92, corePaint: 74 }),
    b = await prepare(patch);
  expect(geometryDigest(await build(a, 0))).toBe(geometryDigest(await build(b, 0)));
  expect(a.digest).not.toEqual(b.digest);
  const lamps = lucrehulkFinishes(decodeLucrehulkParameters({}));
  for (const [key, finish] of Object.entries(lamps)) {
    expect((finish.emission ?? 0) > 0).toBe(/\.(cyan|warm|glow)$/u.test(key));
  }
  expect(
    Object.values(lucrehulkFinishes(decodeLucrehulkParameters(patch))).every((f) => !f.emission),
  ).toBe(true);
}, 15000);

it("builds all seven editable Models recipes without any implicit background", async () => {
  const card: GalleryBuilder | undefined = cards.find((s) => s.id === "lucrehulk");
  if (!card) throw Error("Lucrehulk missing in Models");
  expect(card.presets).toHaveLength(7);
  expect(lucrehulkFields).toHaveLength(46);
  for (const preset of card.presets) {
    let previous = 50001;
    for (const lod of ["near", "mid", "far"]) {
      const result = await card.build(checkedGalleryValues(card, { ...preset.values, lod }));
      expect(result.stage?.profile).toBe(
        preset.values.gear === 1 && preset.values.ring === false ? "deck" : "orbit",
      );
      expect(result.meshes.every((m) => !m.background)).toBe(true);
      const count = result.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(count).toBeLessThan(previous);
      previous = count;
    }
  }
}, 40000);

it("keeps mixed and extreme geometry configurations within inspection budgets", async () => {
  const { prepare, build } = await setup();
  for (const seed of [0, 1, 2, 3]) {
    const values: Record<string, number | boolean> = {};
    for (const [i, f] of lucrehulkFields.entries()) {
      const high = seed < 2 ? seed === 1 : (i + seed) % 2 === 0;
      if (f.kind === "range") values[f.key] = high ? f.max : f.min;
      else if (f.kind === "toggle") values[f.key] = true;
    }
    const a = await prepare(values);
    let previous = 50001;
    for (const n of [0, 1, 2]) {
      const b = await build(a, n),
        d = draws(a, b);
      expect(new Set(d.map((r) => r.part))).toEqual(new Set(a.construction.lods[n]?.exactParts));
      expect(triangleCount(b)).toBeLessThan(previous);
      expect(validateBuiltAsset(a, b).bytes).toBeLessThan(2900000);
      expect(b.geometry.length).toBeLessThanOrEqual(15);
      previous = triangleCount(b);
    }
  }
}, 30000);

it("rejects invalid director pins, incomplete recipes, unsupported levels and exhausted leases", async () => {
  for (const bad of [
    null,
    [],
    { style: "Imperial" },
    { design: "star-wars:venator-v1" },
    { gear: NaN },
    { release: -0.1 },
    { legs: 6.3 },
    { accent: 0x1000000 },
    { ring: 0 },
    { core: false, ring: false },
    { height: undefined },
  ])
    expect(() => decodeLucrehulkParameters(bad)).toThrow();
  const { operation, token, control, prepare } = await setup(),
    prepared = await prepare();
  const input = { prepared, token, budget, level: 0 };
  const incomplete = { ...prepared, parameters: { design: lucrehulkDesign, diameter: 1137 } };
  await expect(operation.build({ ...input, prepared: incomplete }, control)).rejects.toThrow();
  expect(await operation.build({ ...input, level: 3 }, control)).toMatchObject({
    kind: "Unknown",
    reason: "Unsupported",
  });
  for (const low of [{ work: 1 }, { triangles: 3 }, { bytes: 1024 }]) {
    expect(
      await operation.build({ ...input, budget: { ...budget, ...low } }, control),
    ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  }
  await expect(operation.build(input, { signal: AbortSignal.abort() })).rejects.toThrow();
});
