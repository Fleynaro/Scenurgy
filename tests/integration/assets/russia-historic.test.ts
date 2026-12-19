import { it, expect } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeHistoric as decode,
  historicPalette as palette,
  surveyHistoric as survey,
  russiaManifest,
  linkHistoric,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "historic");
if (!card || !card.buildGeometry) throw Error("Missing historical house");
const build = card.buildGeometry.bind(card);
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const known = new Set(russiaManifest.symbols.map((s) => String(s.id)));
it("discovers an editable architectural grammar, not a style switch", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.some((c) => c.key === "russia/historic")).toBe(true);
  expect(card.fields.length).toBeGreaterThan(90);
  for (const props of [
    { style: "Baroque" },
    { bays: 4.2 },
    { missing: 1.1 },
    { fissure: NaN },
    { roof: "tower" },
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
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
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
it("retains genuine dimensions and hinge stock while upgrading the close profile", async () => {
  const pins = decode({ cupolas: 1, oriel: 0.9, pierHerms: 1, portico: 2, balconyWidth: 1.8 });
  let previous = 0;
  const targets = (d: ReturnType<typeof survey>["d"]) =>
    d.shapes
      .filter((s) => ["WindowPane", "EntranceDoor", "FloorSlab"].includes(s.type))
      .map((s) => [s.id, s.center, s.size]);
  const standard = targets(survey(pins, 361, 0).d);
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    expect(targets(survey(pins, 361, 0, false, undefined, geometryQuality).d)).toEqual(standard);
    const intact = await build({ ...defaults, ...pins }, { geometryQuality });
    const damage = await build({ ...defaults, ...pins, destructible: true }, { geometryQuality });
    const cost = measure(intact);
    expect(cost.triangles).toBeGreaterThan(previous);
    previous = cost.triangles;
    expect(measure(damage).triangles).toBe(previous);
    expect(damage.fracture?.components.filter((c) => c.solid).map((c) => c.part)).toEqual([
      "main.core",
    ]);
    expect(
      damage.fracture?.components
        .filter((c) => c.fixed)
        .every(
          (c) => c.part === "main.grade" || c.part.endsWith(".stoop") || c.part.includes(".step"),
        ),
    ).toBe(true);
    expect(damage.meshes.some(showsWindows)).toBe(false);
    expect(damage.fracture?.components.some((c) => c.breakaway && c.coreKind === "glass")).toBe(
      true,
    );
    expect(createGalleryDamageSession(damage).scale).toBe(damage.fracture?.scale);
    const controls = bindMechanisms(intact).mechanisms?.controls;
    expect(controls?.length).toBe(1);
    expect(controls?.[0]?.outputs.some((o) => o.part.endsWith(".right"))).toBe(true);
  }
}, 25000);
it("keeps pane loss, glass shards, damp and cracks independent at every exposure", async () => {
  for (const seed of [53, 86]) {
    const old = survey(decode({ abandonment: 1, cracks: 0, missing: 0, shattered: 0 }), seed, 0).d;
    expect(
      old.shapes.some((s) => ["OpeningBack", "PlasterCrack", "GlassShard"].includes(s.type)),
    ).toBe(false);
    const fresh = survey(decode({ abandonment: 0, cracks: 1, shattered: 1, boards: 1 }), seed, 0).d;
    for (const kind of ["PlasterCrack", "GlassShard", "OpeningBack", "Plank"])
      expect(fresh.shapes.some((s) => s.type === kind)).toBe(true);
    expect(fresh.shapes.some((s) => s.type === "WindowPane")).toBe(false);
    const model = await card.build({
      ...defaults,
      seed,
      cupolas: 1,
      oriel: 0.85,
      missing: 1,
      shattered: 1,
      openingWidth: 3,
      groundWidth: 0.82,
    });
    expect(model.meshes.some(showsWindows)).toBe(false);
    const surfaces = model.meshes.flatMap((m) => m.surfaces ?? []);
    expect(surfaces.some((s) => s.partType === "russia:GlassShard")).toBe(false);
    expect(
      surfaces.some((s) => s.partType === "russia:OpeningBack" && s.substance !== "russia:glass"),
    ).toBe(true);
  }
  const brick = decode({ finish: "brick", baseFinish: "brick", shattered: 1 });
  const surveyD = survey(brick, 1234, 0).d;
  const stops = surveyD.shapes.filter(
    (s) => s.type === "OpeningBack" || (s.type === "Fanlight" && s.id.endsWith(".fan")),
  );
  expect(stops.length).toBeGreaterThan(1);
  expect(stops.every((s) => palette(brick)[s.finish].stock === "plaster")).toBe(true);
  const fragments = surveyD.shapes.filter((s) => s.type === "GlassShard");
  const counts = new Map<string, number>();
  for (const piece of fragments) counts.set(piece.id, (counts.get(piece.id) ?? 0) + 1);
  expect(new Set(counts.values()).size).toBeGreaterThan(3);
  const older = palette(decode({ abandonment: 1 }));
  expect(older.glass).not.toEqual(palette(decode({ abandonment: 0 })).glass);
});
it("surveys high bay counts, shallow returns, abrupt arches and clipped terraces", async () => {
  for (const pins of [
    {
      bays: 17,
      balconyWidth: 3,
      entrancePeriod: 3,
      portico: 4,
      groundRise: 1,
      upperRise: 1,
      cupolas: 4,
      balustrade: 1,
    },
    {
      depth: 7,
      endBays: 7,
      groundWidth: 0.82,
      openingWidth: 3.1,
      groundRise: 1,
      upperRise: 1,
      doorWidth: 2.2,
      groundHeight: 3.2,
      storeyHeight: 3.1,
      cupolas: 1,
      oriel: 1,
    },
    {
      floors: 1,
      roof: "flat",
      pedimentRise: 0,
      entranceOffset: -8,
      lights: 1,
      arch: 0,
      cupolas: 0,
    },
  ]) {
    const model = await build({ ...defaults, ...pins }, { geometryQuality: "ultra" });
    expect(measure(model).triangles).toBeGreaterThan(200);
  }
});
it("signs the three distance schedules using the actual occupied shell", async () => {
  const p = decode({ cupolas: 1, oriel: 0.9, cracks: 0.3, shattered: 0.26, missing: 0.22 });
  const finishes = Object.fromEntries(
    Object.entries(palette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkHistoric,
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

it("projects physical glass only on broken shards, including the curved oriel", async () => {
  const model = await card.build({
    ...defaults,
    cupolas: 1,
    oriel: 0.88,
    shattered: 1,
    missing: 0,
    destructible: true,
  });
  const fragments = model.meshes.filter((m) =>
    m.surfaces?.some((s) => s.partType === "russia:GlassShard"),
  );
  expect(fragments.length).toBeGreaterThan(0);
  for (const mesh of fragments) {
    expect(mesh.stock).toBe("glass");
    const shards = mesh.surfaces?.filter((s) => s.partType === "russia:GlassShard");
    expect(shards?.every((s) => s.substance === "russia:glass" && !s.windowOpening)).toBe(true);
    expect(shards?.some((s) => s.part.startsWith("house.t0."))).toBe(true);
  }
  expect(model.meshes.some(showsWindows)).toBe(false);
  expect(
    model.fracture?.components.some(
      (c) => c.part.endsWith(".shards") && c.breakaway && c.coreKind === "glass",
    ),
  ).toBe(true);
});
it("joins mirrored wings without intersecting occupied cores or fictitious entry ports", async () => {
  const pins = {
    westBays: 3,
    eastBays: 5,
    wingFloors: 2,
    wingDepth: 2,
    wingSetback: 0.2,
    floors: 4,
    bays: 6,
  };
  const p = decode(pins);
  const { bearings, area, entries } = survey(p, 1, 0);
  const [main, west, east] = bearings;
  if (!main || !east || !west) throw Error("Missing bearing");
  expect(west.center[0] + west.size[0] / 2).toBeCloseTo(-main.size[0] / 2);
  expect(east.center[0] - east.size[0] / 2).toBeCloseTo(main.size[0] / 2);
  expect(entries.length).toBe(0);
  expect(area).toBeCloseTo(
    main.size[0] * main.size[2] * 4 + (west.size[0] + east.size[0]) * west.size[2] * 2,
  );
  const model = await card.build({ ...defaults, ...pins, destructible: true });
  expect(
    model.fracture?.components
      .filter((c) => c.solid)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["east.core", "main.core", "west.core"]);
});

it("guards narrow and tall return stock, repeated and single-landings", async () => {
  const cases = [
    {
      bays: 3,
      depth: 7,
      endBays: 7,
      floors: 6,
      storeyHeight: 6,
      groundHeight: 6,
      westBays: 1,
      eastBays: 2,
      wingDepth: 1,
      wingFloors: 5,
      upperRise: 0.01,
      groundRise: 1,
      surround: 0.25,
      balconyFloor: 2,
      balconyRepeat: 1,
      portico: 4,
      entrancePeriod: 1,
    },
    {
      bays: 5,
      depth: 30,
      endBays: 1,
      floors: 2,
      groundHeight: 3.2,
      storeyHeight: 3.1,
      upperRise: 1,
      groundRise: 1,
      groundWidth: 0.82,
      axisWidth: 0.84,
      openingHeight: 4,
      doorHeight: 2.85,
      arch: 1.22,
      lights: 5,
      hoodRise: 0.6,
      westBays: 2,
      wingFloors: 5,
    },
  ];
  for (const pins of cases) {
    const model = await card.build({ ...defaults, ...pins });
    const { d } = survey(decode(pins), 104, 0);
    expect(d.shapes.every((s) => s.points || s.size.every((x) => x > 0))).toBe(true);
    expect(measure(model).triangles).toBeGreaterThan(1000);
  }
});

it("keeps coprime deck rhythms apart and the corner entrance outside the drum", () => {
  for (const level of [0, 1, 2]) {
    const p = decode({
      entrancePeriod: 4,
      bays: 17,
      extraStack: 3,
      balconyWidth: 3,
      cupolas: 1,
      oriel: 1,
      orielStart: 1,
    });
    const { d } = survey(p, 527, level);
    const slabs = d.shapes
      .filter((s) => s.type === "FloorSlab")
      .sort((a, b) => a.center[0] - b.center[0]);
    expect(slabs.length).toBeGreaterThanOrEqual(8);
    for (let i = 1; i < slabs.length; ++i) {
      const a = slabs[i - 1],
        b = slabs[i];
      if (!a || !b) throw Error("Missing balcony");
      expect(a.center[0] + a.size[0] / 2).toBeLessThan(b.center[0] - b.size[0] / 2);
    }
    const drum = d.shapes.filter((s) => s.type === "Drum").flatMap((s) => s.points ?? []);
    expect(Math.min(...drum.map((v) => v[1]))).toBeCloseTo(p.plinth + p.groundHeight);
  }
});
it("separates ordinary glazing and occupancy through a real Models pick", async () => {
  const m = await card.build({ ...defaults, bays: 5, destructible: true });
  const session = createGalleryDamageSession(m);
  const point = () => session.pick([-3.46, 2.24, 10], [0, 0, -1], 12);
  const pane = point();
  if (!pane) throw Error("Missing facade");
  expect(pane.part.endsWith(".pane")).toBe(true);
  expect(session.impact(pane, 1, 0.31).removed).toBeGreaterThan(0);
  expect(point()?.part).not.toBe(pane.part);
  expect(createGalleryDamageSession(m).pick([-3.46, 2.24, 10], [0, 0, -1], 12)).toEqual(pane);
}, 20000);

it("replaces occupied backing with entrances and stair witnesses",async()=>{
 const p=decode({interior:true,bays:3,endBays:3,depth:12,floors:2,westBays:1,eastBays:0,entrancePeriod:0,upperUse:"office"});
 const finishes=Object.fromEntries(Object.entries(palette(p)).map(([k,v])=>["russia:finish."+k,v]));
 const model=await buildGalleryProvider(russiaManifest,linkHistoric,p,2,312,finishes,{min:[-80,0,-50],max:[80,60,50]},"assembly",c=>{
   expect(c.attachments).toHaveLength(1);
   expect(c.parts.some(part=>part.type==="russia:OfficeSuite")).toBe(true);
   expect(c.parts.every(part=>known.has(part.type))).toBe(true);
 });
 expect(measure(model).triangles).toBeGreaterThan(300);
});
