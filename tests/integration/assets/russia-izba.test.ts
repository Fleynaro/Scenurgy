import { it, expect } from "vitest";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeIzba,
  surveyIzba,
  linkIzba,
  russiaManifest,
  izbaPalette,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";
import { effectiveStock } from "../../../apps/client/gallery/rendering/physical-surface";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const card = gallery.find((c) => c.id === "izba");
if (!card) throw Error("Missing timber house");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);

it("discovers one independent, editable house rather than a new city rule", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items.find((c) => c.key === "russia/izba");
  expect(item?.fields.length).toBeGreaterThan(80);
  expect(item?.presets.length).toBeGreaterThanOrEqual(8);
  for (const p of [
    { style: "old" },
    { floors: 1.5 },
    { roof: "castle" },
    { abandonment: 1.01 },
    { width: NaN },
    { pitch: 52 },
  ])
    expect(() => decodeIzba(p)).toThrow();
});

it.each(card.presets)(
  "draws $name with independent glazing and stable stock at three costs",
  async ({ values }) => {
    const slots = new Map<string, string>(),
      ids = new Set(russiaManifest.symbols.map((s) => String(s.id)));
    let triangles = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const m = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const cost = measure(m);
      expect(cost.triangles).toBeLessThan(triangles);
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
      triangles = cost.triangles;
      expect(m.fracture).toBeUndefined();
      expect(m.meshes.length).toBeLessThanOrEqual(19);
      const glass = m.meshes.find(showsWindows);
      if (!glass) throw Error("Missing room field");
      expect(windowChart(glass)?.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
      const apertures = new Set<number>();
      for (const mesh of m.meshes) {
        expect(effectiveStock(mesh)).toBeTruthy();
        let offset = 0;
        for (const r of mesh.surfaces ?? []) {
          if (
            !ids.has(String(r.partType)) ||
            !ids.has(String(r.substance)) ||
            r.firstIndex !== offset ||
            r.indexCount <= 0
          )
            throw Error("Broken pick interval " + r.slot);
          offset += r.indexCount;
          const identity = r.part + ":" + String(r.partType);
          if (lod === "near") slots.set(r.slot, identity);
          else if (slots.get(r.slot) !== identity) throw Error("Changed coarse pick " + r.slot);
          if (r.windowOpening) apertures.add(r.windowOpening);
        }
        expect(offset).toBe(mesh.indices.length);
      }
      expect(apertures.size).toBe(m.facts?.Windows);
    }
  },
  20000,
);

it("cuts through each street course for a real opening and staggers the returns", () => {
  const p = decodeIzba({
    front: 3,
    course: 0.24,
    cut: "round",
    projection: 0.37,
    endScatter: 0,
    shutters: 0,
  });
  const { d } = surveyIzba(p, 847, 0);
  const pane = d.shapes.find((s) => s.id === "front.f1.w1.pane");
  if (!pane) throw Error("Missing opening");
  const ends = d.shapes.filter((s) => s.type === "EndGrain" && s.finish === "beam");
  const end = ends.find((s) => s.id === "front.f1.c0.0.head"),
    side = ends.find((s) => s.id === "west.f1.c0.0.head");
  if (!end || !side) throw Error("Missing scribed joint");
  expect(end.center[0]).toBeCloseTo(p.width / 2 + p.projection);
  expect(side.center[2]).toBeCloseTo(p.depth / 2 + p.projection);
  expect(end.center[1] - p.plinth).toBeCloseTo(2 * (side.center[1] - p.plinth));
  for (const s of d.shapes) {
    if (s.type !== "LogCourse" || s.options.parent !== "front.f1" || !s.points) continue;
    const ys = s.points.map((v) => v[1]),
      xs = s.points.map((v) => v[0]);
    if (
      Math.min(...ys) < pane.center[1] + pane.size[1] / 2 &&
      Math.max(...ys) > pane.center[1] - pane.size[1] / 2 &&
      Math.min(...xs) < pane.size[0] / 2 - 0.001 &&
      Math.max(...xs) > -pane.size[0] / 2 + 0.001
    )
      throw Error("Uncut window " + s.id);
  }
});

it("owns moving shutters and entrance stock at the opening and suppresses blocked controls", async () => {
  const p = { ...defaults, front: 2, shutters: 1, boarding: 0, repairs: 0, shutterOpen: 0.63 };
  const model = await card.build(p),
    m = bindMechanisms(model);
  const controls = m.mechanisms?.controls ?? [];
  const pair = controls.find((c) => c.path?.[0] === "front.f1.w0");
  expect(pair?.initial).toBe(0.63);
  expect(pair?.outputs.every((o) => o.part.startsWith("front.f1.w0."))).toBe(true);
  expect(controls.some((c) => c.outputs.some((o) => o.part.endsWith(".pull")))).toBe(true);
  const closed = await card.build({ ...p, boarding: 1 });
  expect(closed.mechanisms?.controls.length).toBe(1);
  expect(
    closed.meshes.flatMap((b) => b.surfaces ?? []).some((s) => s.partType === "russia:WindowBoard"),
  ).toBe(true);
});

it("keeps exposure independent from neglect and reproduces the same glazing and cladding", () => {
  const p = decodeIzba({
    abandonment: 0,
    age: 1,
    boarding: 0,
    cut: "upright",
    shutters: 1,
    front: 2,
    repairs: 0,
  });
  const derelict = decodeIzba({ ...p, age: 0, abandonment: 1, boarding: 1 });
  expect(izbaPalette(derelict).wall).not.toEqual(izbaPalette(p).wall);
  expect(izbaPalette(p).panel.stock).toBe("upright");
  const survey = surveyIzba(p, 90, 1).d;
  expect(survey.shapes.some((s) => s.type === "WindowBoard")).toBe(false);
  expect(surveyIzba(derelict, 90, 1).d.shapes.some((s) => s.type === "WindowBoard")).toBe(true);
  expect(survey.shapes).toEqual(surveyIzba(p, 90, 1, true).d.shapes);
  expect(() => surveyIzba(p, 90, 1, false, AbortSignal.abort())).toThrow();
});

it("keeps independent solid timber and brick cores with separate breakable glass", async () => {
  const m = await card.build({ ...defaults, lower: "brick", floors: 2, destructible: true });
  expect(m.fracture?.components.filter((c) => c.fixed).map((c) => c.part)).toEqual(["base"]);
  expect(m.fracture?.components.filter((c) => c.solid).map((c) => c.coreKind)).toEqual([
    "masonry",
    "wood",
  ]);
  expect(m.fracture?.components.some((c) => c.breakaway && c.coreKind === "glass")).toBe(true);
  expect(m.meshes.some(showsWindows)).toBe(false);
  const session = createGalleryDamageSession(m);
  const pane = session.pick([0.17, 1.76, 9], [0, 0, -1]);
  if (!pane) throw Error("Missing glazing");
  expect(pane.part).toBe("front.f1.w1.pane");
  expect(session.impact(pane, 0.18).removed).toBeGreaterThan(0);
  expect(session.pick([0.17, 1.76, 9], [0, 0, -1])?.part).not.toBe(pane.part);
}, 20000);
it("seals the SDK envelope, stock and contact inventory without a fake passage", async () => {
  const { namespace, version } = russiaManifest;
  const pin = { namespace, version, digest: await canonicalHash(russiaManifest) };
  await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(russiaManifest))),
  });
  const p = decodeIzba({ wing: 1.8, dormer: 1, shutters: 1, front: 2, cut: "hewn", hip: 0.38 });
  const finishes = Object.fromEntries(
    Object.entries(izbaPalette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  const ids = new Set(russiaManifest.symbols.map((s) => s.id));
  for (const level of [0, 1, 2]) {
    const m = await buildGalleryProvider(
      russiaManifest,
      linkIzba,
      p,
      level,
      312,
      finishes,
      { min: [-25, 0, -25], max: [25, 25, 25] },
      "assembly",
      (c) => {
        expect(c.lods.length).toBe(3);
        expect(c.parts.every((part) => ids.has(part.type))).toBe(true);
        expect(c.slots.every((s) => ids.has(s.appearance) && ids.has(s.substance))).toBe(true);
        expect(c.supports[0]?.mode).toBe("requiresSupport");
        expect(c.attachments).toHaveLength(0);
      },
    );
    expect(measure(m).triangles).toBeGreaterThan(100);
  }
}, 20000);

it("keeps a clear SDK porch and real inter-storey stair even on a short return", async () => {
  const p = decodeIzba({
    interior: true,
    width: 4.8,
    depth: 5,
    storeyHeight: 3.8,
    floors: 2,
    wing: 1,
    doorWidth: 0.76,
    entrance: "yard",
    rear: 0,
    balcony: 0.8,
  });
  const finishes = Object.fromEntries(
    Object.entries(izbaPalette(p)).map(([r, v]) => ["russia:finish." + r, v]),
  );
  const ids = new Set(russiaManifest.symbols.map((s) => s.id));
  await buildGalleryProvider(
    russiaManifest,
    linkIzba,
    p,
    2,
    312,
    finishes,
    { min: [-25, 0, -25], max: [25, 25, 25] },
    "assembly",
    (c) => {
      expect(c.attachments).toHaveLength(1);
      expect(c.parts.every((part) => ids.has(part.type))).toBe(true);
      expect(c.parts.some((part) => part.type === "russia:Partition")).toBe(true);
    },
  );
  expect(surveyIzba(p, 312, 2).bearings).toHaveLength(0);
  expect(() => decodeIzba({ interior: 1 })).toThrow();
});
