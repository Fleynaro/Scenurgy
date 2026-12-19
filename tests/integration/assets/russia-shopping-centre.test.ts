import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeShoppingCentre as decode,
  surveyShoppingCentre as survey,
  linkShoppingCentre,
  russiaManifest,
  shoppingCentrePalette as palette,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { showsWindows } from "../../../apps/client/gallery/rendering/window-chart";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const card = gallery.find((c) => c.id === "shopping-centre");
if (!card) throw Error("Missing shopping centre");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const registered = new Set(russiaManifest.symbols.map((s) => s.id));

it("discovers the commercial family and rejects invalid assignments before construction", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.some((c) => c.key === "russia/shopping-centre")).toBe(true);
  expect(card.fields.length).toBeGreaterThan(80);
  expect(card.presets).toHaveLength(8);
  for (const bad of [
    { style: "mall" },
    { levels: 1.5 },
    { bow: 21 },
    { glassTint: 0x1000000 },
    { cracks: -1 },
    { age: NaN },
    { title: "unknown" },
  ])
    expect(() => decode(bad)).toThrow();
  expect(() => survey(decode({}), 322, 0, false, AbortSignal.abort())).toThrow();
});
it.each(card.presets)(
  "keeps glazing, illuminants, coverage and child controls attached in $name",
  async ({ values }) => {
    let previous = Infinity;
    const near = new Set<string>();
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const cost = measure(model);
      expect(cost.triangles).toBeLessThan(previous);
      expect(cost.bytes).toBeLessThan(4 * 1024 * 1024);
      previous = cost.triangles;
      expect(model.fracture).toBeUndefined();
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(model.mechanisms?.controls.length).toBeGreaterThan(0);
      const surfaces = new Set<string>();
      for (const mesh of model.meshes) {
        if (
          !mesh.positions.every(Number.isFinite) ||
          !mesh.normals?.every(Number.isFinite) ||
          !mesh.stock
        )
          throw Error("Unfinished mesh");
        let count = 0;
        for (const s of mesh.surfaces ?? []) {
          if (
            s.firstIndex !== count ||
            !s.partType ||
            !registered.has(s.partType) ||
            !s.substance ||
            !registered.has(s.substance)
          )
            throw Error("Invalid surface: " + s.slot);
          if (s.windowOpening && s.partType !== "russia:WindowPane")
            throw Error("False optical room: " + s.part);
          if (lod === "near") near.add(s.slot);
          else if (!near.has(s.slot)) throw Error("LOD invented slot: " + s.slot);
          count += s.indexCount;
          surfaces.add(s.part);
        }
        expect(count).toBe(mesh.indices.length);
      }
      for (const c of model.emissionControls ?? [])
        expect(c.parts.every((part) => surfaces.has(part))).toBe(true);
      for (const c of model.mechanisms?.controls ?? [])
        expect(c.outputs.every((part) => surfaces.has(part.part))).toBe(true);
    }
  },
  20000,
);

it("admits both a one-storey pavilion and an asymmetric raked hall; the arc remains bounded", () => {
  for (const edit of [
    {
      leftBays: 0,
      rightBays: 0,
      levels: 1,
      depth: 10,
      span: 6,
      bow: 20,
      neck: 0.1,
      facets: 12,
      entrances: 6,
      base: 3.8,
      docks: 6,
      drumGlass: 0,
      breakage: 1,
      cracks: 1,
      neglect: 1,
      podium: 0,
    },
    {
      leftBays: 3,
      rightBays: 2,
      leftStep: -3,
      rightStep: 2,
      westRecess: 12,
      eastRecess: 3,
      levels: 3,
      depth: 12,
      span: 18,
      gable: 1.4,
      towerRise: 5,
      docks: 3,
      doorHeight: 3.1,
      drumGlass: 0.32,
    },
    {
      leftBays: 1,
      rightBays: 0,
      towerEnd: "west",
      towerRise: 2.6,
      levels: 2,
      plinth: 0.55,
      projection: 3.2,
      span: 25,
      breakage: 0.44,
      cracks: 1,
      boards: 0.5,
      pier: 2.1,
      bladeInterval: 0,
    },
  ]) {
    const p = decode(edit);
    const first = survey(p, 4567, 0);
    expect(first.d.shapes).toEqual(survey(p, 4567, 0, true).d.shapes);
    expect(first.bearings).toEqual(survey(p, 4567, 2).bearings);
    expect(first.bearings.every((b) => b.size.every((n) => n > 0))).toBe(true);
    expect(first.entries).toHaveLength(0);
    expect(
      first.d.shapes.every((s) => (s.points ? s.points.length >= 3 : s.size.every((n) => n > 0))),
    ).toBe(true);
  }
});
it("uses four independent geometry tiers without mutating the contacts or pane identity", async () => {
  if (!card.buildGeometry) throw Error("No device tiers");
  let previous = 0;
  const contact = survey(decode({}), 3211, 0).bearings;
  for (const geometryQuality of ["eco", "standard", "high", "ultra"] as const) {
    const model = await card.buildGeometry(defaults, { geometryQuality });
    expect(measure(model).triangles).toBeGreaterThan(previous);
    previous = measure(model).triangles;
    expect(model.meshes.some(showsWindows)).toBe(true);
    expect(model.emissionControls?.length).toBe(2);
    expect(survey(decode({}), 3211, 0, true, undefined, geometryQuality).bearings).toEqual(contact);
  }
  const m = await card.buildGeometry(
    { ...defaults, destructible: true },
    { geometryQuality: "ultra" },
  );
  expect(m.fracture).toBeDefined();
  expect(measure(m).triangles).toBe(previous);
  expect(m.meshes.some(showsWindows)).toBe(false);
  expect(palette(decode({ age: 1 })).panel).not.toEqual(palette(decode({ age: 0 })).panel);
});
it("drives installed paired doors and loading shutters separately; fixes only site contacts", async () => {
  const model = await card.build({ ...defaults, destructible: true });
  const controls = bindMechanisms(model).mechanisms?.controls ?? [];
  expect(controls).toHaveLength(3);
  const pair = controls.find((c) => c.outputs.some((o) => o.kind === "translate"));
  expect(pair?.outputs.some((o) => o.kind === "translate" && o.delta[0] < 0)).toBe(true);
  expect(pair?.outputs.some((o) => o.kind === "translate" && o.delta[0] > 0)).toBe(true);
  expect(controls.filter((c) => c.outputs.some((o) => o.kind === "axialScale"))).toHaveLength(2);
  const stock = model.fracture?.components ?? [];
  expect(stock.filter((c) => c.solid).map((c) => c.part)).toEqual(
    expect.arrayContaining(["west.core", "hall.core", "east.core"]),
  );
  expect(stock.filter((c) => c.solid).every((c) => c.coreKind === "masonry")).toBe(true);
  expect(stock.filter((c) => c.fixed).map((c) => c.part)).toEqual(
    expect.arrayContaining(["west.base", "hall.base", "east.base"]),
  );
  expect(
    stock.filter((c) => c.fixed).every((c) => c.part.endsWith(".base") || c.part.endsWith(".deck")),
  ).toBe(true);
  const p = decode({});
  const paneId = "west.b1.f1.lite.pane";
  expect(stock.some((c) => c.part === paneId && c.breakaway && c.coreKind === "glass")).toBe(true);
  const s = createGalleryDamageSession(model);
  const point = [-(p.span + p.bay) / 2 + 0.68, p.plinth + 1.64, 35] as const;
  const pane = s.pick(point, [0, 0, -1]);
  if (!pane) throw Error("No reachable storefront");
  expect(pane.part).toBe(paneId);
  expect(s.impact(pane, 0.21).removed).toBeGreaterThan(0);
  // The real frame is wide enough for this ray. A lost pane must expose
  // the occupied wing, then successive hits must expose fresh stock, not
  // a view right through to the delivery yard or an unpickable hole.
  let previous = pane.point[2];
  for (let i = 0; i < 3; i++) {
    const section = s.pick(point, [0, 0, -1]);
    if (!section) throw Error("Open cavity behind lost glazing");
    expect(section.part).toBe("west.core");
    expect(section.point[2]).toBeLessThan(previous);
    expect(section.point[2]).toBeGreaterThan(p.depth / 2 - 2);
    previous = section.point[2];
    expect(s.impact(section, 0.39).removed).toBeGreaterThan(0);
  }
}, 20000);

it("publishes registered, sealed SDK stock with no walkable apartment inferred from a door", async () => {
  const { namespace, version } = russiaManifest;
  const pin = { namespace, version, digest: await canonicalHash(russiaManifest) };
  await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(russiaManifest))),
  });
  const p = decode({});
  const swatches = Object.fromEntries(
    Object.entries(palette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  for (const lod of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkShoppingCentre,
      p,
      lod,
      8723,
      swatches,
      { min: [-80, 0, -50], max: [80, 65, 50] },
      "assembly",
      (c) => {
        expect(c.parts.every((part) => registered.has(part.type))).toBe(true);
        expect(
          c.slots.every((s) => registered.has(s.appearance) && registered.has(s.substance)),
        ).toBe(true);
        expect(c.supports[0]?.mode).toBe("requiresSupport");
        expect(c.attachments).toHaveLength(0);
        expect(c.lods.length).toBe(3);
        expect(c.colliders.length).toBeGreaterThan(8);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(400);
  }
}, 20000);

it("opens the public pair and omits the filled mall even on a short stepped lot", async () => {
  const p = decode({
    interior: true,
    leftBays: 0,
    rightBays: 1,
    bay: 4,
    depth: 10,
    levels: 1,
    rightStep: 1,
    base: 7.2,
    eastRecess: 12,
    span: 6,
    bow: 0,
    entrances: 4,
  });
  const swatches = Object.fromEntries(
    Object.entries(palette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  for (const level of [0, 1, 2]) {
    const s = survey(p, 811, level);
    expect(s.bearings).toEqual([]);
    expect(s.entries).toHaveLength(1);
    expect(
      s.d.shapes.filter((a) => a.type === "StairTread" && a.id.includes(".stair.")).length,
    ).toBe(38);
    expect(s.d.shapes.some((a) => a.id.endsWith(".core"))).toBe(false);
    expect(
      s.d.shapes
        .filter((a) => a.type === "EntranceDoor")
        .every((a) => Math.abs(a.center[0] + 2) > a.size[0] / 2 + 0.66),
    ).toBe(true);
  }
  await buildGalleryProvider(
    russiaManifest,
    linkShoppingCentre,
    p,
    1,
    811,
    swatches,
    { min: [-80, 0, -50], max: [80, 65, 50] },
    "assembly",
    (c) => {
      expect(c.attachments).toHaveLength(1);
      expect(c.parts.every((part) => registered.has(part.type))).toBe(true);
    },
  );
  expect(() => decode({ interior: "on" })).toThrow();
}, 20000);
