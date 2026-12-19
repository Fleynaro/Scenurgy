import { EmissionBank } from "../../../apps/client/gallery/rendering/emission-bank";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Scene } from "@babylonjs/core/scene";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { it, expect } from "vitest";
import { canonicalHash, canonicalJson, loadCatalog } from "@scenurgy/contracts";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { checkedGalleryValues, type GalleryModel } from "@scenurgy/asset-sdk";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeBlock,
  survey,
  linkKhrushchyovka,
  russiaManifest,
  palette,
} from "@scenurgy/russia-pack";
import cards from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";
import { effectiveStock } from "../../../apps/client/gallery/rendering/physical-surface";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

const card = cards.find((c) => c.id === "khrushchyovka");
if (!card) throw Error("Missing housing card");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const slots = (m: GalleryModel) => m.meshes.flatMap((s) => s.surfaces ?? []);

it("discovers an editable regional pack without installing a site rule", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items.find((i) => i.key === "russia/khrushchyovka");
  expect(item?.fields.length).toBeGreaterThan(70);
  expect(item?.presets.length).toBeGreaterThanOrEqual(8);
  expect(() => decodeBlock({ floors: 4.5 })).toThrow();
  expect(() => decodeBlock({ style: "soviet" })).toThrow();
  expect(() => decodeBlock({ grime: NaN })).toThrow();
  expect(() => decodeBlock({ wear: 1.01 })).toThrow();
});

it.each(card.presets)(
  "keeps $name addressable and reduces work without changing the structure",
  async ({ values }) => {
    let triangles = Infinity;
    const owners = new Map<string, string>();
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedGalleryValues(card, { ...values, lod }));
      const costs = measure(model);
      expect(costs.triangles).toBeLessThan(triangles);
      expect(costs.bytes).toBeLessThan(12 * 1024 * 1024);
      triangles = costs.triangles;
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(model.meshes.every((m) => !!effectiveStock(m))).toBe(true);
      expect(model.facts?.Storeys).toBe(values.floors);
      expect(model.mechanisms?.controls).toHaveLength(Number(values.sections));
      expect(model.fracture).toBeUndefined();
      for (const mesh of model.meshes) {
        let cursor = 0;
        for (const part of mesh.surfaces ?? []) {
          if (
            !part.partType ||
            !part.substance ||
            part.firstIndex !== cursor ||
            part.indexCount <= 0
          )
            throw Error("Unqualified surface");
          if (lod === "near") owners.set(part.slot, part.part);
          else if (owners.get(part.slot) !== part.part) throw Error("Unprepared hit " + part.slot);
          cursor += part.indexCount;
        }
        expect(cursor).toBe(mesh.indices.length);
      }
      const glass = model.meshes.find(showsWindows);
      if (!glass) throw Error("Missing room mapping");
      const chart = windowChart(glass);
      expect(chart?.some((v, k) => k % 4 === 3 && v > 0)).toBe(true);
      const keys = slots(model)
        .filter((s) => s.windowOpening)
        .map((s) => s.windowOpening);
      expect(new Set(keys).size).toBe(Number(model.facts?.Windows));
      expect(
        slots(model)
          .filter((s) => s.partType === "russia:BalconyGlazing")
          .every((s) => !s.windowOpening),
      ).toBe(true);
    }
  },
  20000,
);

it("measures real apertures, their end-wall offset and a user mixture not in the examples", () => {
  const p = decodeBlock({
    sections: 1,
    roof: "gable",
    finish: "brick",
    endFinish: "plaster",
    endWindows: 3,
    endOffset: -0.96,
    frontRate: 1,
    interval: 1,
    offset: 0,
    startFloor: 2,
    enclosure: 1,
    openingWidth: 1.76,
    pitch: 21,
  });
  const { d } = survey(p, 739, 0);
  expect(d.shapes.filter((s) => s.type === "BalconyGlazing")).not.toHaveLength(0);
  const pane = d.shapes.find((s) => s.id === "front.s0.f1.left1.window.pane");
  if (!pane) throw Error("Missing aperture");
  expect(pane.center[2]).toBeCloseTo(p.depth / 2 - p.reveal);
  const [x, y] = pane.center;
  for (const wall of d.shapes.filter((s) => s.id === "front.s0.f1.left1.panel")) {
    expect(
      Math.abs(wall.center[0] - x) >= wall.size[0] / 2 ||
        Math.abs(wall.center[1] - y) >= wall.size[1] / 2,
    ).toBe(true);
  }
  expect(d.shapes.find((s) => s.type === "RoofRidge")?.center[1]).toBeCloseTo(
    p.plinth +
      p.floors * p.storeyHeight +
      0.26 +
      (p.depth / 2) * Math.tan((p.pitch * Math.PI) / 180) +
      0.085,
  );
  const seed = survey(p, 739, 0).d;
  expect(seed.shapes).toEqual(d.shapes);
  const old = decodeBlock({ ...p, age: 1, wear: 1, grime: 1 });
  expect(palette(old).wall).not.toEqual(palette(p).wall);
  expect(palette(old).wall.stock).toBe("brick");
  expect(palette(old).beam.stock).toBe("plaster");
});

it("keeps leaf controls independent, glass brittle and only the foundation fixed", async () => {
  const model = await card.build({ ...defaults, destructible: true });
  expect(model.meshes.some(showsWindows)).toBe(false);
  expect(model.fracture?.components.filter((c) => c.fixed).map((c) => c.part)).toEqual(["base"]);
  expect(model.fracture?.components.some((c) => c.coreKind === "glass" && c.breakaway)).toBe(true);
  expect(createGalleryDamageSession(model).scale).toBe(model.fracture?.scale);
  const bound = bindMechanisms(model);
  const controls = bound.mechanisms?.controls ?? [];
  expect(controls).toHaveLength(3);
  expect(new Set(controls.flatMap((c) => c.outputs.map((o) => o.part))).size).toBe(6);
}, 20000);

it("seals three true SDK schedules, support and individual semantic identities", async () => {
  const { namespace, version } = russiaManifest;
  const pin = { namespace, version, digest: await canonicalHash(russiaManifest) };
  await loadCatalog([pin], {
    read: () => Promise.resolve(new TextEncoder().encode(canonicalJson(russiaManifest))),
  });
  const p = decodeBlock({});
  const finishes = Object.fromEntries(
    Object.entries(palette(p)).map(([role, v]) => ["russia:finish." + role, v]),
  );
  const ids = new Set(russiaManifest.symbols.map((s) => s.id));
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkKhrushchyovka,
      p,
      level,
      312,
      finishes,
      { min: [-80, 0, -30], max: [80, 50, 30] },
      "assembly",
      (c) => {
        expect(c.lods.length).toBe(3);
        expect(c.parts.every((part) => ids.has(part.type))).toBe(true);
        expect(c.supports[0]?.mode).toBe("requiresSupport");
        expect(c.attachments).toHaveLength(0);
        expect(c.slots.every((s) => ids.has(s.appearance) && ids.has(s.substance))).toBe(true);
      },
    );
    expect(measure(model).triangles).toBeGreaterThan(100);
  }
}, 20000);

it.each(["near", "mid", "far"])(
  "returns a closed masonry section after repeated %s end-wall cuts",
  async (lod) => {
    const model = await card.build({
      ...defaults,
      lod,
      sections: 1,
      bays: 1,
      floors: 3,
      endWindows: 0,
      vents: 0,
      destructible: true,
    });
    expect(model.fracture?.components.filter((c) => c.solid).map((c) => c.part)).toEqual([
      "occupied",
    ]);
    const session = createGalleryDamageSession(model);
    const pick = () => session.pick([12, 4.97, 0.61], [-1, 0, 0]);
    const first = pick();
    if (!first) throw Error("No first wall");
    expect(first.part).toContain("east.");
    for (let n = 0; n < 4; n++) {
      const front = pick();
      if (!front) throw Error("No second surface");
      const report = session.impact(front, 0.49);
      expect(report.removed).toBeGreaterThan(0);
      const next = pick();
      if (!next) throw Error("Unsealed core");
      expect(next.distance).toBeGreaterThan(front.distance);
      expect(next.distance).toBeLessThan(12);
      // A first chip remains in the actual outer layer. Repeated cuts
      // expose and then excavate the independent, solid inner mass.
      if (n === 0 || n === 3) expect(session.meshes[next.mesh]?.detail?.kind).toBe("section");
      if (n === 1 || n === 3) expect(next.part).toBe("occupied");
      const opposite = session.pick([-12, 4.97, 0.61], [1, 0, 0]);
      expect(opposite?.part.startsWith("west.")).toBe(true);
    }
  },
  30000,
);

it("qualifies independently picked glass, carrier stock and the matching door under partial edits", async () => {
  const model = await card.build({
    ...defaults,
    sections: 1,
    frontRate: 0,
    bays: 1,
    floors: 3,
    destructible: true,
  });
  const session = createGalleryDamageSession(model);
  const cast = (x: number, y: number) => session.pick([x, y, 10], [0, 0, -1]);
  // Probe off the central mullion and away from lower framing. Moving one
  // metre at the same height should hit opaque wall, not an oversized box.
  const pane = cast(3.18, 2.13);
  expect(pane?.part).toBe("front.s0.f1.right1.window.pane");
  expect(cast(4.15, 2.13)?.part).toBe("front.s0.f1.right1.panel");
  expect(cast(0, 1.58)?.part).toBe("front.s0.f1.core.entrance.door");
  if (!pane) throw Error("Missing glazing");
  expect(session.impact(pane, 0.18).removed).toBeGreaterThan(0);
  expect(cast(3.18, 2.13)?.part).not.toBe(pane.part);
  expect(cast(0, 1.58)?.part).toBe("front.s0.f1.core.entrance.door");
});

it("keeps settings independent at both survey extremes", async () => {
  const large = {
    sections: 8,
    floors: 6,
    bays: 4,
    interval: 1,
    offset: 0,
    frontRate: 1,
    rearRate: 1,
    startFloor: 1,
    roof: "gable",
    pitch: 28,
    roofing: "metal",
    ribPitch: 0.15,
    endWindows: 3,
    endWidth: 1.95,
    depth: 9,
    endOffset: 1,
    canopySlope: 9,
    hoods: 1,
    lights: 6,
    enclosure: 1,
  };
  const sparse = {
    sections: 1,
    bays: 1,
    frontRate: 0,
    rearRate: 0,
    endWindows: 0,
    ventilation: 0,
    pipes: 0,
    guardHeight: 0,
    vents: 0,
    aerials: 0,
    roof: "flat",
    endSeam: 0,
    seam: 0,
    beltHeight: 0,
  };
  for (const pins of [large, sparse]) {
    const model = await card.build({ ...defaults, ...pins, lod: "far" });
    expect(measure(model).triangles).toBeLessThan(50000);
    expect(model.facts?.Balconies).toBe(pins === large ? 768 : 0);
    const d = survey(decodeBlock(pins), 82, 0).d;
    const seen = new Set(russiaManifest.symbols.map((s) => String(s.id)));
    expect(
      d.shapes.every(
        (s) => seen.has("russia:" + s.type) && (s.points || s.size.every((v) => v > 0)),
      ),
    ).toBe(true);
  }
}, 20000);

it("keeps both physical supports under open balcony rails when Far drops the pickets", () => {
  const p = decodeBlock({
    sections: 1,
    bays: 1,
    frontRate: 1,
    interval: 1,
    offset: 0,
    enclosure: 0,
    solidGuard: 0,
  });
  const { shapes } = survey(p, 345, 2).d;
  const rails = shapes.filter((s) => s.id.endsWith(".balcony.rail"));
  expect(rails.length).toBeGreaterThan(0);
  for (const rail of rails) {
    const owner = rail.id.slice(0, -4);
    const slab = shapes.find((s) => s.id === owner + "slab");
    if (!slab) throw Error("missing slab");
    for (const side of ["left", "right"]) {
      const post = shapes.find((s) => s.id === owner + side + "Post");
      if (!post) throw Error("unsupported handrail");
      expect(post.center[1] - post.size[1] / 2).toBeCloseTo(slab.center[1] + slab.size[1] / 2);
      expect(post.center[1] + post.size[1] / 2).toBeCloseTo(rail.center[1]);
      for (const k of [0, 2] as const) {
        expect(Math.abs(rail.center[k] - post.center[k])).toBeLessThan(rail.size[k] / 2);
        expect(Math.abs(slab.center[k] - post.center[k])).toBeLessThan(slab.size[k] / 2);
      }
    }
  }
});

it("isolates each porch dimmer from shared trim, doors and other stairwells", async () => {
  for (const lod of ["near", "mid", "far"]) {
    const model = bindMechanisms(await card.build({ ...defaults, sections: 3, lod }));
    if (lod !== "near") {
      expect(model.emissionControls).toBeUndefined();
      continue;
    }
    const bank = new EmissionBank(),
      engine = new NullEngine();
    try {
      bank.install(model.emissionControls);
      const scene = new Scene(engine);
      const draws = model.meshes.flatMap((m) => {
        const c = bank.forMesh(m);
        if (!c) return [];
        expect(
          m.surfaces?.every((s) => s.part === c.parts[0] && s.partType === "russia:PorchLamp"),
        ).toBe(true);
        const lens = new PBRMaterial(m.part, scene);
        bank.attach(c, m, lens);
        return [{ c, lens }];
      });
      expect(draws).toHaveLength(3);
      const first = draws[0];
      if (!first) throw Error("Missing lens");
      expect(
        model.meshes.some((m) => m.material === "russia:finish.trim" && !bank.forMesh(m)),
      ).toBe(true);
      for (const level of [0, 0.4, 1, 0]) {
        bank.set(first.c, level);
        expect(first.lens.emissiveColor.r).toBeCloseTo(level * 3);
        expect(draws.slice(1).every((d) => d.lens.emissiveColor.r === 0)).toBe(true);
      }
    } finally {
      bank.clear();
      engine.dispose();
    }
  }
});

it("replaces the full blocker with clear thresholds, wing apartments and bearing stair stock", async () => {
  expect(decodeBlock({ interior: false })).toEqual(decodeBlock({}));
  expect(() => decodeBlock({ interior: 1 })).toThrow();
  for (const entranceSide of ["front", "rear"]) {
    const pins = {
      interior: true,
      entranceSide,
      sections: 2,
      floors: 3,
      groundShop: "left",
      bays: 2,
    };
    const p = decodeBlock(pins);
    const { entries, bearings, d } = survey(p, 817, 0);
    expect(entries).toHaveLength(2);
    expect(bearings).toEqual([]);
    expect(d.shapes.some((s) => s.id === "occupied")).toBe(false);
    expect([...d.groups.values()].filter((g) => g.type === "Apartment")).toHaveLength(11);
    for (const entry of entries) {
      const [x, y, z] = entry.position;
      expect(Math.sign(z)).toBe(entranceSide === "front" ? 1 : -1);
      // The approach goes from the outside landing through the entire reveal.
      const blocked = d.shapes.filter(
        (s) =>
          s.options.solid &&
          s.center[1] + s.size[1] / 2 > y + 0.02 &&
          s.center[1] - s.size[1] / 2 < y + 1.85 &&
          Math.abs(s.center[0] - x) <
            0.31 +
              (Math.abs(Math.cos(s.options.rotateY ?? 0)) * s.size[0] +
                Math.abs(Math.sin(s.options.rotateY ?? 0)) * s.size[2]) /
                2 &&
          Math.abs(s.center[2] - z) <
            0.55 +
              (Math.abs(Math.cos(s.options.rotateY ?? 0)) * s.size[2] +
                Math.abs(Math.sin(s.options.rotateY ?? 0)) * s.size[0]) /
                2,
      );
      expect(blocked).toEqual([]);
    }
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build({ ...defaults, ...pins, lod });
      const stats = measure(model);
      expect(stats.bytes).toBeLessThan(12 * 1024 * 1024);
      expect(stats.triangles).toBeLessThan(previous);
      previous = stats.triangles;
      expect(model.meshes.some(showsWindows)).toBe(false);
      expect(model.cameraLocations).toHaveLength(2);
      expect(model.mechanisms?.controls.every((c) => c.initial === 1)).toBe(true);
      expect(slots(model).some((s) => s.part === "inside.s1.f3.right.flat.entry.head")).toBe(true);
    }
  }
}, 20000);

it("seals matching collision and optical stock and leaves occupied cores out of interior damage", async () => {
  const p = decodeBlock({ interior: true, sections: 1, floors: 3 });
  const finishes = Object.fromEntries(
    Object.entries(palette(p)).map(([role, v]) => ["russia:finish." + role, v]),
  );
  const ids = new Set(russiaManifest.symbols.map((s) => s.id));
  await buildGalleryProvider(
    russiaManifest,
    linkKhrushchyovka,
    p,
    0,
    72,
    finishes,
    { min: [-40, 0, -40], max: [40, 40, 40] },
    "assembly",
    (c) => {
      expect(c.parts.every((a) => ids.has(a.type))).toBe(true);
      expect(c.attachments).toHaveLength(1);
      expect(c.colliders.some((b) => b.part === "inside.s0.f1.hall.step0")).toBe(true);
      expect(c.slots.some((s) => s.optical.kind === "transmissive")).toBe(true);
    },
  );
  const model = await card.build({ ...defaults, ...p, destructible: true });
  expect(model.fracture?.components.some((c) => c.solid)).toBe(false);
  expect(model.fracture?.components.some((c) => c.coreKind === "glass" && c.breakaway)).toBe(true);
  const session = createGalleryDamageSession(model);
  expect(
    session.pick([0, p.plinth + 1.4, p.depth / 2 + 0.5], [0, 0, -1])?.distance,
  ).toBeGreaterThan(1.5);
}, 20000);
