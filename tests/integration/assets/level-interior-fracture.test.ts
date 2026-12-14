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

// A fitted overview is not permission to simplify the displayed model.
// Each case keeps the original Near buffers; only the local edit and its
// backing should be uploaded. The palace is larger even than the revision
// ceiling for an ordinary session; its foyer and arcade span two budgets.
it.each([
  {
    id: "theed-palace",
    directions: [
      [1, 0, 0],
      [0, 0, 1],
    ],
  },
  {
    id: "jedi-temple-assembly",
    directions: [
      [0, 1, 0],
      [0, -1, 0],
    ],
  },
  {
    id: "invisible-hand-ship-layout",
    directions: [
      [-1, 0, 0],
      [0, 0, 1],
    ],
  },
] as const)(
  "edits two independent surfaces in $id at Near without replacing distant optics",
  async ({ id, directions }) => {
    const near = await build(id, { lod: 0 });
    const faces = near.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
    const recipe = required(near.fracture);
    expect(recipe.surfaceWindows).toBe(true);
    expect(faces).toBeGreaterThan(300000);
    const session = createGalleryDamageSession(near);
    const eye: Vec3 = [0, 1, 0];
    const hits = directions.map((direction) => required(session.pick(eye, direction)));
    const altered = new Set<number>();
    for (const [k, direction] of directions.entries()) {
      const hit = required(session.pick(eye, direction));
      expect(hit.distance).toBe(required(hits[k]).distance);
      const depth = required(recipe.components.find((c) => c.part === hit.part)?.recessDepth);
      const result = session.impact(hit, 1, 0.65);
      expect(result.removed).toBeGreaterThan(0);
      expect(result.changed.reduce((n, c) => n + c.mesh.indices.length / 3, 0)).toBeLessThan(
        300000,
      );
      for (const c of result.changed) altered.add(c.index);
      const after = required(session.pick(eye, direction));
      // A grazing view can hit the closed end return of the inset
      // before its back plate. Bound depth along the face normal, not
      // along a ray which can be arbitrarily close to parallel.
      const [nx, ny, nz] = hit.normal;
      const slope = Math.abs(nx * direction[0] + ny * direction[1] + nz * direction[2]);
      const inset = (after.distance - hit.distance) * slope;
      expect(inset).toBeGreaterThan(0);
      expect(inset).toBeLessThanOrEqual(depth + 0.00001);
      if (slope > 0.999) expect(inset).toBeCloseTo(depth, 4);
      expect(after.part).toBe(hit.part);
      expect(session.impact(after, 1, 0.65).changed).toHaveLength(0);
    }
    expect(altered.size).toBeLessThan(near.meshes.length / 2);
    const reset = createGalleryDamageSession(near);
    for (const [k, direction] of directions.entries()) {
      const hit = required(hits[k]);
      expect(reset.pick(eye, direction)).toEqual(hit);
      expect(required(session.pick(eye, direction)).distance).toBeGreaterThan(hit.distance);
    }
    // Identity covers atlas, vertex alpha, UV chart, owner ranges and
    // material without a hash accidentally omitting a display channel.
    expect(
      near.meshes.every(
        (m, i) => reset.meshes[i] === m && (altered.has(i) || session.meshes[i] === m),
      ),
    ).toBe(true);
    expect(createGalleryDamageSession(await build(id, { lod: 1 })).scale).toBe(9);
  },
  40000,
);

// In a complete station the pane belongs to the bay, not to the lookout.
// The two observation walks share source buffers. Verify edits only affect
// the intended occurrence, and a sightline reaches real stock past it.
it("exposes the connected bay through the host pane while retaining both upper decks", async () => {
  const model = await build("death-star-deck", { lod: 1, cutaway: false });
  expect(model.facts?.["Joined thresholds"]).toBe(49);
  const state = createGalleryDamageSession(model);
  const east: Vec3 = [1, 0, 0];
  const pane = () => required(state.pick([64, 9.2, 44], east));
  const opposite = () => required(state.pick([-64, 9.2, 44], [-1, 0, 0]));
  const sill = (z: number) => required(state.pick([64, 7.49, z], east));
  const deck = () => required(state.pick([66.58, 7.7, 44], [0, -1, 0]));
  const before = pane();
  expect(before.part).toBe("east.bay.west.observation");
  const westWindow = opposite();
  expect(westWindow.part).toBe("west.bay.east.observation");
  for (const pick of [() => sill(44), () => sill(44.37), deck]) {
    const outer = pick();
    expect(outer.part.startsWith("east.lookout.")).toBe(true);
    expect(state.impact(outer, 1, 0.65).removed).toBeGreaterThan(0);
    expect(pick().distance - outer.distance).toBeCloseTo(0.091, 4);
    expect(state.impact(pick(), 1, 2).changed).toHaveLength(0);
  }
  expect(pane().distance).toBe(before.distance);
  const burst = state.impact(pane(), 1, 0.65);
  expect(burst.debris.length).toBeGreaterThan(2);
  expect(burst.debris.every((d) => d.mesh.opacity === 0.16)).toBe(true);
  expect(pane().part).toBe("east.bay.east.closed");
  expect(pane().distance).toBeCloseTo(54.7, 4);
  expect(opposite().distance).toBe(westWindow.distance);
  expect(opposite().part).toBe(westWindow.part);
  expect(sill(44.18).distance).toBeCloseTo(2.851, 4);
  expect(deck().distance).toBeCloseTo(0.591, 4);
  expect(state.meshes).toHaveLength(model.meshes.length + 1);
}, 20000);
