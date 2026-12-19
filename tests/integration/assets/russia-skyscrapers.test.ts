import { it, expect } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  skyscrapersPalette,
  decodeSkyscrapers,
  linkSkyscrapers,
  russiaManifest,
  surveySkyscrapers,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { showsWindows } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "skyscrapers");
if (!card) throw Error("Missing skyscrapers builder");
const known = new Set(russiaManifest.symbols.map((s) => s.id));
const defaults = checkedGalleryValues(card, card.presets[0]?.values);

it("discovers one skyscrapers with editable controls and rejects inaccurate assignments", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.filter((c) => c.key === "russia/skyscrapers")).toHaveLength(1);
  expect(card.presets.length).toBeGreaterThanOrEqual(7);
  expect(card.geometryQuality).toBe(true);
  for (const pins of [
    { preset: 1 },
    { style: "Baroque" },
    { tiers: 2.5 },
    { missingControl: "north" },
    { height: 0 },
    { oval: -0.1 },
    { gloss: NaN },
  ]) {
    expect(() => decodeSkyscrapers(pins)).toThrow();
  }
  expect(() =>
    surveySkyscrapers(decodeSkyscrapers({}), 124, 0, false, AbortSignal.abort()),
  ).toThrow();
});

/** Check a complete measured production surface partition, not just the
 * submitted field count. A surviving slot may not acquire another owner. */
function partition(model: GalleryModel, reference?: Map<string, string>) {
  const parts = new Map<string, string>();
  for (const mesh of model.meshes) {
    if (
      !mesh.stock ||
      !mesh.normals?.every(Number.isFinite) ||
      !mesh.positions.every(Number.isFinite)
    )
      throw Error("Invalid stock " + mesh.material);
    let first = 0;
    for (const s of mesh.surfaces ?? []) {
      if (
        s.firstIndex !== first ||
        s.indexCount <= 0 ||
        !s.partType ||
        !known.has(s.partType) ||
        !s.substance ||
        !known.has(s.substance)
      )
        throw Error("Invalid surface " + s.slot);
      if (reference && reference.get(s.slot) !== s.part) throw Error("Changed pick " + s.slot);
      parts.set(s.slot, s.part);
      first += s.indexCount;
    }
    expect(first).toBe(mesh.indices.length);
  }
  return parts;
}

it.each(card.presets)(
  "retains the structure, contacts and real picks of $name",
  async ({ values }) => {
    let previous = Infinity,
      slots: Map<string, string> | undefined;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod })),
        cost = measure(model);
      expect(cost.triangles).toBeLessThan(previous);
      previous = cost.triangles;
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
      expect(model.fracture).toBeUndefined();
      const active = partition(model, slots);
      if (!slots) slots = active;
      expect(model.meshes.some(showsWindows)).toBe(true);
    }
  },
  15000,
);

it("uses a single light-to-closeup sequence and never spends the Ultra budget at distance", async () => {
  if (!card.buildGeometry) throw Error("Missing Geometry control");
  const sizes: number[] = [];
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const m = await card.buildGeometry(defaults, { geometryQuality });
    const n = measure(m).triangles;
    expect(n).toBeGreaterThan(sizes.at(-1) ?? 0);
    sizes.push(n);
  }
  const far = { ...defaults, lod: "far" };
  expect(measure(await card.buildGeometry(far, { geometryQuality: "ultra" }))).toEqual(
    measure(await card.build(far)),
  );
});
it("prepares all three production drawings with sealed contacts and no false access port", async () => {
  const p = decodeSkyscrapers({});
  const stock = Object.fromEntries(
    Object.entries(skyscrapersPalette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkSkyscrapers,
      p,
      level,
      224,
      stock,
      { min: [-100, 0, -100], max: [100, 350, 100] },
      "assembly",
      (construction) => {
        expect(construction.parts.every((c) => known.has(c.type))).toBe(true);
        expect(construction.supports[0]?.mode).toBe("requiresSupport");
        expect(construction.attachments).toHaveLength(0);
        expect(construction.colliders.some((c) => c.part === "shaft0.stage0.core")).toBe(true);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(500);
  }
}, 25000);
it("combines transfer decks, continuous twist, an ellipse, split towers and broken-out roofs", () => {
  const p = decodeSkyscrapers({
    towers: 3,
    tiers: 4,
    twist: 103,
    rock: 9,
    setback: 0.25,
    oval: 0.8,
    mirror: 1,
    stagger: 28,
    secondary: 0.81,
    tertiary: 0.51,
  });
  const survey = surveySkyscrapers(p, 123, 0);
  expect(survey.bearings).toHaveLength(13);
  expect(survey.bearings).toEqual(surveySkyscrapers(p, 123, 2).bearings);
  const ids = new Set(survey.d.shapes.map((shape) => shape.type));
  for (const name of [
    "Crown",
    "Atrium",
    "Catwalk",
    "WindowPane",
    "CornerBand",
    "RoofDeck",
    "Spandrel",
  ])
    expect(ids.has(name)).toBe(true);
  const stages = survey.bearings.filter((k) => k.id.startsWith("shaft0"));
  expect(stages[0]?.size[0]).toBeGreaterThan(stages.at(-1)?.size[0] ?? 0);
  expect(stages[0]?.center[0]).not.toEqual(survey.bearings.at(-1)?.center[0]);
});
it("honours both endpoints and keeps material edits independent of the surveyed mass", async () => {
  for (const end of ["min", "max"] as const) {
    const spans = Object.fromEntries(
      card.fields.filter((f) => f.kind === "range").map((f) => [f.key, f[end]]),
    );
    const model = await card.build(checkedGalleryValues(card, { ...defaults, ...spans }));
    partition(model);
    expect(measure(model).triangles).toBeLessThan(250000);
  }
  const p = decodeSkyscrapers({ glassHaze: 1, grime: 0.91, glassColour: 0x949aa3 });
  expect(skyscrapersPalette(p).glass).not.toEqual(skyscrapersPalette(decodeSkyscrapers({})).glass);
  expect(surveySkyscrapers(p, 408, 0).bearings).toEqual(
    surveySkyscrapers(decodeSkyscrapers({}), 408, 0).bearings,
  );
});
it("holds foundation on grade, separates glass from occupied cores and leaves the roof crown open", async () => {
  const model = await card.build({ ...defaults, destructible: true, tiers: 3 });
  const profiles = model.fracture?.components ?? [];
  expect(
    profiles
      .filter((c) => c.solid)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["podium.core", "shaft0.stage0.core", "shaft0.stage1.core", "shaft0.stage2.core"]);
  expect(profiles.filter((c) => c.fixed).map((c) => c.part)).toEqual(["podium.base"]);
  expect(profiles.some((c) => c.breakaway && c.coreKind === "glass")).toBe(true);
  expect(profiles.some((c) => c.coreKind === "metal" && !c.solid)).toBe(true);
  expect(model.meshes.some(showsWindows)).toBe(false);
  const sandbox = createGalleryDamageSession(model);
  expect(sandbox.pick([0, 1.73, 235], [0, 0, -1])?.part).toContain("podium.");
}, 20000);

// For every edge of the occupied shell, there must be a second polygon
// using that physical edge. Check the diagonally cut and twisted versions
// independently: the outer curtain is deliberately a separate, thin skin.
it.each([0, 1])(
  "closes the occupied loft and seats upper blocks on raked roofs: preset %i",
  (preset) => {
    const values = card.presets[preset]?.values ?? {};
    const seed = values.seed;
    const pins = Object.fromEntries(
      Object.entries(values).filter(([key]) => !["seed", "lod", "destructible"].includes(key)),
    );
    const p = decodeSkyscrapers(pins);
    const { d } = surveySkyscrapers(p, Number(seed), 0);
    const edges = new Map<string, number>();
    const extents = new Map<string, { low: number; high: number }>();
    for (const s of d.shapes) {
      if (s.type !== "ExteriorWall" || !s.points) continue;
      const vertical = extents.get(s.id) ?? { low: Infinity, high: -Infinity };
      const ids = s.points.map((v) => v.map((c) => Math.round(c * 1e5)).join(","));
      for (const [i, point] of s.points.entries()) {
        const edge = s.id + ":" + [ids[i], ids[(i + 1) % ids.length]].sort().join(":");
        edges.set(edge, (edges.get(edge) ?? 0) + 1);
        vertical.low = Math.min(vertical.low, point[1]);
        vertical.high = Math.max(vertical.high, point[1]);
      }
      extents.set(s.id, vertical);
    }
    expect(edges.size).toBeGreaterThan(500);
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
    const stages = [...extents.values()];
    for (let i = 1; i < stages.length; i++) {
      const previous = stages[i - 1],
        next = stages[i];
      if (previous && next) expect(next.low).toBeLessThan(previous.high);
    }
  },
);

it("keeps the clear podium below a fully coated twist and changes tower optics without moving it", async () => {
  const coated = await card.build(defaults);
  const clear = await card.build({ ...defaults, clearShare: 1 });
  const projected = (model: GalleryModel) =>
    model.meshes.flatMap((m) => m.surfaces ?? []).filter((s) => s.windowRoom);
  const podium = projected(coated);
  expect(podium.length).toBeGreaterThan(10);
  expect(podium.every((s) => s.part.startsWith("podium."))).toBe(true);
  expect(projected(clear).some((s) => s.part.startsWith("shaft0.") && s.windowRoom === 2)).toBe(
    true,
  );
  expect(measure(clear).triangles).toEqual(measure(coated).triangles);
});

it("opens a shared podium, two independent stairs and paired residential rooms", async () => {
  const p = decodeSkyscrapers({
    interior: true,
    towers: 2,
    height: 56,
    width: 23,
    depth: 24,
    floors: 10,
    twist: 0,
    podium: 8,
    crown: 2,
    lobby: 2,
    stagger: 6,
    use: "residential",
  });
  const { d, entries, bearings } = surveySkyscrapers(p, 32, 1);
  expect(entries).toHaveLength(1);
  expect(bearings).toEqual([]);
  expect(d.shapes.some((s) => s.id.endsWith(".core"))).toBe(false);
  for (const id of [
    "podium.f0.s0",
    "podium.f0.s1",
    "shaft0.stage0.level0",
    "shaft1.stage0.level0",
  ]) {
    expect(d.shapes.some((s) => s.options.parent === id && s.type === "StairTread")).toBe(true);
  }
  const room = "shaft0.stage0.level0.left0";
  expect(d.groups.get(room)?.type).toBe("Apartment");
  expect(d.shapes.filter((s) => s.options.parent === room && s.type === "DoorLintel")).toHaveLength(
    2,
  );
  const model = await card.build({ ...defaults, ...p, destructible: true, lod: "mid" });
  partition(model);
  expect(model.meshes.some(showsWindows)).toBe(false);
  expect(model.cameraLocations?.length).toBeGreaterThan(1);
  expect(model.fracture?.components.some((c) => c.part.endsWith(".core"))).toBe(false);
  expect(model.fracture?.components.some((c) => c.part === room + ".wall")).toBe(true);
  expect(decodeSkyscrapers({ interior: false })).toEqual(decodeSkyscrapers({}));
  expect(() => decodeSkyscrapers({ interior: 1 })).toThrow();
}, 20000);

it("seals a compact inhabited tower with one clear port and physical floor stock", async () => {
  const p = decodeSkyscrapers({
    interior: true,
    use: "retail",
    height: 45,
    width: 18,
    depth: 18,
    twist: 0,
    podium: 5,
    projection: 2,
    lobby: 1,
    crown: 4,
    slope: 0,
    floors: 8,
    bay: 8,
  });
  const stock = Object.fromEntries(
    Object.entries(skyscrapersPalette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  const model = await buildGalleryProvider(
    russiaManifest,
    linkSkyscrapers,
    p,
    2,
    127,
    stock,
    { min: [-30, 0, -30], max: [30, 60, 30] },
    "assembly",
    (construction) => {
      expect(construction.attachments).toHaveLength(1);
      expect(construction.parts.every((a) => known.has(a.type))).toBe(true);
      expect(construction.colliders.some((a) => a.part === "shaft0.stage0.level7.deck")).toBe(true);
      expect(construction.colliders.some((a) => a.part.endsWith(".core"))).toBe(false);
    },
  );
  expect(measure(model).triangles).toBeGreaterThan(1000);
}, 20000);
