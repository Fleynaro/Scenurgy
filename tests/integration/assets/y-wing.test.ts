import { cockpitClearance } from "./rebel-cockpit-clearance";
import {checkDisplaySightlines} from "./rebel-cockpit-probes";
import { expect, it } from "vitest";
import { AssetRegistry } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  type PreparedAsset,
  type ProviderData,
  type GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  loadCatalog,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { starWarsSetting } from "@scenurgy/star-wars-pack";
import cards from "@scenurgy/star-wars-pack/gallery";
import {
  decodeYWingParameters,
  yWingAnchors,
  linkYWing,
  yWingProvider,
  yWingGallery,
  yWingInspectionManifest,
  yWingConstruction,
  yWingDefaults,
} from "@scenurgy/star-wars-pack/spacecraft/y-wing";
import {
  axisHit,
  budget,
  draws,
  extents,
  geometryDigest,
  section,
  triangleCount,
  witness,
} from "./starship-probes";

/** Isolated real provider registry: no registration against the historical World lock. */
async function rig() {
  const manifest = await yWingInspectionManifest(),
    pin = {
      namespace: manifest.namespace,
      version: manifest.version,
      digest: await canonicalHash(manifest),
    };
  const bytes = new TextEncoder().encode(canonicalJson(manifest));
  const catalog = await loadCatalog([pin], {
    read: (q) => Promise.resolve(q.digest === pin.digest ? bytes : undefined),
  });
  const op = new AssetRegistry(catalog, [linkYWing(pin)]).open(
    "star-wars:Starfighter",
    yWingProvider,
    { setting: starWarsSetting },
  );
  const frame = parseDurableId("fixture:ywing", ""),
    token = {
      world: frame,
      timeline: frame,
      session: frame,
      writerEpoch: 1,
      revision: 0,
      branch: parseLocalId("root", ""),
      job: parseLocalId("review", ""),
    };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "gallery/ywing",
    seed: parseWorldSeed(416),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, 0, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await op.prepare({ ...input, params }, control));
  const build = async (
    prepared: PreparedAsset,
    level: number,
    geometryQuality?: GalleryGeometryQuality,
  ) =>
    witness(await op.build({ prepared, level, token, budget, ...(geometryQuality ? { geometryQuality } : {}) }, control));
  return { prepare, build, token, control, op };
}
it("binds every drawn surface and retains both separate rail cages and a through canopy at three LODs", async () => {
  const { prepare, build } = await rig(),
    recipe = await prepare(),
    anchors = yWingAnchors(),
    eye = anchors.eye?.position;
  if (!eye) throw Error("No pilot station");
  const costs: number[] = [];
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(recipe), level),
      all = draws(recipe, built);
    const stats = validateBuiltAsset(recipe, built);
    expect(stats.bytes).toBeLessThan(1_400_000);
    expect(built.geometry.length).toBeLessThanOrEqual(15);
    expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
    expect(new Set(all.map((d) => d.part))).toEqual(
      new Set(recipe.construction.lods[level]?.exactParts),
    );
    expect(extents(all, 2)).toEqual([-8, 8]);
    expect(section(all, -5.5)).toHaveLength(4);
    expect(section(all, -7.806)).toHaveLength(2);
    expect(axisHit(all, eye[0], eye[1], 2, -1, eye[2])?.part).toBe("windshield");
    expect(all.some((a) => a.part === "pilot.pad")).toBe(level < 2);
    expect(axisHit(all, 0, 1.89, 1, 1)?.part).toBe("well");
    costs.push(triangleCount(built));
  }
  expect(costs[1]).toBeLessThan(costs[0] ?? 0);
  expect(costs[2]).toBeLessThan(costs[1] ?? 0);
  expect(recipe.construction.slots.find((s) => s.part === "windshield")?.optical).toMatchObject({
    kind: "transmissive",
  });
});
it("moves roof, cabin pad and deck mount independently; the opened above-seat path is unobstructed", async () => {
  const { build, prepare } = await rig(),
    stroke = { length: 18.72, stance: 1.87, gear: true, canopy: 80, slide: 0.19 };
  const r = await prepare(stroke),
    a = yWingAnchors(stroke);
  const model = draws(r, await build(r, 0));
  expect(a.pads).toHaveLength(3);
  for (const pad of a.pads)
    expect(axisHit(model, pad.position[0], pad.position[2], 1, -1)).toMatchObject({
      part: pad.id,
      height: 0,
    });
  if (!a.seat) throw Error("No seat");
  expect(axisHit(model, 0, a.seat.position[2], 1, 1)?.part).toBe("pilot.pad");
  expect(axisHit(model, 0, a.astromech.position[2], 1, 1)?.height).toBeCloseTo(
    a.astromech.position[1],
    5,
  );
  expect(r.construction.attachments.map((v) => v.id)).toEqual(["deck", "astromech", "seat", "eye"]);
  const bare = yWingConstruction({ ...yWingDefaults, interior: false });
  expect(bare.attachments.map((v) => v.id)).toEqual(["astromech"]);
  expect(bare.parts.some((v) => v.id.startsWith("pilot"))).toBe(false);
  expect(bare.attachments[0]).toMatchObject({
    contract: "star-wars:hand.deckMount",
    version: 1,
    required: false,
  });
});
it("keeps the independent chassis below the rim and its crown visible, including atypical scales and head yaw", async () => {
  const card = cards.find((c) => c.id === "y-wing");
  if (!card) throw Error("Not in Models");
  const height = 1.34;
  for (let i = 2; i <= 9; i++) {
    const length = i % 2 === 0 ? 13 : 19,
      k = length / 16;
    const common = {
      length,
      stance: height,
      droidSeries: "R" + String(i),
      domeTurn: i % 2 === 0 ? -160 : 160,
      gear: i % 3 === 0,
    };
    const a = yWingAnchors({ length, stance: height });
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(
        checkedGalleryValues(card, { ...card.presets[0]?.values, ...common, lod }),
      );
      const resident = model.meshes.filter((m) => m.part.startsWith("resident."));
      expect(resident.length).toBeGreaterThan(0);
      expect(model.stage?.profile).toBe(common.gear ? "deck" : "orbit");
      expect(
        model.meshes.some((m) => m.surfaces?.some((r) => r.part === "port.ledge.collar")),
      ).toBe(true);
      let collarRadius = 0;
      let minY = Infinity,
        maxY = -Infinity,
        maxX = 0,
        maxZ = 0;
      for (const m of resident) {
        expect(m.surfaces?.every((r) => r.part.startsWith("resident.astromech."))).toBe(true);
        for (let j = 0; j < m.positions.length; j += 3) {
          const y = m.positions[j + 1] ?? NaN;
          if (y >= a.lip.position[1] + 0.074 * k)
            collarRadius = Math.max(
              collarRadius,
              Math.hypot(m.positions[j] ?? NaN, (m.positions[j + 2] ?? NaN) - a.lip.position[2]),
            );
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          maxX = Math.max(maxX, Math.abs(m.positions[j] ?? NaN));
          maxZ = Math.max(maxZ, Math.abs((m.positions[j + 2] ?? NaN) - a.lip.position[2]));
        }
      }
      // Even the coarsest 3-sector cheek has 270 mm tangent clearance.
      expect(collarRadius).toBeLessThan(0.27 * k);
      expect(minY).toBeCloseTo(a.astromech.position[1], 5);
      expect(maxY - a.lip.position[1]).toBeGreaterThan(0.246 * k);
      expect(maxX).toBeLessThan(0.435 * k);
      expect(maxZ).toBeLessThan(0.31 * k);
      expect(model.facts).toMatchObject({ "Resident supports": 2 });
    }
  }
  const empty = await card.build({ ...card.presets[0]?.values, astromech: false });
  expect(empty.meshes.some((m) => m.part.startsWith("resident."))).toBe(false);
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part.endsWith(".collar")))).toBe(false);
  expect(empty.meshes.some((m) => m.surfaces?.some((r) => r.part === "well"))).toBe(true);
}, 30000);
it("transfers every preset and mixed boundary edits through the gallery without imposing a paint style", async () => {
  for (const preset of yWingGallery.presets)
    for (const lod of ["near", "mid", "far"]) {
      const model = await yWingGallery.build({ ...preset.values, lod });
      expect(model.meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(37000);
    }
  for (const side of ["min", "max"] as const) {
    const patch = Object.fromEntries(
      yWingGallery.fields.flatMap((f) => (f.kind === "range" ? [[f.key, f[side]]] : [])),
    );
    const model = await yWingGallery.build({
      ...patch,
      gear: true,
      canopy: 53.5,
      astromech: false,
      markings: true,
    });
    expect(model.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
  }
  const { build, prepare } = await rig();
  const a = await prepare({ rails: 3, stripe: 1 }),
    b = await prepare({
      rails: 3,
      stripe: 1,
      polish: 100,
      wear: 0,
      squadron: 0x187845,
      panelLights: 0,
    });
  expect(geometryDigest(await build(a, 0))).toBe(geometryDigest(await build(b, 0)));
}, 30000);
it("rejects unsafe edits, missing levels, and under-budget output", async () => {
  for (const p of [
    { rails: 3.5 },
    { radius: 1 },
    { noseWidth: NaN },
    { interior: 0 },
    { shipStyle: "Gold" },
    { design: "other" },
  ])
    expect(() => decodeYWingParameters(p)).toThrow();
  await expect(yWingGallery.build({ droidSeries: "R1" })).rejects.toThrow();
  const { op, control, token, prepare } = await rig(),
    r = await prepare();
  expect(
    (await op.build({ prepared: r, level: 0, token, budget: { ...budget, triangles: 1 } }, control))
      .kind,
  ).toBe("Unknown");
  expect((await op.build({ prepared: r, level: 4, token, budget }, control)).kind).toBe("Unknown");
});

it("exports independent live glass rectangles, control pivots and lamps only at cockpit LODs", async () => {
  const { prepare, build } = await rig();
  const recipe = await prepare({ detailedCockpit: true });
  for (const level of [0, 1, 2]) {
    const all = draws(recipe, await build(recipe, level));
    const monitors = all.filter((d) => d.part.startsWith("live.screen."));
    if (level === 2) {
      expect(monitors).toHaveLength(0);
      continue;
    }
    checkDisplaySightlines(all, yWingAnchors().eye!.position);
    expect(monitors.map((m) => m.part).sort()).toEqual([
      "live.screen.energy",
      "live.screen.radar",
      "live.screen.systems",
      "live.screen.target",
    ]);
    for (const m of monitors) expect(m.range.indexCount).toBe(6);
    for (const part of [
      "live.stick",
      "live.stick.grip",
      "live.throttle",
      "live.lamp.threat",
      "live.lamp.damage",
      "live.lamp.boost",
    ])
      expect(all.some((d) => d.part === part)).toBe(true);
  }
  const legacy = await prepare();
  expect(draws(legacy, await build(legacy, 0)).some((d) => d.part.startsWith("live."))).toBe(false);
});

it("checks all flight instrument corners and control travel against native meshes", async () => {
  const { prepare, build } = await rig();
  const live = await prepare({ detailedCockpit: true });
  const stock = await prepare();
  for (const [lod, quality] of [
    [0, "high"],
    [0, "ultra"],
    [1, "standard"],
  ] as const) {
    cockpitClearance(
      draws(live, await build(live, lod, quality)),
      yWingAnchors().eye!.position,
      draws(stock, await build(stock, lod)),
      /^dash(?:\.|$)/,
    );
  }
}, 45000);
