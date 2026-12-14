import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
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
  decodeCr90Parameters,
  linkCr90,
  cr90Finishes,
  cr90Design,
  cr90InspectionManifest,
  cr90Provider,
  cr90Fields,
} from "@scenurgy/star-wars-pack/spacecraft/cr90";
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
  const manifest = await cr90InspectionManifest();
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
  const operation = new AssetRegistry(catalog, [linkCr90(pin)]).open(
    "star-wars:Corvette",
    cr90Provider,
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
    feature: "bay/dispatch",
    seed: parseWorldSeed(65),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}

it("keeps the hammerhead sightline, tip stations, 4-3-4 spacing and ring addresses at all ranges", async () => {
  expect(starWarsManifest.symbols.some((s) => s.id === cr90Provider)).toBe(false);
  const { prepare, build } = await setup(),
    prepared = await prepare();
  expect(prepared.construction.attachments.map((x) => x.id)).toEqual([
    "port.ring",
    "starboard.ring",
  ]);
  let prior = 48000;
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(prepared), level),
      all = draws(prepared, built);
    const cost = triangleCount(built),
      bytes = validateBuiltAsset(prepared, built).bytes;
    expect(geometryDigest(built)).toBe(geometryDigest(await build(prepared, level)));
    expect(bytes).toBeLessThan(3750000);
    expect(built.geometry.length).toBeLessThanOrEqual(12);
    expect(cost).toBeLessThan(prior);
    prior = cost;
    expect(new Set(all.map((x) => x.part))).toEqual(
      new Set(prepared.construction.lods[level]?.exactParts),
    );
    expect(extents(all, 2)[0]).toBeCloseTo(-63.34, 4);
    expect(extents(all, 2)[1]).toBeCloseTo(63.34, 4);
    expect(axisHit(all, 0.01, 1.57, 2, 1)?.part).toBe("viewport");
    // Test physical holes, not a count of objects with convenient names.
    for (const [row, y, xs] of [
      ["upper", 9.68, [-17.25, -5.75, 5.75, 17.25]],
      ["centre", 0, [-11.5, 0, 11.5]],
      ["lower", -9.68, [-17.25, -5.75, 5.75, 17.25]],
    ] as const)
      for (const [i, x] of xs.entries())
        expect(axisHit(all, x + 0.013, y + 0.03, 2, -1)?.part).toBe(row + String(i) + ".aperture");
    expect(all.filter((d) => /\.pod\d$/u.test(d.part))).toHaveLength(8);
    expect(all.filter((d) => /\.dome\d$/u.test(d.part))).toHaveLength(4);
  }
}, 20000);

it("rotates only the retained aerial group and omits it entirely on the dispatch refit", async () => {
  const card: GalleryBuilder | undefined = cards.find((b) => b.id === "cr90");
  if (!card) throw Error("No CR90 registered");
  expect(card.presets).toHaveLength(3);
  for (const [index, preset] of card.presets.entries()) {
    let prior = 48000;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...preset.values, lod }));
      expect(model.stage?.profile).toBe("orbit");
      const cost = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(cost).toBeLessThan(prior);
      prior = cost;
      const mech = model.mechanisms,
        joint = mech?.controls.find((c) => c.id === "receiver");
      if (index === 2) {
        expect(joint).toBeUndefined();
        continue;
      }
      if (!mech || !joint) throw Error("Missing receiver");
      const state = createMechanismState(mech);
      state.setTarget(joint, 1, 0);
      const moved = state.poses(joint.durationTicks);
      expect(moved.find((m) => m.part === "receiver")?.rotation[1]).not.toBeCloseTo(0);
      expect(moved.some((m) => m.part === "tower")).toBe(false);
      expect(moved.some((m) => m.part === "viewport")).toBe(false);
    }
  }
}, 20000);

it("separates the enamel, weathered alloy and unlit inspection circuit", () => {
  const p = decodeCr90Parameters({ driveLight: 0, beacon: 0, wear: 0, accent: 0x155772 });
  const finishes = cr90Finishes(p);
  expect(Object.values(finishes).every((row) => !row.emission)).toBe(true);
  expect(finishes["star-wars:cr90-coat.accent"]).toMatchObject({
    stock: "enamel",
    weathering: 0,
    rgb: 0x155772,
  });
  expect(finishes["star-wars:cr90-coat.trim"]?.stock).toBe("metal");
});
it("holds mixed dimensions, repair extremes and maintenance choices at all LODs", async () => {
  const { prepare, build } = await setup();
  for (const seed of [0, 1, 2, 3]) {
    const values: Record<string, number | boolean> = {};
    for (const [i, field] of cr90Fields.entries()) {
      const high = seed < 2 ? !!seed : (i + seed) % 2 === 0;
      if (field.kind === "range") values[field.key] = high ? field.max : field.min;
      else if (field.kind === "toggle") values[field.key] = high;
    }
    const p = decodeCr90Parameters(values),
      prepared = await prepare(values),
      k = p.length / 200;
    let previous = 48000;
    for (const level of [0, 1, 2]) {
      const built = await build(prepared, level),
        all = draws(prepared, built);
      expect(triangleCount(built)).toBeLessThan(previous);
      if (level === 2) expect(triangleCount(built)).toBeLessThan(9500);
      previous = triangleCount(built);

      expect(extents(all, 2)[0]).toBeCloseTo(-k, 4);
      expect(extents(all, 2)[1]).toBeCloseTo(k, 4);
      expect(all.some((d) => d.part === "receiver")).toBe(p.receiver);
      expect(all.filter((d) => /\.pod\d$/u.test(d.part))).toHaveLength(2 * p.pods);
    }
  }
}, 25000);
it("rejects invalid director controls, stale incomplete recipes and exhausted leases", async () => {
  for (const bad of [
    null,
    [],
    { style: "Imperial" },
    { design: "star-wars:venator-v1" },
    { pods: NaN },
    { diameter: 106 },
    { pods: 3.5 },
    { accent: 0x1000000 },
    { receiver: 0 },
    { stripe: undefined },
  ]) {
    expect(() => decodeCr90Parameters(bad)).toThrow();
  }
  const { operation, token, control, prepare } = await setup(),
    prepared = await prepare();
  const input = { prepared, token, budget, level: 0 };
  const incomplete = { ...prepared, parameters: { design: cr90Design, length: 12668 } };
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
