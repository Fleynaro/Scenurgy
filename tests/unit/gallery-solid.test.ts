import { it, expect } from "vitest";
import type { FractureRecipe, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { createGalleryDamageSession as edit } from "@scenurgy/asset-runtime";

// No content pack, registered gallery builder, renderer or physics world.
// Counter-clockwise box in local metres; the outward top and bottom are
// each just two triangles. Impacts do not require an original vertex inside.
function box(halfHeight: number): GalleryMesh {
  const bottom = [
    [-3, -2],
    [3, -2],
    [3, 2],
    [-3, 2],
  ] as const;
  return {
    part: "slab",
    material: "stone",
    color: [0.7, 0.8, 0.9],
    positions: new Float32Array(
      [-halfHeight, halfHeight].flatMap((y) => bottom.flatMap(([x, z]) => [x, y, z])),
    ),
    indices: new Uint16Array([
      0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3,
      7, 4, 3, 4, 0,
    ]),
  };
}
const recipe: FractureRecipe = {
  scale: 10,
  components: [{ part: "slab", toughness: 0, roughness: 0.31, thickness: 0.09, solid: true }],
  section: { pitch: 0.15 },
};
const model = (h: number, fracture = recipe): GalleryModel => ({ meshes: [box(h)], fracture });
function press(m: GalleryModel) {
  const s = edit(m);
  const top = s.pick([0, 3, 0], [0, -1, 0]);
  if (!top) throw Error("Expected upper plate");
  s.impact(top, 1);
  return s;
}

it("cuts into a measured solid and leaves a real floor; a thin specimen is open all the way through", () => {
  const deep = press(model(1)),
    thin = press(model(0.2));
  const y = deep.pick([0, 3, 0], [0, -1, 0]);
  expect(y?.mesh).toBe(1);
  expect(y?.point[1]).toBeCloseTo(1 - 0.75 * 0.97, 5);
  expect(y?.normal[1]).toBeCloseTo(1, 5);
  expect(thin.pick([0, 3, 0], [0, -1, 0])).toBeUndefined();
  // From inside the through-hole, every radial ray at the middle level
  // must reach material. This is not just a disconnected lip on each side.
  for (let i = 0; i < 43; i++) {
    const theta = (i * 2 * Math.PI) / 43;
    const hit = thin.pick([0, 0, 0], [Math.cos(theta), 0, Math.sin(theta)], 1);
    expect(hit?.mesh).toBe(1);
    expect(hit?.distance).toBeGreaterThan(0.45);
  }
  const scar = deep.meshes[1];
  if (!scar?.flow) throw Error("Missing stock chart");
  expect(scar.flow.length).toBe((scar.positions.length / 3) * 2);
  expect(scar.flow.every(Number.isFinite)).toBe(true);
  expect(scar).toEqual(press(model(1)).meshes[1]);
});

it("clips a narrow negative space analytically rather than covering it with a synthetic membrane", () => {
  const s = press(
    model(1, {
      ...recipe,
      section: { pitch: 0.15, clearances: [{ min: [0.13, 0.05, -1], max: [0.19, 1.01, 1] }] },
    }),
  );
  expect(s.pick([0.16, 3, 0], [0, -1, 0], 3)).toBeUndefined();
  for (const x of [0.12, 0.2]) expect(s.pick([x, 3, 0], [0, -1, 0], 3)?.mesh).toBe(1);
});

it("does not infer a slab or backfill a missing face from an unpaired sheet", () => {
  const surface = box(1);
  const open = press({
    meshes: [{ ...surface, indices: surface.indices.slice(6, 12) }],
    fracture: recipe,
  });
  expect(open.pick([0, 3, 0], [0, -1, 0])).toBeUndefined();
  expect(open.meshes[1]?.indices.length).toBeGreaterThan(0);
});

it("rejects unbounded material charts or reversed exclusions before the first edit", () => {
  for (const pitch of [0, NaN, Infinity, 500]) {
    expect(() => edit(model(1, { ...recipe, section: { pitch } }))).toThrow(/section/);
  }
  expect(() =>
    edit(
      model(1, {
        ...recipe,
        section: { pitch: 0.15, clearances: [{ min: [1, 0, 0], max: [-1, 1, 1] }] },
      }),
    ),
  ).toThrow(/clearance/);
});
