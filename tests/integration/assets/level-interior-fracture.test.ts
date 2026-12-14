import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import { checkedGalleryValues, type GalleryBuilder, type GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import type { Vec3 } from "@scenurgy/contracts";

const interiors = cards.filter((card) => card.category === "Levels");
function required<T>(v: T | undefined): T {
  if (v === undefined) throw Error("Missing interior witness");
  return v;
}
function build(id: string, edits: GalleryValues = {}) {
  const card: GalleryBuilder = required(interiors.find((c) => c.id === id));
  return card.build(
    checkedGalleryValues(card, {
      ...required(card.presets[0]).values,
      destructible: true,
      ...edits,
    }),
  );
}
it("keeps every registered indoor module and assembled preset opt-in", () => {
  expect(interiors.length).toBeGreaterThanOrEqual(94);
  for (const card of interiors) {
    expect(card.fields.filter((f) => f.key === "destructible")).toHaveLength(1);
    for (const preset of card.presets) {
      expect(checkedGalleryValues(card, preset.values).destructible).toBe(false);
    }
  }
});

it.each([0, 1, 2])(
  "retains a backed sill, floor, ceiling and authored door beside real glazing at LOD %i",
  async (lod) => {
    const dry = await build("death-star-flight-overlook", { lod, destructible: false });
    expect(dry.fracture).toBeUndefined();
    const model = await build("death-star-flight-overlook", { lod });
    expect(model.meshes.map((m) => m.indices.length)).toEqual(
      dry.meshes.map((m) => m.indices.length),
    );
    const recipe = required(model.fracture);
    expect(recipe.body).toBe("anchored");
    const session = createGalleryDamageSession(model);
    // Mid-pane, not a mock. The west observation module faces +X.
    // Its front door should still lead out at -Z after all edits.
    const side: Vec3 = [1, 0, 0];
    const doorway = () => session.pick([0, 2, -20], [0, 0, -1]);
    const pane = () => session.pick([0, 2, 0], side);
    expect(doorway()).toBeUndefined();
    const sheet = required(pane());
    expect(recipe.components.find((p) => p.part === sheet.part)?.coreKind).toBe("glass");
    // The floor returns into the sill. Probe close enough to touch the
    // corner but require the two independent envelopes to remain intact.
    for (const [point, direction, part] of [
      [[0, 0.29, 0], side, "sill"],
      // At this spacing the two marks overlap but neither center lies
      // on the earlier backing. Stay below the metal viewing handrail.
      [[0, 0.29, 0.37], side, "sill"],
      [[2.58, 0.5, 0], [0, -1, 0], "walk"],
      [[0.8, 2, 2], [0, 1, 0], "roof.cover"],
    ] as const) {
      const pick = () => required(session.pick(point, direction));
      const wall = pick();
      expect(wall.part).toBe(part);
      const owner = required(recipe.components.find((p) => p.part === wall.part));
      expect(owner.coreKind).toBe("metal");
      expect(session.impact(wall, 1, 0.65).removed).toBeGreaterThan(0);
      expect(pick().distance).toBeCloseTo(wall.distance + required(owner.recessDepth), 5);
      expect(session.impact(pick(), 1, 2).changed).toHaveLength(0);
    }
    // Inspect both edits as a strip rather than checking only their centres.
    // The sill spans x = [2.76, 3]. Any hit on its outer skin or beyond
    // would hide a hole in the lining if we only checked occupancy.
    const inspectSeam = () => {
      let deepest = 0;
      for (let y = 0.005; y < 0.54; y += 0.023) {
        for (let z = -0.55; z <= 0.94; z += 0.034) {
          const at = required(session.pick([0, y, z], side));
          deepest = Math.max(deepest, at.distance);
        }
      }
      expect(deepest).toBeCloseTo(2.851, 5);
    };
    inspectSeam();
    expect(doorway()).toBeUndefined();
    const intact = required(pane());
    expect(intact.part).toBe(sheet.part);
    expect(intact.distance).toBe(sheet.distance);
    const burst = session.impact(intact, 1, 0.65);
    expect(burst.debris.length).toBeGreaterThan(2);
    expect(burst.debris.every((s) => s.mesh.opacity === 0.16)).toBe(true);
    expect(pane()).toBeUndefined();
    expect(doorway()).toBeUndefined();
    inspectSeam();
    expect(session.meshes).toHaveLength(model.meshes.length + 1);
  },
  15000,
);

it.each([
  ["jedi-temple-window-gallery", "masonry", "glass"],
  ["theed-palace-bay", "masonry", "glass"],
  ["invisible-hand-turbolift-lobby", "metal", "polymer"],
  ["venator-passage", "metal", "polymer"],
  ["invisible-hand-escape-pod-access", "metal", "polymer"],
])(
  "reads %s provider substrates even when different surfaces share the same draw",
  async (id, a, b) => {
    const model = await build(id);
    const components = required(model.fracture).components;
    const kinds = new Set(components.map((c) => c.coreKind));
    expect([...kinds]).toEqual(expect.arrayContaining([a, b]));
    expect(components.some((c) => c.recessDepth !== undefined)).toBe(true);
    expect(
      components.filter((c) => c.coreKind === "glass").every((c) => !c.recessDepth && c.breakaway),
    ).toBe(true);
    expect(createGalleryDamageSession(model).scale).toBe(9);
  },
  15000,
);

// Exercise real full layouts: an expensive Near recipe must not silently
// substitute a lighter model under the same flight camera. If future
// optimization brings a layout under budget it should become admissible.
it.each(["theed-palace", "jedi-temple-assembly", "invisible-hand-ship-layout"])(
  "admits %s at Mid and gives actionable guidance for over-budget Near",
  async (id) => {
    const near = await build(id, { lod: 0 });
    const faces = near.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    const vertices = near.meshes.reduce((n, m) => n + m.positions.length / 3, 0);
    if (faces > 300000 || vertices > 1000000)
      expect(() => createGalleryDamageSession(near)).toThrow(/Mid or Far LOD/u);
    else expect(createGalleryDamageSession(near).scale).toBe(9);
    const mid = await build(id, { lod: 1 });
    expect(createGalleryDamageSession(mid).scale).toBe(9);
  },
  40000,
);
