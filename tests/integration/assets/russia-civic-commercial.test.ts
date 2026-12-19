import { it, expect } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeCivic as decode,
  civicPalette as palette,
  surveyCivic as survey,
  russiaManifest,
  linkCivic,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "civic-commercial");
if (!card || !card.buildGeometry) throw Error("Missing civic-commercial building");
const build = card.buildGeometry.bind(card);
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const known = new Set(russiaManifest.symbols.map((s) => String(s.id)));
it("discovers an editable architectural grammar, not a style switch", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.some((c) => c.key === "russia/civic-commercial")).toBe(true);
  expect(card.fields.length).toBeGreaterThan(90);
  for (const props of [
    { style: "Baroque" },
    { bays: 4.2 },
    { missing: 1.1 },
    { fissure: NaN },
    { header: "tower" },
    { abandonment: -0.04 },
  ])
    expect(() => decode(props)).toThrow();
  expect(() => survey(decode({}), 13, 0, false, AbortSignal.abort())).toThrow();
});
it.each(card.presets)(
  "builds all distance schedules for $name",
  async ({ values }) => {
    const hits = new Map<string, string>();
    let prev = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const cost = measure(model);

      expect(cost.triangles).toBeLessThan(prev);
      prev = cost.triangles;
      expect(cost.bytes).toBeLessThan(14 * 1024 * 1024);
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(model.fracture).toBeUndefined();
      const openings = new Set<number>();
      for (const mesh of model.meshes) {
        expect(mesh.stock).toBeTruthy();
        let start = 0;
        for (const s of mesh.surfaces ?? []) {
          if (
            s.firstIndex !== start ||
            !s.partType ||
            !known.has(s.partType) ||
            !s.substance ||
            !known.has(s.substance)
          )
            throw Error("Invalid stock " + s.part);
          if (lod === "near") hits.set(s.slot, s.part);
          else if (hits.get(s.slot) !== s.part) throw Error("New slot at reduced detail " + s.slot);
          if (s.windowOpening) {
            if (s.partType !== "russia:WindowPane") throw Error("Room on solid infill " + s.part);
            openings.add(s.windowOpening);
          }
          start += s.indexCount;
        }
        expect(start).toBe(mesh.indices.length);
      }
      expect(openings.size).toBe(model.facts?.Windows);
      const glass = model.meshes.find(showsWindows);
      if (!glass) throw Error("No windows");
      expect(windowChart(glass)?.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
    }
  },
  20000,
);
it("supports stable slab, doorway and light stations across all device schedules", async () => {
  const p = decode({
    bays: 5,
    floors: 4,
    screenFirst: 1,
    screenWidth: 3,
    screenPeriod: 4,
    endDecks: 2,
    header: "ОФИС",
    orderRound: 0.7,
    cooling: 1,
  });
  const stock = (d: ReturnType<typeof survey>["d"]) =>
    d.shapes
      .filter((s) => ["WindowPane", "EntranceDoor", "FloorSlab"].includes(s.type))
      .map((s) => [s.id, s.center, s.size]);
  const fixed = stock(survey(p, 889, 0).d);
  let previous = 0;
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const options = { geometryQuality };
    expect(stock(survey(p, 889, 0, false, undefined, geometryQuality).d)).toEqual(fixed);
    const intact = await build({ ...defaults, ...p }, options);
    const model = await build({ ...defaults, ...p, destructible: true }, options);
    const cost = measure(intact).triangles;
    expect(cost).toBeGreaterThan(previous);
    previous = cost;
    expect(measure(model).triangles).toBe(cost);
    expect(
      model.fracture?.components
        .filter((c) => c.solid)
        .map((c) => c.part)
        .sort(),
    ).toEqual(["main.core", "podium.core"]);
    expect(
      model.fracture?.components
        .filter((c) => c.fixed)
        .every(
          (c) => c.part === "podium.grade" || c.part.endsWith(".stoop") || c.part.includes(".step"),
        ),
    ).toBe(true);
    expect(model.meshes.some(showsWindows)).toBe(false);
    expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
    const controls = bindMechanisms(intact).mechanisms?.controls;
    expect(controls?.length).toBe(1);
    expect(controls?.[0]?.outputs.some((o) => o.part.endsWith(".right"))).toBe(true);
  }
}, 25000);
it("does not couple age to pane loss or cracks; broken enamel stays distinct from brittle glazing", async () => {
  const p = decode({
    floors: 5,
    screenFirst: 1,
    screenWidth: 2,
    screenPeriod: 3,
    bowEvery: 3,
    endDecks: 1,
    groundRise: 0.6,
  });
  for (const seed of [52, 81]) {
    const clean = survey({ ...p, cracks: 0, abandonment: 1, missing: 0, shattered: 0 }, seed, 0).d;
    expect(
      clean.shapes.some((s) => ["GlassShard", "OpeningBack", "PlasterCrack"].includes(s.type)),
    ).toBe(false);
    const damaged = survey({ ...p, abandonment: 0, cracks: 1, shattered: 1, boards: 1 }, seed, 0).d;
    for (const type of ["PlasterCrack", "GlassShard", "OpeningBack", "Plank"])
      expect(damaged.shapes.some((s) => s.type === type)).toBe(true);
    expect(damaged.shapes.some((s) => s.type === "WindowPane")).toBe(false);
    const absent = await card.build({ ...defaults, ...p, seed, missing: 1, shattered: 1 });
    expect(absent.meshes.some(showsWindows)).toBe(false);
    expect(
      absent.meshes.some((m) => m.surfaces?.some((s) => s.partType === "russia:GlassShard")),
    ).toBe(false);
  }
  const shards = await card.build({ ...defaults, ...p, shattered: 1, destructible: true });
  const faces = shards.meshes.flatMap((m) => m.surfaces ?? []);
  for (const type of ["GlassShard", "BalconyGuard"]) {
    const panels = faces.filter((s) => s.partType === "russia:" + type);
    expect(panels.length).toBeGreaterThan(0);
    expect(panels.every((s) => !s.windowOpening && s.substance === "russia:glass")).toBe(true);
  }
  expect(
    faces.some((s) => s.partType === "russia:Spandrel" && s.substance === "russia:metal"),
  ).toBe(true);
}, 20000);
it("stacks two closed bearing volumes and changes podium extent independently", () => {
  for (const level of [0, 1, 2]) {
    const p = decode({
      floors: 8,
      podiumFloors: 3,
      bays: 5,
      eastBays: 3,
      westBays: 2,
      forecourt: 5,
      yard: 12,
      entrancePeriod: 2,
    });
    const { entries, area, bearings, d } = survey(p, 321, level);
    expect(entries).toEqual([]);
    const [a, b] = bearings;
    if (!a || !b) throw Error("Missing bearing");
    expect(a.center[1] + a.size[1] / 2).toBeCloseTo(b.center[1] - b.size[1] / 2);
    expect([b.center[0], b.center[2]]).toEqual([0, 0]);
    expect(a.size[0]).toBeCloseTo(10 * p.bayWidth);
    expect(a.size[2]).toBeCloseTo(p.depth + 17);
    expect(area).toBeCloseTo(3 * a.size[0] * a.size[2] + 5 * b.size[0] * b.size[2]);
    expect(d.shapes.filter((s) => s.type === "EntranceDoor")).toHaveLength(10);
  }
});
it("admits narrow and wide extremes without negative or unowned stock", () => {
  for (const pins of [
    {
      bays: 3,
      floors: 2,
      podiumFloors: 4,
      depth: 11,
      endBays: 9,
      forecourt: 14,
      yard: 12,
      canopyBand: 0.8,
      doorHeight: 2.85,
      groundHeight: 3.4,
      entrancePeriod: 1,
    },
    {
      bays: 11,
      floors: 16,
      bowEvery: 2,
      screenFirst: 1,
      screenWidth: 11,
      twin: 1,
      orderRound: 1,
      cupolas: 4,
      header: "БАНК",
      blankReturns: 8,
    },
    {
      bays: 32,
      floors: 10,
      header: "РОССИЯ",
      letterRise: 3.4,
      screenWidth: 0,
      endDecks: 2,
      deckBays: 9,
    },
    {
      bays: 8,
      floors: 24,
      header: "ЦЕНТР",
      screenWidth: 8,
      screenRows: 4,
      screenLights: 7,
      missing: 0.5,
      shattered: 0.92,
    },
  ]) {
    const { d } = survey(decode(pins), 212, 0, true, undefined, "ultra");
    expect(d.shapes.every((s) => s.points || s.size.every((n) => n > 0))).toBe(true);
    expect(d.shapes.every((s) => known.has("russia:" + s.type))).toBe(true);
  }
});
it("seals the same physical apertures and three LOD schedules for an installed provider", async () => {
  const p = decode({
    bays: 4,
    floors: 3,
    endBays: 2,
    depth: 11,
    cupolas: 1,
    bowEvery: 3,
    header: "ОТЕЛЬ",
    cracks: 0.17,
    missing: 0.11,
    shattered: 0.13,
    orderRound: 1,
    endDecks: 1,
  });
  const finishes = Object.fromEntries(
    Object.entries(palette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkCivic,
      p,
      level,
      312,
      finishes,
      { min: [-80, 0, -50], max: [80, 60, 50] },
      "assembly",
      (c) => {
        expect(c.lods.length).toBe(3);
        expect(c.parts.every((part) => known.has(part.type))).toBe(true);
        expect(c.attachments).toHaveLength(0);
        expect(c.supports[0]?.mode).toBe("requiresSupport");
        expect(c.slots.every((s) => known.has(s.appearance) && known.has(s.substance))).toBe(true);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(300);
  }
}, 30000);

it("uses the physical pane for a Models hit and restores it on a fresh session", async () => {
  const p = decode({
    bays: 5,
    canopyWidth: 1.5,
    screenFirst: 1,
    screenWidth: 3,
    header: "ЦЕНТР",
    endDecks: 2,
    shattered: 0,
    missing: 0,
  });
  const opts = { ...defaults, ...p, destructible: true };
  const model = await card.build(opts),
    before = createGalleryDamageSession(model);
  const pick = (s: ReturnType<typeof createGalleryDamageSession>) =>
    s.pick([3.35, 2.21, 28], [0, 0, -1], 25);
  const current = pick(before);
  if (!current) throw Error("Expected a front light");
  expect(current.part.endsWith(".pane")).toBe(true);
  expect(before.impact(current, 1, 0.31).removed).toBeGreaterThan(0);
  expect(pick(before)?.part).not.toBe(current.part);
  expect(pick(createGalleryDamageSession(model))).toEqual(current);
  expect(palette({ ...p, enamelGloss: 0 }).rail.clearFinish).toBe(0);
  expect(palette({ ...p, enamelGloss: 1, wear: 0 }).rail.clearFinish).toBe(1);
}, 20000);
it("publishes every sign as independent, supported strokes without moving the occupied levels", () => {
  const tall = decode({ bays: 5, floors: 5 }),
    initial = survey(tall, 7, 1);
  for (const header of ["ОТЕЛЬ", "РОССИЯ", "БАНК", "ОФИС", "ЦЕНТР"] as const) {
    const s = survey({ ...tall, header }, 7, 1);
    expect(s.bearings).toEqual(initial.bearings);
    expect(new Set(s.d.shapes.filter((q) => q.type === "SignLetter").map((q) => q.id)).size).toBe(
      header.length,
    );
  }
});

it("replaces occupied backing with entrances and stair witnesses",async()=>{
 const p=decode({interior:true,bays:3,endBays:3,depth:12,floors:2,westBays:1,eastBays:0,entrancePeriod:0,upperUse:"office"});
 const finishes=Object.fromEntries(Object.entries(palette(p)).map(([k,v])=>["russia:finish."+k,v]));
 const model=await buildGalleryProvider(russiaManifest,linkCivic,p,2,312,finishes,{min:[-80,0,-50],max:[80,60,50]},"assembly",c=>{
   expect(c.attachments).toHaveLength(1);
   expect(c.parts.some(part=>part.type==="russia:OfficeSuite")).toBe(true);
   expect(c.parts.every(part=>known.has(part.type))).toBe(true);
 });
 expect(measure(model).triangles).toBeGreaterThan(300);
});
