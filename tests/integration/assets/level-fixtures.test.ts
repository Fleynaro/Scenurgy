import { expect, it } from "vitest";
import { createGalleryDamageSession } from "@scenurgy/asset-runtime";
import type { GalleryBuilder, GalleryModel, GalleryMesh } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

function need<T>(v: T | undefined) {
  if (v === undefined) throw Error("Missing fixture witness");
  return v;
}
async function room(id: string, lod = 0) {
  const builder: GalleryBuilder = need(cards.find((c) => c.id === id));
  return builder.build({ ...need(builder.presets[0]).values, lod, destructible: true });
}
// These are short rays through real, indexed surfaces. No synthetic part
// identifiers are given to the solver. Both sides share material draws.
it.each([
  ["jedi-archives", 0.94],
  ["venator-briefing", 1.79],
] as const)(
  "drops only a genuinely severed assembly inside %s",
  async (id, x) => {
    const model = await room(id),
      s = createGalleryDamageSession(model);
    const forward = (x: number, y: number) => s.pick([x, y, 0.48], [0, 0, -1], 0.8);
    const base = need(forward(x, 0.22)),
      back = need(forward(x + 0.3, 1.1));
    const profile = (part: string) => need(model.fracture?.components.find((c) => c.part === part));
    expect(need(profile(base.part).fixture)).toBe(profile(back.part).fixture);
    expect(profile(back.part).recessDepth).toBeUndefined();
    const neighbours = (viewer = s) =>
      [
        need(viewer.pick([-x, 0.22, 0.48], [0, 0, -1], 0.8)),
        need(viewer.pick([-x - 0.3, 1.1, 0.48], [0, 0, -1], 0.8)),
        need(viewer.pick([0, 0.7, 2.5], [0, 0, -1], 5)),
        need(viewer.pick([0, 1.2, 0.25], [0, -1, 0], 2)),
        need(viewer.pick([x, 0.2, 0.4], [0, -1, 0])),
      ].map((h) => [h.part, h.distance]);
    const still = neighbours();
    expect(profile(need(forward(-x, 0.22)).part).fixture).not.toBe(profile(base.part).fixture);
    const mark = s.impact(base, 1, 0.35);
    expect(mark.removed).toBeGreaterThan(0);
    expect(mark.detached).toBeUndefined();
    expect(forward(x + 0.3, 1.1)?.part).toBe(back.part);
    expect(neighbours()).toEqual(still);
    // A control session over the same immutable stock makes the original
    // pick again. An open underside under a wider pad is a real overhang.
    const other = createGalleryDamageSession(model);
    expect(other.pick([x, 0.22, 0.48], [0, 0, -1], 0.8)).toEqual(base);
    const removed = other.impact(base, 1, 1.35);
    expect(neighbours(other)).toEqual(still);
    expect(removed.detached).toHaveLength(1);
    const group = need(removed.detached?.[0]);
    expect(group.supportY).toBeCloseTo(0, 5);
    expect(Math.hypot(...group.velocity)).toBeGreaterThan(0);
    expect(
      group.meshes.some((m) => m.surfaces?.some((r) => r.part === back.part && r.indexCount > 0)),
    ).toBe(true);
    expect(
      other.meshes.some((m) => m.surfaces?.some((r) => r.part === back.part && r.indexCount > 0)),
    ).toBe(false);
    expect(other.pick([x + 0.3, 1.1, 0.48], [0, 0, -1], 0.8)).toBeUndefined();
    // The downward ray sees the unchanged supporting plane. It can be
    // chipped but not punctured, even by another edit in the same place.
    const floor = () => need(other.pick([x, 0.2, 0], [0, -1, 0]));
    const support = floor(),
      gauge = need(profile(support.part).recessDepth);
    expect(support.distance).toBeCloseTo(0.2, 1);
    // A decorative seam, paving and its stone substrate can overlap.
    // Each may be marked once; none may drill deeper than the substrate.

    for (let i = 0; i < 5; i++) {
      const point = floor(),
        chip = other.impact(point, 1, 0.8);
      expect(chip.detached).toBeUndefined();
      if (i === 0) expect(chip.removed).toBeGreaterThan(0);

      expect(floor().distance).toBeLessThanOrEqual(support.distance + gauge + 0.0001);
      if (!chip.changed.length) break;
    }
    expect(other.impact(floor(), 1, 1).changed).toHaveLength(0);
  },
  15000,
);

it("keeps far fixtures out of the selected contact budget and refuses over-budget domains atomically", async () => {
  const model = await room("jedi-archives", 2);
  const recipe = need(model.fracture);
  const extra: GalleryMesh = {
    part: "remote",
    material: "test",
    color: [1, 1, 1],
    positions: new Float32Array([200, 0, 0, 200, 0, 1, 201, 0, 1]),
    indices: Uint32Array.from({ length: 3 * 32001 }, (_, i) => i % 3),
  };
  const query = (fixture: string): GalleryModel => ({
    ...model,
    meshes: [...model.meshes, extra],
    fracture: {
      ...recipe,
      components: [
        ...recipe.components,
        { part: extra.part, fixture, roughness: 0.4, thickness: 0.1, toughness: 0.4 },
      ],
    },
  });
  const pick = (s: ReturnType<typeof createGalleryDamageSession>) =>
    need(s.pick([0.94, 0.22, 0.48], [0, 0, -1], 0.8));
  const good = createGalleryDamageSession(query("independent"));
  const strike = pick(good);
  expect(good.impact(strike, 1, 1.35).detached).toHaveLength(1);
  expect(good.meshes[model.meshes.length]).toBe(extra);
  const same = need(recipe.components.find((c) => c.part === strike.part)?.fixture);
  const bad = createGalleryDamageSession(query(same)),
    before = bad.meshes;
  expect(() => bad.impact(pick(bad), 1, 1.35)).toThrow(/fixture contact budget/i);
  expect(bad.meshes).toBe(before);
  expect(pick(bad)).toEqual(strike);
});

it("never invents a ground plane from an occurrence or a nearby shelf", async () => {
  const model = await room("jedi-archives", 2);
  const recipe = need(model.fracture);
  const members = new Set(
    recipe.components.filter((c) => c.fixture === "hall.floor.desk1.seat1").map((c) => c.part),
  );
  expect(members.size).toBe(2);
  const meshes = model.meshes.map((m) => {
    const positions = m.positions.slice();
    for (const s of m.surfaces ?? [])
      if (members.has(s.part)) {
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
          const i = need(m.indices[j]) * 3 + 1;
          positions[i] = need(m.positions[i]) + 0.08;
        }
      }
    return { ...m, positions };
  });
  const s = createGalleryDamageSession({ ...model, meshes });
  const hit = need(s.pick([0.94, 0.3, 0.48], [0, 0, -1], 0.8));
  expect(members.has(hit.part)).toBe(true);
  expect(s.impact(hit, 1, 1.35).detached).toBeUndefined();
  expect(() =>
    createGalleryDamageSession({
      ...model,
      fracture: { scale: recipe.scale, components: recipe.components, body: "anchored" },
    }),
  ).toThrow(/Invalid fracture response/);
});
