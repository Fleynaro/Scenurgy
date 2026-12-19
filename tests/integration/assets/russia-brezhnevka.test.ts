import { expect, it } from "vitest";
import { applyPose, checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import {
  decodeBrezhnevka as decode,
  surveyBrezhnevka as survey,
  brezhnevkaPalette as palette,
  linkBrezhnevka,
  russiaManifest,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { windowChart, showsWindows } from "../../../apps/client/gallery/rendering/window-chart";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const card = gallery.find((c) => c.id === "brezhnevka");
if (!card) throw Error("Brezhnevka not registered");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const known = new Set(russiaManifest.symbols.map((s) => s.id));

it("registers a distinct Russia model with editable physical parameters", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.some((c) => c.key === "russia/brezhnevka")).toBe(true);
  expect(card.fields.length).toBeGreaterThan(90);
  expect(card.presets.length).toBeGreaterThanOrEqual(7);
  for (const bad of [
    { style: "Soviet" },
    { floors: 9.5 },
    { glazing: -0.1 },
    { age: Infinity },
    { opening: 0 },
    { pitch: NaN },
  ])
    expect(() => decode(bad)).toThrow();
});

it.each(card.presets)(
  "renders $name as three consistent schedules",
  async ({ values }) => {
    let triangles = Infinity;
    const owners = new Set<string>();
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const cost = measure(model);
      expect(cost.triangles).toBeLessThan(triangles);
      expect(cost.bytes).toBeLessThan(8 * 1024 * 1024);
      triangles = cost.triangles;
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(model.mechanisms?.controls.length).toBe(values.sections);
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
            throw Error("Unbound hit " + slot.slot);
          start += slot.indexCount;
          if (lod === "near") owners.add(slot.slot);
          else if (!owners.has(slot.slot)) throw Error("No Near counterpart: " + slot.slot);
          if (slot.windowOpening) {
            if (slot.partType !== "russia:WindowPane")
              throw Error("Projected room on balcony or rail");
            apertures.add(slot.windowOpening);
          }
        }
        expect(start).toBe(mesh.indices.length);
      }
      const glass = model.meshes.find(showsWindows);
      if (!glass) throw Error("Expected projectable window panes");
      expect(windowChart(glass)?.some((v, k) => k % 4 === 3 && v > 0)).toBe(true);
      expect(apertures.size).toBe(model.facts?.Windows);
    }
  },
  20000,
);

it("moves the real rear wall for an inset without repeating the same tenant screens", () => {
  const p = decode({
    sections: 1,
    phase: 0,
    stride: 1,
    shoulder: 0,
    glazing: 0.53,
    annexDepth: 2.7,
    roof: "gable",
    endLights: 2,
    finish: "brick",
    pitch: 18,
  });
  const d = survey(p, 54981, 0).d;
  const q = survey({ ...p, inset: 1 }, 54981, 0).d;
  const id = "section1.front.left1.floor2",
    pane = id + ".window.pane";
  const position = d.shapes.find((s) => s.id === pane)?.center;
  const inset = q.shapes.find((s) => s.id === pane)?.center;
  if (!position || !inset) throw Error("Missing glazed aperture");
  expect(position[2] - inset[2]).toBeCloseTo(p.balconyDepth * (1 - p.inset));
  expect(inset[2]).toBeCloseTo(p.depth / 2 - p.balconyDepth - p.reveal);
  expect([...d.groups.values()].some((g) => g.type === "ShopWindow")).toBe(true);
  const enclosed = q.shapes.filter((s) => s.id.endsWith(".screen")).map((s) => s.id);
  expect(enclosed.length).toBeGreaterThan(0);
  expect(enclosed.length).toBeLessThan(
    [...d.groups.values()].filter((g) => g.type === "Loggia").length,
  );
  expect(enclosed).toEqual(d.shapes.filter((s) => s.id.endsWith(".screen")).map((s) => s.id));
  expect(palette({ ...p, age: 1, grime: 1 }).wall).not.toEqual(palette(p).wall);
  expect(palette(p).wall.stock).toBe("brick");
  expect(q.shapes.some((s) => s.type === "RoofRidge")).toBe(true);
});

it("gives every entrance its own leaf and keeps breakable glazing separate from fixed ground", async () => {
  const model = await card.build({ ...defaults, destructible: true });
  const bound = bindMechanisms(model).mechanisms;
  expect(new Set(bound?.controls.flatMap((c) => c.outputs.map((o) => o.part))).size).toBe(
    Number(defaults.sections) * 3,
  );
  expect(model.meshes.some(showsWindows)).toBe(false);
  const components = model.fracture?.components ?? [];
  expect(components.some((c) => c.coreKind === "glass" && c.breakaway)).toBe(true);
  expect(components.some((c) => c.fixed)).toBe(true);
  expect(components.filter((c) => c.solid).length).toBe(defaults.sections);
  expect(components.every((c) => !c.solid || c.coreKind === "masonry")).toBe(true);
  expect(components.filter((c) => c.fixed).every((c) => !c.part.includes(".floor"))).toBe(true);
  expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
}, 20000);

it("prepares supported, closed SDK housing with stable identities and exact render budgets", async () => {
  const p = decode({});
  const swatches = Object.fromEntries(
    Object.entries(palette(p)).map(([role, v]) => ["russia:finish." + role, v]),
  );
  for (let lod = 0; lod < 3; lod++) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkBrezhnevka,
      p,
      lod,
      3032,
      swatches,
      { min: [-80, 0, -30], max: [80, 70, 30] },
      "assembly",
      (construction) => {
        expect(construction.parts.every((x) => known.has(x.type))).toBe(true);
        expect(construction.supports[0]?.mode).toBe("requiresSupport");
        expect(construction.attachments).toHaveLength(0);
        expect(construction.lods).toHaveLength(3);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(1000);
  }
}, 30000);

it("fits edge cases without detached roof planes or degenerate wall pieces", () => {
  const params = [
    {
      floors: 4,
      sections: 1,
      bays: 1,
      depth: 10,
      bayWidth: 2.9,
      coreWidth: 2.7,
      coreStep: -1.2,
      stairLight: 1.98,
      roof: "gable",
      pitch: 24,
      ventilation: 3,
      liftWidth: 5.5,
      endLights: 2,
      jointColumns: 7,
      opening: 2.28,
      grime: 1,
      shoulder: 1.5,
      stairSill: -0.19,
      ventRise: 0.56,
    },
    {
      floors: 5,
      sections: 2,
      bays: 1,
      firstFloor: 1,
      phase: 0,
      stride: 1,
      glazing: 1,
      cheek: 0,
      annexDepth: 5,
      attic: 0,
      liftRise: 0,
      ventilation: 0,
      inset: 1,
      balconyDepth: 2.1,
      jointWidth: 0,
      doorWidth: 1.25,
      plinth: 1.32,
    },
  ];
  for (const [seed, pins] of params.entries()) {
    const p = decode(pins);
    for (const lod of [0, 1, 2]) {
      const d = survey(p, seed, lod).d;
      expect(
        d.shapes.every(
          (s) => s.center.every(Number.isFinite) && (s.points || s.size.every((n) => n > 0)),
        ),
      ).toBe(true);
      expect(d.shapes.filter((s) => s.type === "EntranceDoor")).toHaveLength(p.sections);
      expect(d.shapes.every((s) => known.has("russia:" + s.type))).toBe(true);
    }
  }
  const p = decode({ floors: 4, sections: 1, bays: 1 });
  expect(survey(p, 820, 1).d.shapes).toEqual(survey(p, 820, 1).d.shapes);
  const aborted = AbortSignal.abort();
  expect(() => survey(p, 321, 0, false, aborted)).toThrow();
});

it("opens only the selected entrance and preserves the weather lobby", async () => {
  for (const lod of ["near", "mid", "far"]) {
    // The second entry is deliberately shifted along both horizontal axes:
    // a hinge left at the first entrance or at the world origin must fail.
    const model = bindMechanisms(
      await card.build({ ...defaults, lod, annexDepth: 2.5, stagger: 1.8 }),
    );
    const manifest = model.mechanisms;
    const door = manifest?.controls[1],
      id = "section2.front.entry.leaf";
    const hinge = door?.outputs.find((o) => o.part === id);
    if (!door || hinge?.kind !== "hinge") throw Error("Missing second entry");
    const state = createMechanismState(manifest);
    const samples = model.meshes.flatMap((m) =>
      (m.surfaces ?? [])
        .filter((s) => s.part === id)
        .flatMap((s) =>
          Array.from(
            m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount),
            (i) =>
              [
                Number(m.positions[3 * i]),
                Number(m.positions[3 * i + 1]),
                Number(m.positions[3 * i + 2]),
              ] as const,
          ),
        ),
    );
    const free = samples.filter((v) => v[0] > hinge.pivot[0] + 0.8);
    expect(free.length).toBeGreaterThan(0);
    state.setTarget(door, 1, 0);
    const poses = state.poses(64),
      leaf = poses.find((p) => p.part === id);
    if (!leaf) throw Error("Missing leaf pose");
    for (const v of free) {
      const after = applyPose(v, { position: leaf.translation, rotation: leaf.rotation });
      expect(after[2]).toBeGreaterThan(hinge.pivot[2] + 0.8);
      expect(Math.abs(after[0] - hinge.pivot[0])).toBeLessThan(0.07);
    }
    expect(
      poses.filter((p) => !p.part.startsWith(id)).every((p) => p.translation.every((n) => n === 0)),
    ).toBe(true);
    expect(
      model.meshes.some((m) => m.surfaces?.some((s) => s.part === "section2.front.entry.back")),
    ).toBe(true);
    expect(poses.some((p) => p.part.endsWith(".back"))).toBe(false);
    state.setTarget(door, 0, 64);
    expect(state.poses(128).every((p) => p.translation.every((n) => n === 0))).toBe(true);
  }
}, 20000);

it("preserves the occupied lobby, divided landings and retail conversions in every tier", async () => {
  for (const extra of [
    { steps: 0.16, depth: 10, balconyDepth: 2.1, inset: 1, coreStep: -1.2, storeyHeight: 3.2 },
    { annexDepth: 3.4, stagger: -2.7, coreStep: 1.28, stairWindowOrder: "split" },
  ]) {
    const p = decode({ ...extra, interior: true, sections: 2, floors: 4, bays: 2 });
    for (const level of [0, 1, 2]) {
      const { d, entries, bearings } = survey(p, 931, level);
      expect(entries).toHaveLength(2);
      expect(bearings).toHaveLength(0);
      expect(
        d.shapes.every(
          (s) => known.has("russia:" + s.type) && (s.points || s.size.every((n) => n > 0)),
        ),
      ).toBe(true);
      expect(
        d.shapes.filter((s) => s.type === "WindowPane").every((s) => s.options.solid && !s.points),
      ).toBe(true);
      expect(d.shapes.some((s) => s.id.endsWith(".entry.back"))).toBe(false);
      expect([...d.groups.values()].filter((g) => g.type === "Apartment")).toHaveLength(
        p.annexDepth ? 12 : 16,
      );
    }
  }
  const p = decode({ interior: true, bays: 1, floors: 4, sections: 1 });
  await buildGalleryProvider(
    russiaManifest,
    linkBrezhnevka,
    p,
    0,
    841,
    Object.fromEntries(Object.entries(palette(p)).map(([role, v]) => ["russia:finish." + role, v])),
    { min: [-80, 0, -30], max: [80, 70, 30] },
    "assembly",
    (c) => {
      expect(c.attachments).toHaveLength(1);
      expect(c.parts.every((x) => known.has(x.type))).toBe(true);
    },
  );
}, 30000);
