import { it, expect } from "vitest";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  saintBasilPalette,
  decodeSaintBasil,
  linkSaintBasil,
  russiaManifest,
  surveySaintBasil,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { showsWindows } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "saint-basil");
if (!card) throw Error("Missing church builder");
const known = new Set(russiaManifest.symbols.map((s) => s.id));
const defaults = checkedGalleryValues(card, card.presets[0]?.values);

it("prepares all three production drawings with sealed contacts and no false access port", async () => {
  const p = decodeSaintBasil({});
  const stock = Object.fromEntries(
    Object.entries(saintBasilPalette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkSaintBasil,
      p,
      level,
      224,
      stock,
      { min: [-100, 0, -100], max: [100, 130, 100] },
      "assembly",
      (construction) => {
        expect(construction.parts.every((c) => known.has(c.type))).toBe(true);
        expect(construction.supports[0]?.mode).toBe("requiresSupport");
        expect(construction.attachments).toHaveLength(0);
        expect(construction.colliders.some((c) => c.part === "podium.core")).toBe(true);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(500);
  }
}, 25000);

it("discovers a separate provider; unrecognised plan names, fractional counts and cancelled surveys fail", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.filter((x) => x.key === "russia/saint-basil")).toHaveLength(1);
  expect(catalog.items.filter((x) => x.key === "russia/church")).toHaveLength(1);
  for (const bad of [
    { church: 1 },
    { preset: 1 },
    { lobes: 5.5 },
    { arches: 1 },
    { green: -1 },
    { central: 0 },
    { haze: NaN },
  ]) {
    expect(() => decodeSaintBasil(bad)).toThrow();
  }
  expect(() =>
    surveySaintBasil(decodeSaintBasil({}), 1561, 0, false, AbortSignal.abort()),
  ).toThrow();
  expect(() => surveySaintBasil(decodeSaintBasil({}), 1561, 3)).toThrow();
});

it("keeps alternating large and small churches, a lower addition and separate bell frame", () => {
  const p = decodeSaintBasil({});
  const { d, bearings } = surveySaintBasil(p, 1561, 0);
  expect([...d.groups.values()].filter((x) => x.type === "SideChapel")).toHaveLength(9);
  const center = (k: string) => d.groups.get(k)?.position ?? [0, 0, 0];
  expect(center("intercession")).toEqual([0, p.plinth + p.arcade, 0]);
  expect(center("north")[2]).toBeCloseTo(15);
  expect(center("west")[0]).toBeCloseTo(15);
  expect(center("northeast")[0]).toBeLessThan(0);
  expect(center("basil")[1]).toBeLessThan(center("north.drum")[1]);
  expect(center("basil.drum")[1]).toBeLessThan(center("northeast.drum")[1]);
  expect(center("northeast.drum")[1]).toBeLessThan(center("east.drum")[1]);
  expect(center("east.drum")[1]).toBeLessThan(center("west.drum")[1]);
  expect(center("belfry")[0]).toBeLessThan(-p.spacing - 9);
  expect(bearings.filter((x) => x.id === "belfry.shaft")).toHaveLength(4);
  expect(bearings.some((x) => x.id.includes("loft"))).toBe(false);
  const later = surveySaintBasil(decodeSaintBasil({ belfry: 0, chapel: 0 }), 1561, 0);
  expect(later.d.groups.has("belfry")).toBe(false);
  expect(later.d.groups.has("basil")).toBe(false);
  for (const arm of ["east", "south", "west", "north"])
    expect(later.d.groups.get(arm)?.position).toEqual(center(arm));
});

/** Every triangle belongs to a real registered surface. Do not infer an
 * opening from its pigment: a broken pane has a distinct reveal owner. */
function check(model: GalleryModel, near?: Map<string, string>) {
  const keys = new Map<string, string>();
  for (const m of model.meshes) {
    if (!m.normals?.every(Number.isFinite) || !m.positions.every(Number.isFinite) || !m.stock)
      throw Error("Invalid stock " + m.part);
    let cursor = 0;
    for (const s of m.surfaces ?? []) {
      if (
        !s.partType ||
        !known.has(s.partType) ||
        !s.substance ||
        !known.has(s.substance) ||
        s.firstIndex !== cursor ||
        s.indexCount <= 0
      )
        throw Error("Invalid span " + s.slot);
      if (near && near.get(s.slot) !== s.part) throw Error("Changed owner " + s.slot);
      cursor += s.indexCount;
      keys.set(s.slot, s.part);
    }
    expect(cursor).toBe(m.indices.length);
  }
  return keys;
}

it.each(card.presets)(
  "keeps picks and real movable parts across all distances: $name",
  async ({ values }) => {
    let high: Map<string, string> | undefined,
      previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const m = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const stats = measure(m);
      expect(stats.triangles).toBeLessThan(previous);
      previous = stats.triangles;
      expect(stats.bytes).toBeLessThan(9 * 1024 * 1024);
      expect(m.meshes.length).toBeLessThanOrEqual(19);
      expect(m.meshes.some(showsWindows)).toBe(true);
      expect(m.fracture).toBeUndefined();
      const current = check(m, high);
      high ??= current;
      const controls = bindMechanisms(m).mechanisms?.controls ?? [];
      expect(controls.filter((x) => x.id === "open")).toHaveLength(2);
      expect(controls.filter((x) => x.id === "swing")).toHaveLength(values.belfry === 1 ? 4 : 0);
      expect(m.facts?.Crosses).toBe(values.belfry === 1 ? 13 : 11);
    }
  },
  20000,
);

it("scales real relief for inspection and reserves the low-cost drawings at distance", async () => {
  if (!card.buildGeometry) throw Error("Missing geometry tiers");
  let previous = 0;
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const m = await card.buildGeometry(defaults, { geometryQuality });
    const cost = measure(m);
    expect(cost.triangles).toBeGreaterThan(previous);
    previous = cost.triangles;
    expect(cost.triangles).toBeLessThan(180000);
    expect(cost.size[1]).toBeGreaterThan(63);
    expect(cost.size[1]).toBeLessThan(66);
    expect(m.facts?.Crosses).toBe(13);
  }
  const far = { ...defaults, lod: "far" };
  expect(measure(await card.buildGeometry(far, { geometryQuality: "ultra" }))).toEqual(
    measure(await card.build(far)),
  );
}, 15000);

it("honours extreme and mixed non-preset dimensions, enamel colours and glass loss", async () => {
  for (const end of ["min", "max"] as const) {
    const spans = Object.fromEntries(
      card.fields.filter((f) => f.kind === "range").map((f) => [f.key, f[end]]),
    );
    const model = await card.build(checkedGalleryValues(card, { ...defaults, ...spans }));
    check(model);
    expect(model.facts?.Windows === 0).toBe(end === "max");
  }
  const p = decodeSaintBasil({
    breadth: 1.08,
    spacing: 14.5,
    grime: 0.8,
    broken: 0.65,
    lobes: 7,
    red: 0xfafa88,
    leaf: 0xf4d304,
  });
  const glass = (salt: number) =>
    surveySaintBasil(p, salt, 0)
      .d.shapes.filter((s) => s.type === "WindowPane")
      .map((s) => s.id);
  const windows = glass(813);
  expect(windows.length).toBeGreaterThan(0);
  expect(windows).toEqual(glass(813));
  expect(windows).not.toEqual(glass(814));
  expect(saintBasilPalette(p).metal.rgb).not.toEqual(
    saintBasilPalette(decodeSaintBasil({})).metal.rgb,
  );
}, 15000);

it("keeps the bell loft open but seals the occupied octagons; repeated local cuts open the actual masonry", async () => {
  const m = await card.build({ ...defaults, destructible: true });
  const stock = m.fracture?.components ?? [],
    solid = stock.filter((c) => c.solid).map((c) => c.part);
  expect(solid).toEqual(
    expect.arrayContaining([
      "podium.core",
      "north.shaft",
      "intercession.shaft",
      "belfry.shaft",
      "east.drum.shaft",
    ]),
  );
  expect(solid.some((id) => id.includes("loft") || id.includes("porch"))).toBe(false);
  expect(
    stock
      .filter((c) => c.fixed)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["belfry.base", "podium.base"]);
  expect(stock.some((c) => c.breakaway && c.coreKind === "glass")).toBe(true);
  expect(stock.some((c) => c.coreKind === "wood")).toBe(true);
  expect(m.meshes.some(showsWindows)).toBe(false);
  const test = createGalleryDamageSession(m);
  const pick = () => test.pick([0.195, 17, 26], [0, 0, -1]);
  const pane = pick();
  if (!pane) throw Error("Missing northern light");
  expect(pane.part).toBe("north.facet0.opening.pane");
  expect(test.impact(pane, 1, 0.77).removed).toBeGreaterThan(0);
  const breach = pick();
  if (!breach) throw Error("Unexpected hollow chapel");
  expect(breach.part).toBe("north.shaft");
  expect(breach.distance).toBeGreaterThan(pane.distance);
  expect(test.meshes[breach.mesh]?.material).toBe("fracture:freshSection");
  expect(test.impact(breach, 1, 0.77).removed).toBeGreaterThan(0);
  expect(pick()?.distance).toBeGreaterThan(breach.distance);
}, 30000);

it("surveys both porches, a detached vestibule and a clear undercroft at the narrow limit", async () => {
  expect(decodeSaintBasil({ interior: false })).toEqual(decodeSaintBasil({}));
  expect(() => decodeSaintBasil({ interior: 1 })).toThrow();
  const p = decodeSaintBasil({
    interior: true,
    spacing: 14,
    diagonal: 1.09,
    breadth: 0.82,
    bays: 15,
    stairs: 0.14,
    portal: 2,
    plinth: 4.8,
    arcade: 4.8,
  });
  const survey = surveySaintBasil(p, 1561, 2);
  expect(survey.entries).toHaveLength(3);
  expect(survey.d.shapes.some((s) => s.id === "podium.core")).toBe(false);
  expect(
    survey.d.shapes.filter((s) => s.id.startsWith("oratory") && s.id.endsWith(".star")),
  ).toHaveLength(128);
  const stock = Object.fromEntries(
    Object.entries(saintBasilPalette(p)).map(([k, v]) => ["russia:finish." + k, v]),
  );
  await buildGalleryProvider(
    russiaManifest,
    linkSaintBasil,
    p,
    2,
    1561,
    stock,
    { min: [-100, 0, -100], max: [100, 130, 100] },
    "assembly",
    (c) => {
      expect(c.parts.every((part) => known.has(part.type))).toBe(true);
      expect(c.attachments).toHaveLength(3);
      expect(c.colliders.some((o) => o.part === "podium.core")).toBe(false);
    },
  );
  const asset = await card.build({ ...defaults, interior: true, destructible: true, lod: "far" });
  expect(asset.fracture).toBeDefined();
}, 20000);
