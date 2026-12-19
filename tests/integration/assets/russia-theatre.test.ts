import { it, expect } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeTheatre as decode,
  theatrePalette as palette,
  surveyTheatre as survey,
  russiaManifest,
  linkTheatre,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "theatre");
if (!card) throw Error("Missing Theatre");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const known = new Set(russiaManifest.symbols.map((s) => s.id));

it("discovers independent, validated primitive edits instead of a style switch", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.some((c) => c.key === "russia/theatre")).toBe(true);
  expect(card.fields.length).toBeGreaterThan(80);
  expect(card.presets.length).toBeGreaterThanOrEqual(6);
  for (const pins of [
    { style: "Empire" },
    { pair: 3 },
    { flank: 1.5 },
    { axes: 3.2 },
    { wear: NaN },
    { rust: -0.1 },
    { extraFloors: 4 },
    { age: Infinity },
  ])
    expect(() => decode(pins)).toThrow();
});

it.each(card.presets)(
  "keeps real per-opening hits, three schedules and optical stock in $name",
  async ({ values }) => {
    const owners = new Map<string, string>();
    let triangles = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const cost = measure(model);
      expect(cost.triangles).toBeLessThan(triangles);
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
      triangles = cost.triangles;
      expect(model.meshes.length).toBeLessThanOrEqual(32);
      expect(model.mechanisms?.controls.length).toBe(values.doors);
      expect(model.fracture).toBeUndefined();
      const apertures = new Set<number>();
      for (const mesh of model.meshes) {
        expect(mesh.stock).toBeTruthy();
        let start = 0;
        for (const slot of mesh.surfaces ?? []) {
          if (
            slot.firstIndex !== start ||
            !slot.partType ||
            !known.has(slot.partType) ||
            !slot.substance ||
            !known.has(slot.substance)
          )
            throw Error("Invalid hit: " + slot.slot);
          if (lod === "near") owners.set(slot.slot, slot.part);
          else if (owners.get(slot.slot) !== slot.part) throw Error("LOD drift: " + slot.slot);
          if (slot.windowOpening) {
            if (slot.partType !== "russia:WindowPane") throw Error("Interior on trim " + slot.part);
            apertures.add(slot.windowOpening);
          }
          start += slot.indexCount;
        }
        expect(start).toBe(mesh.indices.length);
      }
      const glazing = model.meshes.find(showsWindows);
      if (!glazing) throw Error("No exterior aperture chart");
      expect(windowChart(glazing)?.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
      expect(apertures.size).toBe(model.facts?.["Intact windows"]);
    }
  },
  20000,
);

it("admits signed near, mid and far schedules on the same physical shell", async () => {
  const p = decode({});
  const finishes = Object.fromEntries(
    Object.entries(palette(p)).map(([role, v]) => ["russia:finish." + role, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkTheatre,
      p,
      level,
      312,
      finishes,
      { min: [-80, 0, -50], max: [80, 60, 50] },
      "assembly",
      (c) => {
        expect(c.lods.length).toBe(3);
        expect(c.parts.every((part) => known.has(part.type))).toBe(true);
        expect(c.supports[0]?.mode).toBe("requiresSupport");
        expect(c.attachments).toHaveLength(0);
        expect(c.slots.every((s) => known.has(s.appearance) && known.has(s.substance))).toBe(true);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(300);
  }
}, 30000);

it("opens the storm doors while maintaining a sealed shell", async () => {
  const m = await card.build({ ...defaults, destructible: true });
  expect(m.meshes.some(showsWindows)).toBe(false);
  expect(m.fracture?.components.some((c) => c.breakaway && c.coreKind === "glass")).toBe(true);
  expect(bindMechanisms(m).mechanisms?.controls).toHaveLength(defaults.doors as number);
  expect(
    m.fracture?.components
      .filter((c) => c.solid)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["attic.core", "east.core", "fly.core", "hall.core", "west.core"]);
  expect(
    m.fracture?.components
      .filter((c) => c.fixed)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["east.base", "hall.base", "porch.base", "west.base"]);
  expect(m.emissionControls).toHaveLength(2);
  expect(createGalleryDamageSession(m).scale).toBe(m.fracture?.scale);
});
it("stays finite and positive at the ends of the public sliders", async () => {
  for (const bound of ["min", "max"] as const) {
    const pins = Object.fromEntries(
      card.fields.filter((f) => f.kind === "range").map((f) => [f.key, f[bound]]),
    );
    const m = await card.build(checkedGalleryValues(card, { ...defaults, ...pins }));
    expect(measure(m).size.length).toBe(3);
  }
  expect(() => survey(decode({}), 1, 0, false, AbortSignal.abort())).toThrow();
});
it("changes close-up workmanship without shifting bearings, signed materials or distant schedules", async () => {
  const inspect = card.buildGeometry?.bind(card);
  if (!inspect) throw Error("Missing geometry controls");
  for (const { values } of card.presets) {
    let last = 0;
    for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
      const m = await inspect(values, { geometryQuality });
      const { triangles, bytes } = measure(m);
      expect(triangles).toBeGreaterThan(last);
      expect(bytes).toBeLessThan(8 * 1024 * 1024);
      last = triangles;
    }
    for (const lod of ["mid", "far"]) {
      const v = { ...values, lod };
      expect(measure(await inspect(v, { geometryQuality: "ultra" }))).toEqual(
        measure(await card.build(v)),
      );
    }
  }
}, 20000);
it("treats glazing and laid stone as separate material strikes", async () => {
  const p = {
    ...defaults,
    side: 1,
    storeys: 1,
    roundness: 0,
    ribs: 0,
    bars: 0,
    transoms: 0,
    destructible: true,
  };
  const m = await card.build(p);
  const s = createGalleryDamageSession(m);
  // East elevation, centre of the single return pane, away from any framing.
  const pick = () => s.pick([40, 11.47, -16.25], [-1, 0, 0]);
  const hit = pick();
  if (!hit) throw Error("Missing return glazing");
  expect(hit.part).toBe("east.right.b0.upper0.pane");
  expect(s.impact(hit, 0.18).removed).toBeGreaterThan(0);
  const stock = pick();
  if (!stock) throw Error("Opened directly through occupied stock");
  expect(stock.part).toBe("east.core");
  expect(s.impact(stock, 0.18).removed).toBeGreaterThan(0);
  expect(pick()?.part).toBe("east.core");
}, 20000);
it("composes paired crests, steps, weather and broken windows outside the presets", () => {
  const params = decode({
    axes: 5,
    pair: 2,
    crowns: 0.5,
    shape: "square",
    barrel: 0.31,
    pediment: 0,
    upperRise: 0,
    stairSpan: 0.55,
    wing: 0,
    finish: "brick",
    broken: 0,
    cracks: 1,
    abandonment: 0,
  });
  const inspect = (edits: Partial<typeof params>) =>
    survey(decode({ ...params, ...edits }), 801, 0);
  const { d, bearings } = inspect({});
  const kinds = new Set(d.shapes.map((s) => s.type));
  expect(kinds.has("Fissure")).toBe(true);
  expect(kinds.has("StarRelief")).toBe(true);
  expect(kinds.has("GableWall")).toBe(false);
  expect(kinds.has("MedallionRay")).toBe(true);
  expect(kinds.has("GlassShard")).toBe(false);
  expect(kinds.has("ShutterBoard")).toBe(false);
  expect(d.shapes.filter((s) => s.type === "Column")).toHaveLength(10);
  expect(palette(params).wall.stock).toBe("brick");
  const damaged = inspect({ broken: 1, abandonment: 1, cracks: 0 });
  expect(damaged.bearings).toEqual(bearings);
  const kinds2 = new Set(damaged.d.shapes.map((s) => s.type));
  expect(kinds2.has("Fissure")).toBe(false);
  expect(kinds2.has("WindowPane")).toBe(false);
  expect(kinds2.has("ShutterBoard")).toBe(true);
  expect(kinds2.has("GlassShard")).toBe(true);
  const off = inspect({ crowns: 0, stairSpan: 1 }).d.shapes;
  expect(off.some((s) => s.type === "StarRelief")).toBe(false);
  expect(off.find((s) => s.id === "tread0")?.size[0]).toBeGreaterThan(
    d.shapes.find((s) => s.id === "tread0")?.size[0] ?? 0,
  );
});

it("binds the storm doors to real SDK thresholds while keeping the roof towers sealed", async () => {
  const p = decode({
    interior: true,
    wing: 0,
    width: 23,
    height: 10,
    depth: 15,
    axes: 4,
    doors: 9,
    storeys: 4,
    baseHeight: 6.3,
  });
  const swatches = Object.fromEntries(
    Object.entries(palette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  const { d, bearings, entries } = survey(p, 527, 2);
  expect(entries).toHaveLength(3);
  expect(bearings.map((b) => b.id)).toEqual(["attic.core", "fly.core"]);
  expect(d.shapes.some((s) => s.id === "hall.core")).toBe(false);
  expect(d.shapes.filter((s) => s.type === "WindowPane").every((s) => s.size[2] > 0)).toBe(true);
  await buildGalleryProvider(
    russiaManifest,
    linkTheatre,
    p,
    1,
    527,
    swatches,
    { min: [-70, 0, -80], max: [70, 80, 40] },
    "assembly",
    (c) => {
      expect(c.attachments).toHaveLength(3);
      expect(c.parts.every((part) => known.has(part.type))).toBe(true);
    },
  );
  expect(() => decode({ interior: 1 })).toThrow();
}, 20000);
