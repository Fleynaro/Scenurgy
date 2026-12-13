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
  decodeAcclamatorParameters,
  linkAcclamator,
  acclamatorFinishes,
  acclamatorDesign,
  acclamatorInspectionManifest,
  acclamatorProvider,
  acclamatorFields,
} from "@scenurgy/star-wars-pack/spacecraft/acclamator";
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
  const manifest = await acclamatorInspectionManifest();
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
  const operation = new AssetRegistry(catalog, [linkAcclamator(pin)]).open(
    "cruiser",
    acclamatorProvider,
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
    scope: { min: [-1600, -1600, -1600], max: [1600, 1600, 1600] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (prepared: PreparedAsset, level: number) =>
    witness(await operation.build({ prepared, level, token, budget }, control));
  return { operation, token, control, prepare, build };
}
it("publishes an opt-in Acclamator with a high single bridge, continuous trunk and two pairs of aft apertures", async () => {
  expect(starWarsManifest.symbols.some((s) => s.id === acclamatorProvider)).toBe(false);
  const { prepare, build } = await setup(),
    prepared = await prepare();
  let prior = 23000;
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(prepared), level);
    const all = draws(prepared, built);
    expect(geometryDigest(built)).toBe(geometryDigest(await build(prepared, level)));
    expect(validateBuiltAsset(prepared, built).bytes).toBeLessThan(1500000);
    expect(new Set(all.map((x) => x.part))).toEqual(
      new Set(prepared.construction.lods[level]?.exactParts),
    );
    expect(built.geometry.length).toBeLessThanOrEqual(18);
    const cost = triangleCount(built);
    expect(cost).toBeLessThan(prior);
    if (level === 2) expect(cost).toBeLessThan(2400);
    prior = cost;
    expect(extents(all, 2)).toEqual([-376, 376]);
    expect(extents(all, 0)).toEqual([-230, 230]);
    // A mistaken Venator-style split or duplicated pylon fails even if
    // the provider still labels the underlying girders correctly.
    expect(axisHit(all, 0.1, 107, 2, 1)?.part).toBe("bridge.window3");
    for (const z of [117, 182, 228, 311]) {
      expect(axisHit(all, 0.1, z, 1, 1)?.part).toBe("spine");
      expect(axisHit(all, 0.1, z, 1, -1)?.part).toBe("keel.belt");
    }
    for (const sign of [-1, 1]) {
      const root = sign < 0 ? "port" : "starboard";
      expect(axisHit(all, 97.1 * sign, 48, 1, 1)?.part).toBe(root + ".deck.badge");
      expect(axisHit(all, 61 * sign, -34.1, 2, -1)?.part).toBe(root + ".drive.lens");
      expect(axisHit(all, 105 * sign, -17.1, 2, -1)?.part).toBe(root + ".aux.lens");
      expect(all.some((d) => d.part === root + ".drive.web0")).toBe(level < 2);
    }
  }
}, 20000);
it("retains a continuous side recess with sparse, unequally spaced structural posts at every LOD", async () => {
  const { prepare, build } = await setup();
  for (const assignment of [
    {},
    { detailSeed: 907, shoulder: -126, cassettes: 15, pipes: false, beltHeight: 10 },
    { detailSeed: 26702, shoulder: -58, cassettes: 46, beltHeight: 19, recess: 7 },
  ]) {
    const p = decodeAcclamatorParameters(assignment);
    const recipe = await prepare(assignment);
    const rim = p.beltHeight / 2;
    let near: number[] | undefined;
    for (const level of [0, 1, 2]) {
      const all = draws(recipe, await build(recipe, level));
      for (const sign of [-1, 1] as const) {
        const belt = (sign < 0 ? "port" : "starboard") + ".belt";
        const details = all.filter((d) => d.part.startsWith(belt + "."));
        // Measure the actual full-height partitions, not a list of IDs.
        // A renamed or relabelled row of shutters would still fail here.
        const posts = details.filter((d) => {
          const [lo, hi] = extents([d], 1);
          return lo <= -rim && hi >= rim;
        });
        const stations = posts
          .map((d) => {
            const [a, b] = extents([d], 2);
            expect(b - a).toBeLessThanOrEqual(1.501);
            return (a + b) / 2;
          })
          .sort((a, b) => a - b);
        expect(stations.length).toBeGreaterThanOrEqual(3);
        expect(stations.length).toBeLessThanOrEqual(Math.ceil(p.cassettes * 0.38));
        if (p.cassettes === 32) expect(stations).toHaveLength(7);
        near ??= stations;
        expect(stations).toEqual(near);
        // The forward run excludes the shoulder break. All stations
        // there lie on the same surface; equal distances cannot be
        // disguised by the change of direction at the knuckle.
        const forward = stations.filter((z) => z > p.shoulder);
        const gaps = forward.slice(1).map((z, i) => z - (forward[i] ?? 0));
        for (const [i, gap] of gaps.entries()) {
          if (i > 0) expect(Math.abs(gap - (gaps[i - 1] ?? 0))).toBeGreaterThan(1);
          const start = forward[i] ?? 0;
          expect(axisHit(all, rim * 0.94, start, 0, sign)?.part).toMatch(/\.rib$/u);
          expect(axisHit(all, rim * 0.94, start + gap / 2, 0, sign)?.part).toBe(belt);
        }
        if (level < 2) {
          // Sparsity belongs to the supports, not the fittings.
          expect(details.filter((d) => /\.s[01]\.\d+$/u.test(d.part))).toHaveLength(p.cassettes);
          expect(details.some((d) => d.part.endsWith(".row0"))).toBe(true);
        }
      }
    }
  }
}, 20000);
it("keeps the solid command pod behind each flat window, including the widest three-pane chord", async () => {
  const { prepare, build } = await setup();
  for (const panes of [3, 7, 11]) {
    const prepared = await prepare({ panes, capsuleLength: 182, capsuleWidth: 27 });
    for (const level of [0, 2]) {
      const all = draws(prepared, await build(prepared, level));
      // The middle of a flat chord lies further inboard than its corners.
      // Simply tracing a ray through the capsule centre missed the defect.
      for (let i = 0; i < panes; i++) {
        const name = "bridge.window" + String(i);
        const [left, right] = extents(
          all.filter((d) => d.part === name),
          0,
        );
        for (const fraction of [0.12, 0.5, 0.88]) {
          expect(axisHit(all, left + (right - left) * fraction, 107, 2, 1)?.part).toBe(name);
        }
      }
    }
  }
}, 18000);
it("separates three paint regions and emits light only on optical parts", async () => {
  const { prepare, build } = await setup();
  const accent = 0x457832;
  const base = await prepare(),
    bare = await prepare({
      accent,
      shoulderPaint: 0,
      dorsalPaint: 0,
      ventralPaint: 0,
      glassLight: 0,
      beltLight: 0,
      driveLight: 0,
    });
  expect(base.digest).not.toEqual(bare.digest);
  expect(geometryDigest(await build(base, 0))).toEqual(geometryDigest(await build(bare, 0)));
  const p = decodeAcclamatorParameters({
    accent,
    shoulderPaint: 0,
    dorsalPaint: 100,
    ventralPaint: 38,
  });
  const stock = acclamatorFinishes(p);
  const entry = (key: string) => stock["star-wars:acclamator-coat." + key];
  expect(entry("spine")?.rgb).toBe(accent);
  expect(entry("band")?.rgb).toBe(p.enamel);
  expect(entry("keel")?.rgb).not.toEqual(accent);
  expect(entry("keel")?.rgb).not.toEqual(p.enamel);
  for (const [key, finish] of Object.entries(stock)) {
    expect((finish.emission ?? 0) > 0).toBe(/\.(glass|cyan|warm|glow)$/u.test(key));
  }
  const black = acclamatorFinishes({ ...p, driveLight: 0, beltLight: 0, glassLight: 0 });
  expect(Object.values(black).every((row) => !row.emission)).toBe(true);
});
it("exercises all three editable presets in the actual staged Models card", async () => {
  const card: GalleryBuilder | undefined = cards.find((s) => s.id === "acclamator");
  if (!card) throw Error("Acclamator missing in Models");
  expect(card.presets.length).toBeGreaterThanOrEqual(3);
  expect(acclamatorFields).toHaveLength(47);
  for (const [index, preset] of card.presets.entries()) {
    let prior = 22000;
    for (const lod of ["near", "mid", "far"]) {
      const result = await card.build(checkedGalleryValues(card, { ...preset.values, lod }));
      expect(result.stage?.profile).toBe("orbit");
      expect(result.meshes.every((m) => !m.background)).toBe(true);
      const count = result.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(count).toBeLessThan(prior);
      prior = count;
      if (index === 1) {
        expect(preset.values).toMatchObject({
          dorsalPaint: 0,
          shoulderPaint: 0,
          ventralPaint: 0,
          roundels: false,
        });
      }
    }
  }
}, 20000);
it("holds mixed dimensions, repair extremes and maintenance choices at all LODs", async () => {
  const { prepare, build } = await setup();
  for (const seed of [0, 1, 2, 3]) {
    const values: Record<string, number | boolean> = {};
    for (const [i, field] of acclamatorFields.entries()) {
      const high = seed < 2 ? !!seed : (i + seed) % 2 === 0;
      if (field.kind === "range") values[field.key] = high ? field.max : field.min;
      else if (field.kind === "toggle") values[field.key] = high;
    }
    const p = decodeAcclamatorParameters(values),
      prepared = await prepare(values),
      k = p.length / 752;
    let previous = 32000;
    for (const level of [0, 1, 2]) {
      const built = await build(prepared, level),
        all = draws(prepared, built);
      expect(triangleCount(built)).toBeLessThan(previous);
      if (level === 2) expect(triangleCount(built)).toBeLessThan(3000);
      previous = triangleCount(built);
      expect(extents(all, 0)).toEqual([(-k * p.beam) / 2, (k * p.beam) / 2]);
      expect(extents(all, 2)).toEqual([-p.length / 2, p.length / 2]);
      expect(all.some((d) => d.part === "port.deck.badge")).toBe(p.roundels);
      expect(all.some((d) => d.part === "port.aux")).toBe(p.auxiliaries);
      expect(all.some((d) => d.part === "port.transom.riser")).toBe(p.pipes && level === 0);
      expect(all.some((d) => d.part.startsWith("port.belt.") && d.part.includes(".row"))).toBe(
        p.signalDensity === 100 && level < 2,
      );
      expect(all.some((d) => d.part === "bridge.window" + String(p.panes - 1))).toBe(true);
      expect(all.filter((d) => /^port\.deck\.bar\d+$/u.test(d.part))).toHaveLength(p.barCount);
    }
  }
}, 25000);
it("rejects invalid director controls, stale incomplete recipes and exhausted leases", async () => {
  for (const bad of [
    null,
    [],
    { style: "Imperial" },
    { design: "star-wars:venator-v1" },
    { panes: NaN },
    { recess: 8 },
    { vanes: 7.5 },
    { accent: 0x1000000 },
    { auxiliaries: 0 },
    { roundels: undefined },
  ]) {
    expect(() => decodeAcclamatorParameters(bad)).toThrow();
  }
  const { operation, token, control, prepare } = await setup(),
    prepared = await prepare();
  const input = { prepared, token, budget, level: 0 };
  const incomplete = { ...prepared, parameters: { design: acclamatorDesign, length: 752 } };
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
