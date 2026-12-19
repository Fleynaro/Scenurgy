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
  decodeXWingParameters,
  linkXWing,
  xWingAnchors,
  xWingDesign,
  xWingInspectionManifest,
  xWingProvider,
  xWingFields,
} from "@scenurgy/star-wars-pack/spacecraft/x-wing";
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
  const manifest = await xWingInspectionManifest();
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
  const operation = new AssetRegistry(catalog, [linkXWing(pin)]).open(
    "star-wars:Starfighter",
    xWingProvider,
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
    job: parseLocalId("t65", ""),
  };
  const control = { signal: new AbortController().signal };
  const input = {
    frame,
    token,
    budget,
    catalog: catalog.lock,
    feature: "bay/t65",
    seed: parseWorldSeed(65),
    reads: [],
    dependencyFingerprint: await canonicalHash([]),
    scope: { min: [-16, -16, -16], max: [16, 16, 16] } as const,
  };
  const prepare = async (params: ProviderData = {}) =>
    witness(await operation.prepare({ ...input, params }, control));
  const build = async (
    prepared: PreparedAsset,
    level: number,
    geometryQuality?: GalleryGeometryQuality,
  ) =>
    witness(await operation.build({ prepared, level, token, budget, ...(geometryQuality ? { geometryQuality } : {}) }, control));
  return { operation, token, control, prepare, build };
}
it("links a distinct inspection edition; rebuilds exact surface ownership while thinning the geometry", async () => {
  expect(starWarsManifest.symbols.some((s) => s.id === xWingProvider)).toBe(false);
  const { build, prepare } = await setup(),
    recipe = await prepare();
  expect(recipe.construction.attachments.map((a) => a.id)).toEqual(["seat", "eye", "astromech"]);
  let prior = 24000;
  for (const level of [0, 1, 2]) {
    const built = await build(structuredClone(recipe), level),
      all = draws(recipe, built);
    expect(geometryDigest(await build(recipe, level))).toBe(geometryDigest(built));
    expect(validateBuiltAsset(recipe, built).bytes).toBeLessThan(1300000);
    expect(new Set(all.map((r) => r.part))).toEqual(
      new Set(recipe.construction.lods[level]?.exactParts),
    );
    expect(built.geometry.length).toBeLessThanOrEqual(14);
    expect(triangleCount(built)).toBeLessThan(prior);
    prior = triangleCount(built);
    expect(extents(all, 2)).toEqual([-6.25, 6.25]);
    expect(all.some((v) => v.part === "pilot")).toBe(level < 2);
    expect(all.some((v) => v.part === "panel.centre")).toBe(level < 2);
    expect(axisHit(all, 0.021, -0.268, 1, 1)?.part).toBe("canopy");
  }
});
it("keeps the optical centreline open and moves the pilot reference with the real seat", async () => {
  const { prepare, build } = await setup();
  for (const seatSlide of [-0.05, 0.1])
    for (const canopy of [0, 90]) {
      const patch = { canopy, opacity: 25, seatSlide, frame: 132, backrest: 16 },
        recipe = await prepare(patch);
      const { eye, seat } = xWingAnchors(patch);
      if (!eye || !seat) throw Error("No fitted pilot");
      expect(eye.position[2]).toBeCloseTo(seatSlide - 0.234, 8);
      expect(recipe.construction.slots.find((s) => s.part === "canopy.front")?.optical).toEqual({
        kind: "transmissive",
        transmittance: 0.75,
      });
      const all = draws(recipe, await build(recipe, 0));
      // Nearest hit from inside looking forward, not a ray fired through
      // the entire ship from its nose. Raising the canopy clears this ray.
      expect(axisHit(all, 0, eye.position[1], 2, -1, eye.position[2])?.part).toBe(
        canopy ? undefined : "canopy.front",
      );
      expect(axisHit(all, 0, seat.position[2], 1, 1, eye.position[1])?.part).toBe("pilot");
      const lid = axisHit(all, 0, seat.position[2], 1, 1)?.part;
      // Advancing the seat can put the roof arch directly overhead. A
      // fully raised cover must instead expose the actual cushion.
      if (canopy) expect(lid).toBe("pilot");
      else expect(["canopy", "canopy.arch"]).toContain(lid);
    }
  const noSeat = await prepare({ interior: false, gear: true });
  expect(noSeat.construction.attachments.map((x) => x.id)).toEqual(["deck", "astromech"]);
  expect(
    noSeat.construction.parts.some((x) => x.id.startsWith("pilot") || x.id.startsWith("panel.")),
  ).toBe(false);
});
it("rotates rigidly at fractional settings and keeps all four banks apart under crossed dimensional extremes", async () => {
  const { prepare, build } = await setup();
  let previous = 0;
  for (const opening of [0, 0.1, 23.4, 50, 91.7, 100]) {
    const params = {
      opening,
      spread: 18,
      engineRadius: 0.62,
      span: 13.5,
      sweep: -0.23,
      tipChord: 1.9,
      engineRibs: 9,
      bands: 8,
    };
    const recipe = await prepare(params);
    const all = draws(recipe, await build(recipe, 0));
    const a = (opening * 0.18 * Math.PI) / 180;
    for (const side of ["port", "starboard"]) {
      const upper = all.filter((r) => r.part.startsWith(side + ".upper")),
        lower = all.filter((r) => r.part.startsWith(side + ".lower"));
      expect(extents(upper, 1)[0]).toBeGreaterThan(2.9);
      expect(extents(lower, 1)[1]).toBeLessThan(2.9);
      for (const [label, radial, normal] of [
        ["tip", 13.5 / 2 - 0.81, 0.246],
        ["pod", 1.15, 0.62 * 1.035 + 0.022],
      ] as const) {
        const sample = upper.filter((x) => x.part === side + ".upper." + label);
        const [y0, y1] = extents(sample, 1);
        expect((y0 + y1) / 2).toBeCloseTo(2.924 + radial * Math.sin(a) + normal * Math.cos(a), 4);
      }
    }
    const rise = extents(
      all.filter((x) => x.part === "starboard.upper.tip"),
      1,
    )[1];
    expect(rise).toBeGreaterThan(previous);
    previous = rise;
  }
}, 16000);
it("holds three true deck contacts, clears the open inlets and lifts the widest deployed tips off the deck", async () => {
  const { prepare, build } = await setup();
  for (const [length, span, opening, engineRadius] of [
    [10, 10, 0, 0.46],
    [12.5, 11.75, 39.7, 0.55],
    [15, 13.5, 100, 0.62],
  ] as const) {
    const p = {
      length,
      span,
      opening,
      engineRadius,
      spread: 18,
      stance: 1.64,
      gear: true,
      canopy: 90,
      collar: false,
      engineRibs: 9,
      bands: 8,
    };
    const recipe = await prepare(p),
      anchors = xWingAnchors(p);
    expect(anchors.pads.length).toBe(3);
    for (const level of [0, 1, 2]) {
      const all = draws(recipe, await build(recipe, level));
      expect(extents(all, 1)[0]).toBe(0);
      // Trace into the actual empty well with the hatch raised. Probe
      // centre and opposing corners in each scale and optical representation.
      const [x, y, z] = anchors.astromech.position,
        k = length / 12.5;
      for (const side of [-1, 0, 1]) {
        const ray = axisHit(all, x + side * 0.41 * k, z + side * 0.29 * k, 1, 1);
        expect(ray?.part).toBe("socket");
        expect(ray?.height).toBeCloseTo(y, 5);
      }
      expect(
        extents(
          all.filter((x) => x.part.includes(".lower.tip")),
          1,
        )[0],
      ).toBeGreaterThan(0.16);
      for (const pad of anchors.pads)
        expect(axisHit(all, pad.position[0], pad.position[2], 1, -1)).toMatchObject({
          part: pad.id,
          height: 0,
        });
      const foil = all.filter((x) =>
        ["starboard.upper", "starboard.upper.hinge", "starboard.upper.shoulder"].includes(x.part),
      );
      expect(extents(foil, 2)[1]).toBeLessThan((-1.46 * length) / 12.5);
    }
  }
}, 16000);
it("builds all presets through the actual staged card; stage follows gear, not a pose label", async () => {
  const card: GalleryBuilder | undefined = cards.find((c) => c.id === "x-wing");
  if (!card) throw Error("T-65 not discoverable");
  expect(xWingFields).toHaveLength(37);
  for (const preset of card.presets) {
    let prior = 32000;
    for (const lod of ["near", "mid", "far"]) {
      const gear = lod === "mid" ? !preset.values.gear : preset.values.gear === true;
      const model = await card.build(checkedGalleryValues(card, { ...preset.values, lod, gear }));
      expect(Number(model.facts?.["Resident parts"] ?? 0) > 0).toBe(
        preset.values.astromech === true,
      );
      expect(model.stage?.profile).toBe(gear ? "deck" : "orbit");
      const cost = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
      expect(cost).toBeLessThan(prior);
      prior = cost;
      expect(model.meshes.every((m) => !m.background)).toBe(true);
    }
  }
}, 16000);
it("places a removable independent resident under the dorsal collar, without a duplicate dome", async () => {
  const card: GalleryBuilder | undefined = cards.find((c) => c.id === "x-wing");
  if (!card) throw Error("T-65 not discoverable");
  for (const [length, canopy, gear, domeTurn] of [
    [10, 0, false, -160],
    [15, 90, true, 160],
  ] as const) {
    const controls = { length, canopy, gear };
    const { lip, astromech } = xWingAnchors(controls);
    const project = (installed: boolean) =>
      card.build(
        checkedGalleryValues(card, {
          ...card.presets[0]?.values,
          ...controls,
          domeTurn,
          astromech: installed,
        }),
      );
    const [bare, installed] = await Promise.all([project(false), project(true)]);
    const resident = installed.meshes.filter((m) => m.part.startsWith("resident."));
    expect(resident.length).toBeGreaterThan(0);
    expect(installed.meshes.length).toBe(bare.meshes.length + resident.length);
    expect(bare.meshes.some((m) => m.part.startsWith("resident."))).toBe(false);
    const k = length / 12.5;
    let low = Infinity,
      high = -Infinity,
      radial = 0,
      width = 0,
      depth = 0;
    for (const { positions } of resident) {
      for (let j = 0; j < positions.length; j += 3) {
        const x = (positions[j] ?? NaN) / k,
          y = positions[j + 1] ?? NaN,
          z = ((positions[j + 2] ?? NaN) - lip.position[2]) / k;
        low = Math.min(low, y);
        high = Math.max(high, y);
        width = Math.max(width, Math.abs(x));
        depth = Math.max(depth, Math.abs(z));
        if (y > lip.position[1] + 0.09 * k) radial = Math.max(radial, Math.hypot(x, z));
      }
    }
    expect(width).toBeLessThan(0.435);
    expect(depth).toBeLessThan(0.31);
    expect(low).toBeCloseTo(astromech.position[1], 5);
    expect((high - lip.position[1]) / k).toBeCloseTo(0.325, 2);
    expect(radial).toBeGreaterThan(0.18);
    expect(radial).toBeLessThan(0.265);
  }
}, 16000);
it("does not turn edits into a preset lookup; rejects malformed replay, unsupported LOD and exhausted work", async () => {
  const { operation, token, control, prepare, build } = await setup();
  const prepared = await prepare(),
    paint = await prepare({ paintColor: 0x125633, wear: 23 });
  expect(prepared.digest).not.toBe(paint.digest);
  expect(geometryDigest(await build(prepared, 0))).toBe(geometryDigest(await build(paint, 0)));
  for (const bad of [
    null,
    { opening: 102 },
    { canopy: -0.1 },
    { bands: 4.3 },
    { bodyColor: 1.073 },
    { gear: 0 },
    { engineRadius: NaN },
    { style: "red" },
  ])
    expect(() => decodeXWingParameters(bad)).toThrow();
  const input = { prepared, token, level: 0, budget };
  const incomplete = { ...prepared, parameters: { design: xWingDesign, length: 12.5 } };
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

it("mounts all eight interchangeable astromech chassis below the dorsal opening across LODs", async () => {
  const card = cards.find((c) => c.id === "x-wing");
  if (!card) throw Error("T-65 not discoverable");
  const length = 12.5;
  const { lip, astromech } = xWingAnchors({ length });
  for (const droidSeries of ["R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9"])
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(
        checkedGalleryValues(card, {
          ...card.presets[0]?.values,
          length,
          droidSeries,
          astromech: true,
          domeTurn: 137,
          lod,
        }),
      );
      expect(model.facts?.Resident).toBe(droidSeries === "R2" ? "R2-D2" : droidSeries);
      const resident = model.meshes.filter((m) => m.part.startsWith("resident."));
      expect(resident.length).toBeGreaterThan(0);
      let low = Infinity;
      let high = -Infinity;
      let width = 0;
      let depth = 0;
      for (const { positions } of resident) {
        for (let j = 0; j < positions.length; j += 3) {
          const x = positions[j] ?? NaN;
          const y = positions[j + 1] ?? NaN;
          const z = (positions[j + 2] ?? NaN) - lip.position[2];
          width = Math.max(width, Math.abs(x));
          depth = Math.max(depth, Math.abs(z));
          low = Math.min(low, y);
          high = Math.max(high, y);
        }
      }
      expect(width).toBeLessThan(0.435);
      expect(depth).toBeLessThan(0.31);
      expect(low).toBeCloseTo(astromech.position[1], 5);
      expect(high).toBeGreaterThan(lip.position[1] + 0.13);
    }
}, 16000);

it("exports independent live glass rectangles, control pivots and lamps only at cockpit LODs", async () => {
  const { prepare, build } = await setup();
  const recipe = await prepare({ detailedCockpit: true });
  for (const level of [0, 1, 2]) {
    const all = draws(recipe, await build(recipe, level));
    const monitors = all.filter((d) => d.part.startsWith("live.screen."));
    if (level === 2) {
      expect(monitors).toHaveLength(0);
      continue;
    }
    checkDisplaySightlines(all, xWingAnchors().eye!.position);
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
  const { prepare, build } = await setup();
  const live = await prepare({ detailedCockpit: true });
  const stock = await prepare();
  for (const [lod, quality] of [
    [0, "high"],
    [0, "ultra"],
    [1, "standard"],
  ] as const) {
    cockpitClearance(
      draws(live, await build(live, lod, quality)),
      xWingAnchors().eye!.position,
      draws(stock, await build(stock, lod)),
      /^(?:pilot\.(?:stick|key)|panel\.(?:centre|left|right)(?:\.|$))/,
    );
  }
}, 45000);
