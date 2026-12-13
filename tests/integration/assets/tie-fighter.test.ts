import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import { validateBuiltAsset, type PreparedAsset, type ProviderData } from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsManifest, starWarsSetting } from "@scenurgy/star-wars-pack";
import { tieInspectionManifest, buildTiePod } from "@scenurgy/star-wars-pack/spacecraft/tie-pod";
import {
  fighterKit,
  tieAnchors,
  linkTieFighter,
  tieFighterGallery,
  tieConstruction,
} from "@scenurgy/star-wars-pack/spacecraft/tie-fighter";
import {
  interceptorKit,
  interceptorAnchors,
  linkTieInterceptor,
  tieInterceptorGallery,
  interceptorConstruction,
} from "@scenurgy/star-wars-pack/spacecraft/tie-interceptor";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  triangleCount,
  witness,
} from "./starship-probes";

/** Load the detached inspector edition through an actual pinned catalog. A
 * Gallery-only ship must not mutate the World pack's retained digest. */
async function setup(interceptor = false) {
  const pack = await (interceptor
    ? tieInspectionManifest(interceptorKit)
    : tieInspectionManifest(fighterKit));
  const provider = (interceptor ? interceptorKit : fighterKit).provider;
  expect(starWarsManifest.symbols.some((s) => s.id === provider)).toBe(false);
  const pin = {
    namespace: pack.namespace,
    version: pack.version,
    digest: await canonicalHash(pack),
  };
  const bytes = new TextEncoder().encode(canonicalJson(pack));
  const catalog = await loadCatalog([pin], {
    read: (request) => Promise.resolve(request.digest === pin.digest ? bytes : undefined),
  });
  const link = interceptor ? linkTieInterceptor : linkTieFighter;
  const operation = new AssetRegistry(catalog, [link(pin)]).open(
    "star-wars:Starfighter",
    provider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:hangar", ""),
    token = {
      world: frame,
      timeline: frame,
      session: frame,
      writerEpoch: 1,
      revision: 0,
      branch: parseLocalId("root", ""),
      job: parseLocalId("flight", ""),
    };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "fleet/cabin",
    seed: parseWorldSeed(24),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-9, 0, -9], max: [9, 12, 9] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, prepare, build, control, token };
}

for (const [interceptor, card] of [
  [false, tieFighterGallery],
  [true, tieInterceptorGallery],
] as const) {
  const anchor = interceptor ? interceptorAnchors : tieAnchors;
  it(
    card.name +
      ": projects a single forward viewport and an opaque aft, and keeps the physical hatch clear only after rotation",
    async () => {
      const { prepare, build } = await setup(interceptor);
      const closed = await prepare(),
        sealed = draws(closed, await build(closed, 0));
      expect(axisHit(sealed, 0.015, -0.095, 1, 1)?.part).toMatch(/^lid/);
      expect(closed.construction.attachments.some((a) => a.id === "entry")).toBe(false);
      const patch = { opening: 100, parked: true, opacity: 31, seatHeight: 0.47, slide: 0.025 },
        a = anchor(patch);
      if (!a.eye || !a.seat) throw Error("missing pilot frame");
      const recipe = await prepare(patch),
        c = recipe.construction;
      expect(c.attachments.map((x) => x.id)).toEqual([
        "entry",
        "pilot",
        "sight",
        "leftHand",
        "rightHand",
        "foot0",
        "foot1",
      ]);
      const panes = c.slots.filter((s) => s.optical.kind === "transmissive");
      expect(panes).toHaveLength(9);
      for (const x of panes) {
        expect(x.part).toMatch(/^window\.(centre|pane[0-7])$/);
        expect(x.optical).toMatchObject({ transmittance: 0.69 });
      }
      const costs: number[] = [];
      for (const level of [0, 1, 2]) {
        const built = await build(structuredClone(recipe), level),
          all = draws(recipe, built);
        expect(validateBuiltAsset(recipe, built).bytes).toBeLessThanOrEqual(2262000);
        expect(built.geometry.length).toBeLessThanOrEqual(14);
        expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
        expect(extents(all, 1)[0]).toBeCloseTo(0, 5);
        expect(new Set(all.map((d) => d.part))).toEqual(new Set(c.lods[level]?.exactParts));
        expect(axisHit(all, 0.012, a.eye[1], 2, -1, a.eye[2])?.part).toBe("window.centre");
        expect(axisHit(all, 0.015, a.eye[1] - 0.205, 2, -1)?.part).toBe("rear.plate");
        for (const [x, , z] of a.feet) {
          // Cast just inboard of the mathematical knife-edge to allow for f32 storage.
          const bottom = axisHit(all, x - Math.sign(x) * 0.00005, z, 1, -1);
          expect(bottom?.height).toBeCloseTo(0, 3);
        }
        if (level < 2) {
          for (const x of [-0.13, 0.008, 0.13])
            for (const z of [-0.16, -0.04]) {
              const hit = axisHit(all, x, z, 1, 1);
              expect(hit?.part).toBe("chair");
              expect(hit?.height).toBeCloseTo(a.seat[1], 5);
            }
        } else
          expect(all.some((d) => d.part.startsWith("chair") || d.part === "column")).toBe(false);
        const notch = axisHit(all, a.eye[1] - 0.24, 2.58, 0, 1);
        if (interceptor) expect(notch).toBeUndefined();
        else expect(notch?.part).toMatch(/^starboard/);
        costs.push(triangleCount(built));
      }
      expect(costs[1]).toBeLessThan(costs[0] ?? 0);
      expect(costs[2]).toBeLessThan(costs[1] ?? 0);
    },
    18000,
  );

  it(
    card.name +
      ": runs presets, dimension limits and non-preset combinations through all three checked geometry levels",
    async () => {
      const cases = card.presets.map((p) => p.values);
      for (const end of ["min", "max"] as const) {
        cases.push(
          Object.fromEntries(
            card.fields
              .filter((f) => f.kind !== "select")
              .map((f) => [f.key, f.kind === "range" ? f[end] : true]),
          ),
        );
      }
      for (let i = 0; i < 9; i++) {
        const values = Object.fromEntries(
          card.fields
            .filter((f) => f.kind === "range")
            .map((f, j) => [f.key, f[(i * 5 + 7 * j) % 11 < 5 ? "max" : "min"]]),
        );
        cases.push({ ...values, interior: i !== 0, parked: i % 2 === 0, opening: 12 * i + 3 });
      }
      for (const values of cases) {
        let prior = 29001;
        for (const lod of ["near", "mid", "far"]) {
          const model = await card.build({ view: "hull", ...values, lod });
          const triangles = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
          expect(triangles).toBeGreaterThan(0);
          expect(triangles).toBeLessThan(prior);
          prior = triangles;
        }
      }
    },
    45000,
  );
}
it("shares one pilot cell across both ships, independent of tip geometry or chosen camera", async () => {
  const patch = { height: 5.52, opening: 96, hatch: 0.83, slide: -0.05, seatWidth: 0.5, keys: 9 };
  const pod = await buildTiePod(0, patch);
  expect(tieAnchors(patch)).toEqual(pod.anchors);
  expect(interceptorAnchors(patch)).toEqual(pod.anchors);
  for (const c of [tieConstruction(patch), interceptorConstruction(patch)]) {
    expect(c.parts.slice(0, pod.construction.parts.length)).toEqual(pod.construction.parts);
    expect(c.attachments).toEqual(pod.construction.attachments);
  }
  for (const c of [tieConstruction, interceptorConstruction]) {
    expect(c({ opening: 89 }).attachments.some((a) => a.id === "entry")).toBe(false);
    expect(c({ opening: 90 }).attachments.some((a) => a.id === "entry")).toBe(true);
    const bare = c({ interior: false, opening: 110 });
    expect(bare.attachments).toHaveLength(0);
    expect(bare.parts.some((s) => s.id === "chair")).toBe(false);
  }
});
it("rejects invalid controls, wrong designs, forged recipes, cancellation and insufficient geometry leases", async () => {
  for (const bad of [
    { style: "empire" },
    { radius: NaN },
    { signal: 123 },
    { channels: 8.1 },
    { interior: 1 },
    { opening: -1 },
    { hatch: 1.35 },
  ]) {
    expect(() => fighterKit.decode(bad)).toThrow();
    expect(() => interceptorKit.decode(bad)).toThrow();
  }
  expect(() => fighterKit.decode({ design: interceptorKit.design })).toThrow();
  expect(() => interceptorKit.decode({ design: fighterKit.design })).toThrow();
  expect(() => interceptorKit.decode({ notch: 0.07 })).toThrow();
  const { operation, prepare, token, control } = await setup();
  const prepared = await prepare(),
    input = { prepared, level: 0, token, budget };
  const altered = { ...prepared, parameters: { design: fighterKit.design, span: 5.89 } };
  await expect(operation.build({ ...input, prepared: altered }, control)).rejects.toThrow();
  for (const small of [{ work: 1 }, { triangles: 500 }, { bytes: 100 }])
    expect(
      await operation.build({ ...input, budget: { ...budget, ...small } }, control),
    ).toMatchObject({ kind: "Unknown", reason: "BudgetExceeded" });
  await expect(operation.build(input, { signal: AbortSignal.abort() })).rejects.toThrow();
});
