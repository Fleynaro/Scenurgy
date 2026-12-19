import { it, expect } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  decodeStalinka as decode,
  stalinkaPalette as palette,
  surveyStalinka as survey,
  russiaManifest,
  linkStalinka,
} from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";
import { measure, discover } from "../../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";

const card = gallery.find((c) => c.id === "stalinka");
if (!card) throw Error("Missing Stalinka");
const defaults = checkedGalleryValues(card, card.presets[0]?.values);
const known = new Set(russiaManifest.symbols.map((s) => s.id));

it("discovers independent, validated primitive edits instead of a style switch", async () => {
  const { catalog } = await discover({
    "/asset-packs/russia/gallery.ts": () => import("@scenurgy/russia-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.some((c) => c.key === "russia/stalinka")).toBe(true);
  expect(card.fields.length).toBeGreaterThan(100);
  expect(card.presets.length).toBeGreaterThanOrEqual(8);
  for (const pins of [
    { style: "Empire" },
    { corner: "round" },
    { pitch: 1.5 },
    { wingBays: 3.2 },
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
      expect(apertures.size).toBe(model.facts?.Windows);
    }
  },
  20000,
);

it.each(["left", "right"] as const)(
  "builds a measured %s corner without overlapping occupied cores",
  (corner) => {
    const p = decode({
      corner,
      sections: 1,
      flankBays: 2,
      wingBays: 4,
      extraFloors: 2,
      baseFloors: 2,
      orderSpacing: 1,
      hoodRound: 0.47,
      roof: "flat",
      portico: 1,
      finish: "brick",
      stackSpacing: 0,
      bayProjection: 0.5,
      baySpacing: 2,
      arch: 0.55,
    });
    const { bearings, area, d } = survey(p, 47, 0);
    const [front, elbow, wing] = bearings;
    if (!front || !elbow || !wing) throw Error("Expected three volumes");
    expect(Math.sign(elbow.center[0])).toBe(corner === "left" ? -1 : 1);
    expect(Math.abs(elbow.center[0])).toBeCloseTo((front.size[0] + elbow.size[0]) / 2);
    expect(wing.center[0]).toBe(elbow.center[0]);
    expect(wing.center[2] + wing.size[2] / 2).toBeCloseTo(-front.size[2] / 2);
    expect(elbow.size[1] - front.size[1]).toBeCloseTo(p.storeyHeight * p.extraFloors);
    expect(area).toBeCloseTo(
      front.size[0] * front.size[2] * p.floors +
        elbow.size[0] * (elbow.size[2] * (p.floors + p.extraFloors) + wing.size[2] * p.floors),
    );
    const pane = d.shapes.find((s) => s.id === "street.front.b0.f3.window.pane");
    if (!pane) throw Error("Missing projected opening");
    expect(pane.center[2]).toBeCloseTo(p.depth / 2 + p.bayProjection - p.reveal);
    expect(d.groups.get("street.front.b0.f3.window")?.type).toBe("Window");
    expect(d.groups.get("corner.front.b1.f2.balcony")?.type).toBe("Balcony");
    expect(d.shapes.some((s) => s.id.startsWith("corner.back.") && s.type === "WindowPane")).toBe(
      false,
    );
    expect(d.shapes.some((s) => s.type === "Capital")).toBe(true);
    expect(palette(p).wall.stock).toBe("brick");
    expect(palette(decode({ ...p, grime: 1, age: 1 })).wall).not.toEqual(palette(p).wall);
    const replay = survey(p, 47, 0);
    expect(replay.d.shapes.map((s) => s.id)).toEqual(d.shapes.map((s) => s.id));
  },
);

it("opens both leaves per address and keeps damage independent from the room illusion", async () => {
  const m = await card.build({ ...defaults, destructible: true });
  expect(m.meshes.some(showsWindows)).toBe(false);
  expect(
    m.fracture?.components
      .filter((c) => c.fixed)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["corner.base", "street.base", "wing.base"]);
  expect(
    m.fracture?.components
      .filter((c) => c.solid)
      .map((c) => c.part)
      .sort(),
  ).toEqual(["corner.core", "street.core", "wing.core"]);
  expect(m.fracture?.components.some((c) => c.breakaway && c.coreKind === "glass")).toBe(true);
  const bound = bindMechanisms(m);
  const controls = bound.mechanisms?.controls ?? [];
  expect(controls).toHaveLength(2);
  expect(new Set(controls.flatMap((c) => c.outputs.map((o) => o.part))).size).toBe(16);
  expect(createGalleryDamageSession(m).scale).toBe(m.fracture?.scale);
}, 20000);

it("admits signed near, mid and far schedules on the same physical shell", async () => {
  const p = decode({});
  const finishes = Object.fromEntries(
    Object.entries(palette(p)).map(([role, v]) => ["russia:finish." + role, v]),
  );
  for (const level of [0, 1, 2]) {
    const model = await buildGalleryProvider(
      russiaManifest,
      linkStalinka,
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

it("keeps short square hips, clipped portal rises and narrow wing returns finite at pin limits", async () => {
  for (const bound of ["min", "max"] as const) {
    const pins = Object.fromEntries(
      card.fields.filter((f) => f.kind === "range").map((f) => [f.key, f[bound]]),
    );
    const values = checkedGalleryValues(card, {
      ...defaults,
      ...pins,
      bayWidth: 4,
      depth: 12,
      pavilionBays: 3,
      wingBays: 1,
      sections: 1,
      flankBays: 2,
      endBays: 4,
      corner: "right",
      floors: 3,
      roof: "hip",
      groundHeight: 3.3,
      storeyHeight: 3,
      doorHeight: 2.85,
      arch: 1.22,
      stackSpacing: 0,
      baySpacing: 2,
      bayStart: 2,
      bayProjection: 0.46,
    });
    const model = await card.build(values);
    expect(measure(model).size.length).toBe(3);
    const parts = model.meshes.flatMap((m) => m.surfaces ?? []);
    expect(parts.some((s) => s.part === "corner.roof.ridge")).toBe(false);
    expect(parts.some((s) => s.part === "street.front.b0.f2.cheek1")).toBe(true);
    expect(parts.some((s) => s.part === "street.front.b2.f1.portal.arch")).toBe(true);
  }
  expect(() => survey(decode({}), 1, 0, false, AbortSignal.abort())).toThrow();
});

it("retains both corner supports under every surviving distant balcony rail", () => {
  const { d } = survey(decode({ portico: 1, streetRate: 1 }), 5356, 2);
  const ids = new Set(d.shapes.map((s) => s.id));
  const rails = d.shapes.filter((s) => s.id.endsWith(".balcony.rail"));
  expect(rails.length).toBeGreaterThan(0);
  for (const rail of rails) {
    const key = rail.id.slice(0, -5);
    for (const support of [".l.post", ".r.post", ".slab"])
      expect(ids.has(key + support)).toBe(true);
  }
});

it("resolves shop fronts per wing and aligns the narrow corner with its actual stoop", async () => {
  const p = decode({
    interior: true,
    sections: 1,
    flankBays: 1,
    floors: 2,
    corner: "right",
    extraFloors: 2,
    pavilionBays: 2,
    wingBays: 1,
    bayWidth: 3,
    depth: 10,
    groundHeight: 6,
    storeyHeight: 3,
    shopRate: 1,
  });
  for (const level of [0, 1, 2]) {
    const { d, entries, bearings } = survey(p, 143, level);
    expect(entries).toHaveLength(2);
    expect(bearings).toHaveLength(0);
    expect(d.shapes.filter((s) => s.id.endsWith(".stoop")).map((s) => s.center[0])).toEqual(
      entries.map((e) => e.position[0]),
    );
    expect(
      d.shapes.every(
        (s) => known.has("russia:" + s.type) && !!(s.points || s.size.every((n) => n > 0)),
      ),
    ).toBe(true);
    expect(
      d.shapes.filter((s) => s.type === "WindowPane").every((s) => s.options.solid && !s.points),
    ).toBe(true);
    expect([...d.groups.values()].some((g) => g.type === "GroundFloorGrocery")).toBe(true);
  }
  const small = decode({ interior: true, corner: "none", floors: 2, sections: 1, flankBays: 1 });
  await buildGalleryProvider(
    russiaManifest,
    linkStalinka,
    small,
    1,
    918,
    Object.fromEntries(
      Object.entries(palette(small)).map(([role, v]) => ["russia:finish." + role, v]),
    ),
    { min: [-80, 0, -30], max: [80, 70, 30] },
    "assembly",
    (c) => {
      expect(c.attachments).toHaveLength(1);
      expect(c.parts.every((x) => known.has(x.type))).toBe(true);
    },
  );
}, 30000);
