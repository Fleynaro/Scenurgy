import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import houses from "@scenurgy/buildings-pack/gallery";
import levels from "@scenurgy/levels-pack/gallery";
import type { Vec3 } from "@scenurgy/contracts";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { bodyBalance } from "../../../apps/client/gallery/range/balance";

function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error("Missing inspection witness");
  return value;
}
function build(card: GalleryBuilder, values: GalleryValues) {
  return card.build(
    checkedGalleryValues(card, {
      ...required(card.presets[0]).values,
      destructible: true,
      ...values,
    }),
  );
}
// Compare actual vertex, topology and material streams. Damage may split
// mixed-substrate semantic IDs on an existing slot, but never a draw batch.
function stamp(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const m of model.meshes) {
    hash.update(JSON.stringify([m.part, m.material, m.color, m.opacity]));
    hash.update(m.positions).update(m.indices);
    if (m.normals) hash.update(m.normals);
  }
  return hash.digest("hex");
}

it.each([...houses, ...levels])(
  "keeps $id opt-in, including edited LOD projections",
  async (card) => {
    const dry = await build(card, { destructible: false });
    expect(dry.fracture).toBeUndefined();
    const active = await build(card, {});
    expect(stamp(active)).toBe(stamp(dry));
    expect(stamp(bindMechanisms(active))).toBe(stamp(bindMechanisms(dry)));
    expect(active.mechanisms).toEqual(dry.mechanisms);
    for (const model of [
      active,
      await build(
        card,
        card.category === "Levels" ? { cut: 0.7, lod: 2 } : { cutaway: 1, lod: "far" },
      ),
    ]) {
      const recipe = required(model.fracture);
      expect(recipe.body).toBe("anchored");
      const owners = new Set(
        model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]),
      );
      expect(recipe.components.length).toBe(owners.size);
      expect(recipe.components.every((c) => owners.delete(c.part))).toBe(true);
      expect(owners.size).toBe(0);
      expect(createGalleryDamageSession(model).scale).toBe(recipe.scale);
      if (card.category === "Levels")
        expect(recipe.components.some((c) => c.recessDepth)).toBe(true);
      else expect(recipe.components.some((c) => c.fixed)).toBe(true);
    }
  },
  15000,
);

const hall = required(levels.find((c) => c.id === "chamber"));
const room = {
  lod: 2,
  cut: 1,
  shape: "box",
  width: 12,
  depth: 10,
  height: 5,
  ports: 1,
  bearing: 0,
  windows: 0,
  profile: "square",
  mouth: 3,
  soffit: 3.2,
  rings: 0,
  lamps: 0,
  overhead: 0,
  overgrowth: 0,
  panels: 0,
  pipes: 0,
  ribs: 0,
  guidance: 0,
};
const eye: Vec3 = [0.52, 2.2, 0.67];

it.each([
  { courses: 0, kind: "metal" },
  { courses: 4, kind: "masonry" },
])(
  "keeps a $kind wall, floor and ceiling closed behind actual local recesses",
  async ({ courses, kind }) => {
    const model = await build(hall, { ...room, courses });
    const session = createGalleryDamageSession(model);
    const socket: Vec3 = [1, 0, 0];
    expect(session.pick(eye, socket)).toBeUndefined();
    for (const direction of [
      [0, 0, 1],
      [0, 1, 0],
      [0, -1, 0],
    ] as const) {
      const pick = () => required(session.pick(eye, direction));
      const front = pick(),
        stock = required(model.fracture?.components.find((c) => c.part === front.part));
      const depth = required(stock.recessDepth);
      expect(depth).toBeLessThan(stock.thickness);
      expect(stock.coreKind).toBe(kind);
      expect(session.impact(front, 1).removed).toBeGreaterThan(0);
      const rear = pick();
      expect(rear.mesh).toBeGreaterThanOrEqual(model.meshes.length);
      expect(rear.distance).toBeCloseTo(front.distance + depth, 5);
      const section = required(session.meshes[rear.mesh]);
      expect(section.detail?.kind).toBe("section");
      // The first reveal has an intermediate chipped shoulder, never
      // another draw, an outward bulge or a deeper accidental opening.
      if (direction[2] === 1) {
        expect(session.meshes.length).toBe(model.meshes.length + 1);
        const offsets = section.positions
          .filter((_, i) => i % 3 === 2)
          .map((z) => z - front.point[2]);
        expect(offsets.some((d) => d > 1e-4 && d < depth - 1e-4)).toBe(true);
        expect(offsets.every((d) => d > -1e-5 && d <= depth + 1e-5)).toBe(true);
        for (let i = 0; i < 11; i++) {
          const sample = required(
            session.pick([eye[0] + (i - 5) * 0.095, eye[1], eye[2]], direction),
          );
          expect(sample.distance).toBeLessThanOrEqual(front.distance + depth + 1e-5);
        }
      }
      for (let i = 0; i < 3; i++) {
        expect(session.impact(pick(), 1, 2).changed).toHaveLength(0);
        expect(pick().distance).toBeCloseTo(rear.distance, 5);
      }
      expect(session.pick(eye, socket)).toBeUndefined();
    }
  },
);

it("shatters the visible window rather than fabricating a wall or an opening in the whole bay", async () => {
  const values = { ...room, windows: 1, glass: 0.36 };
  const session = createGalleryDamageSession(await build(hall, values));
  const direction: Vec3 = [0, 0, 1];
  const pane = required(session.pick(eye, direction));
  const delta = session.impact(pane, 1);
  expect(delta.debris.length).toBeGreaterThan(2);
  expect(
    delta.debris.every((s) => s.mesh.material === "levels:glass" && s.mesh.opacity === 0.36),
  ).toBe(true);
  expect(session.pick(eye, direction)).toBeUndefined();
  expect(session.pick([eye[0], 0.5, eye[2]], direction)?.part).toContain(".sill");
  const empty = createGalleryDamageSession(await build(hall, { ...values, unglazed: 1 }));
  expect(empty.pick(eye, direction)).toBeUndefined();
});

it.each(houses)(
  "holds $id at real grade even as the upper stock changes",
  async (card) => {
    const model = await build(card, { lod: "far" });
    const recipe = required(model.fracture);
    const session = createGalleryDamageSession(model);
    const ground = () => required(session.pick([0, -10, 0], [0, 1, 0]));
    const contact = ground();
    expect(recipe.components.find((c) => c.part === contact.part)).toMatchObject({
      structure: "root",
      fixed: true,
    });
    expect(session.impact(contact, 1).changed).toHaveLength(0);
    const above = required(session.pick([0.95, 1.8, 300], [0, 0, -1]));
    const result = session.impact(above, 1);
    expect(result.removed).toBeGreaterThan(0);
    expect(bodyBalance(recipe, model.meshes)(result, above, 1)).toBeUndefined();
    expect(ground().distance).toBeCloseTo(contact.distance, 6);
    expect(ground().part).toBe(contact.part);
    expect(session.deform(ground(), 1).reason).toBe("rigid");
  },
  15000,
);

it("responds to actual cladding, not the preset, paint or colour of a house", async () => {
  const card = required(houses.find((c) => c.id === "houses"));
  for (const [cladding, coreKind] of [
    ["wood", "wood"],
    ["brick", "masonry"],
    ["metal", "metal"],
  ] as const) {
    const model = await build(card, { cladding, cutaway: 1, lod: "near" });
    const parts = required(model.fracture).components;
    const pier = required(parts.find((c) => c.part === "front.f0.pier0"));
    expect(pier).toMatchObject({ coreKind, structure: "carrier" });
    expect(parts.some((c) => c.coreKind === "glass" && c.breakaway && c.structure === "trim")).toBe(
      true,
    );
  }
});

it("imports either one-toggle layout revision by its exact keys, never by field count", async () => {
  const { discover, readSettings } = await import("../../../apps/client/gallery/catalog");
  const { catalog } = await discover({
    "./levels/gallery.ts": () => Promise.resolve({ default: levels }),
  });
  expect(catalog.warnings).toEqual([]);
  const layout = required(catalog.items.find((c) => c.id === "layout"));
  const { layout: graph, lod, cut } = required(layout.presets[0]).values;
  const initial = { layout: graph, lod, cut };
  const restore = (values: unknown) =>
    readSettings(layout, { builder: layout.key, version: 1, values });
  expect(restore(initial)).toEqual({ ...initial, gateMotion: true, destructible: false });
  expect(restore({ ...initial, gateMotion: false })).toEqual({
    ...initial,
    gateMotion: false,
    destructible: false,
  });
  expect(restore({ ...initial, destructible: true })).toEqual({
    ...initial,
    gateMotion: true,
    destructible: true,
  });
  expect(() => restore({ ...initial, gateMotion: 1 })).toThrow();
  expect(() => restore({ ...initial, destructible: "false" })).toThrow();
  expect(() => restore({ ...initial, unrelated: false })).toThrow();
});
