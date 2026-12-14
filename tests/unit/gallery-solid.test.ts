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
  expect(scar.flow.length).toBe(scar.positions.length);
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

// A pair of opposed skins without floor/ceiling geometry. Their outward
// orientation provides side evidence; an axis-only height map would leave
// this recess empty. Rotate the model independently of all contact points.
it.each([0, 0.43, 0.94, Math.PI / 2, 2.43])(
  "resolves an oblique side section at %s radians, then cuts it again",
  (yaw) => {
    const stock = box(1.6),
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const rotate = (x: number, y: number, z: number): [number, number, number] => [
      x * c + z * s,
      y,
      z * c - x * s,
    ];
    for (let i = 0; i < stock.positions.length; i += 3) {
      const [x = 0, y = 0, z = 0] = stock.positions.subarray(i, i + 3);
      stock.positions.set(rotate(x, y, z), i);
    }
    const run = (two: boolean) => {
      const indices = two
        ? new Uint16Array([...stock.indices.slice(12, 18), ...stock.indices.slice(24, 30)])
        : stock.indices.slice(12, 18);
      return edit({ meshes: [{ ...stock, indices }], fracture: recipe });
    };
    const ray = rotate(0, 0, 1);
    for (const paired of [false, true]) {
      const session = run(paired);
      for (let k = 0; k < (paired ? 2 : 1); k++) {
        const center = rotate(0, 0, -3);
        const face = session.pick(center, ray);
        if (!face) throw Error("Expected live skin");
        session.impact(face, 1);
        if (!paired) {
          expect(session.pick(center, ray)).toBeUndefined();
          continue;
        }
        for (const x of [-0.15, 0, 0.15]) {
          for (const y of [-0.12, 0.02, 0.17]) {
            const next = session.pick(rotate(x, y, -3), ray);
            expect(next?.mesh).toBe(1);
            expect(next?.distance).toBeGreaterThan(1 + (k + 1) * 0.48);
            expect(next?.distance).toBeLessThanOrEqual(1 + (k + 1) * 0.73);
          }
        }
        const scar = session.meshes[1];
        if (!scar?.flow) throw Error("No volume coordinates");
        // Shared edges on facets with different normals and old/new regions
        // agree on one physical location. A local per-face chart cannot pass.
        expect(scar.flow.length).toBe(scar.positions.length);
        for (const [i, coord] of scar.positions.entries()) {
          if (Math.abs((scar.flow[i] ?? Infinity) * 0.15 - coord) > 2e-6)
            throw Error("Unstable material coordinates");
        }
      }
    }
  },
);

it("carries the original material-space coordinates when a section is detached and re-centred", () => {
  // This slender web splits in two when cut across its narrow dimension.
  const source = box(0.16);
  for (let i = 2; i < source.positions.length; i += 3)
    source.positions[i] = (source.positions[i] ?? 0) * 0.14;
  const s = edit({
    meshes: [source],
    fracture: {
      ...recipe,
      components: recipe.components.map((c) => ({ ...c, structure: "root" })),
    },
  });
  const hit = s.pick([0.24, 2, 0], [0, -1, 0]);
  if (!hit) throw Error("No web");
  const section = s.impact(hit, 1).detached?.[0];
  const moving = section?.meshes.find((m) => m.detail?.kind === "laminate");
  if (!section || !moving?.flow) throw Error("Detached web lost its fresh cross section");
  expect(Math.abs(section.position[0])).toBeGreaterThan(1);
  expect(moving.flow.length).toBe(moving.positions.length);
  for (const [i, coordinate] of moving.positions.entries()) {
    const local = coordinate + (section.position[i % 3] ?? Infinity);
    expect((moving.flow[i] ?? NaN) * 0.15).toBeCloseTo(local, 5);
  }
});

it("resolves embedded caps only through a complete, opted-in enclosing owner", () => {
  // Two independent inserts extend just inside the outer skin. The top
  // of one and bottom of the other face a shared solid, NOT a corridor.
  const insert = (part: string, offset: number): GalleryMesh => {
    const mesh = box(0.5);
    for (let i = 1; i < mesh.positions.length; i += 3)
      mesh.positions[i] = (mesh.positions[i] ?? 0) + offset;
    return { ...mesh, part };
  };
  const outer = box(1);
  const pair = [insert("above", 1.2), insert("below", -1.2)];
  const side = (meshes: GalleryMesh[], composite: boolean, reserved = false) => {
    const s = edit({
      meshes,
      fracture: {
        scale: 10,
        components: [...new Set(meshes.map((m) => m.part))].map((part) => ({
          part,
          solid: true,
          toughness: 0,
          roughness: 0.31,
          thickness: 0.09,
        })),
        section: {
          pitch: 0.15,
          ...(composite && { composite: true }),
          ...(reserved && { clearances: [{ min: [-0.12, -0.11, -2.2], max: [0.12, 0.11, 0] }] }),
        },
      },
    });
    const hit = s.pick([0, 0, -4], [0, 0, 1]);
    if (!hit) throw Error("Missing outer shell");
    s.impact(hit, 1);
    return s.pick([0, 0, -4], [0, 0, 1]);
  };
  const material = [outer, ...pair];
  expect(side(material, false)?.mesh).not.toBe(3);
  expect(side(material, true)?.mesh).toBe(3);
  expect(side(material, true, true)?.mesh).not.toBe(3);
  // Without independent material identity there is no proof that the
  // nearer end faces are embedded caps rather than a real passage.
  expect(side([outer, ...pair.map((m) => ({ ...m, part: "slab" }))], true)?.mesh).not.toBe(3);
});

it.each(["machinery", "bundles", "honeycomb"] as const)(
  "keeps %s pigment bound to the live pitch, even after overlapping cuts",
  (coreKind) => {
    const components = recipe.components.map((c) => ({ ...c, coreKind }));
    const s = press(model(1, { ...recipe, components }));
    const hit = s.pick([0, 3, 0], [0, -1, 0]);
    if (!hit) throw Error("Missing exposed stock");
    s.impact(hit, 0.65, 0.73);
    const section = s.meshes[1];
    if (!section?.flow) throw Error("Missing chart");
    expect(section.flow.length).toBe((section.positions.length / 3) * 4);
    for (let i = 0; i < section.positions.length / 3; i++) {
      for (let axis = 0; axis < 3; axis++) {
        const expected = section.positions[i * 3 + axis] ?? NaN;
        expect((section.flow[i * 4 + axis] ?? NaN) * 0.15).toBeCloseTo(expected, 5);
      }
      expect(section.flow[i * 4 + 3]).toBe({ machinery: 5, bundles: 6, honeycomb: 7 }[coreKind]);
    }
    expect(() =>
      edit({
        meshes: [box(1)],
        fracture: { scale: 10, components: components.map((c) => ({ ...c, solid: false })) },
      }),
    ).toThrow();
  },
);

it("admits a buried foot only when opted in and enclosed by the same live upright on both lateral axes", () => {
  // The top of the pedestal and underside of the cornice extend inside
  // the post. Its buried bottom cap was omitted in the production loft.
  const post = box(1);
  const insert = (part: string, y: number) => {
    const m = box(0.5);
    for (let j = 1; j < m.positions.length; j += 3) m.positions[j] = (m.positions[j] ?? 0) + y;
    return { ...m, part };
  };
  const build = (enabled: boolean, open = false, reserved = false) => {
    const i = post.indices;
    // Negative specimen: the front and rear still look like a solid pair
    // to the contact ray, but the cross-direction is open end to end.
    const indices = open ? new Uint16Array([...i.slice(6, 18), ...i.slice(24, 30)]) : i.slice(6);
    const meshes = [{ ...post, indices }, insert("plinth", -1.2), insert("lintel", 1.2)];
    const s = edit({
      meshes,
      fracture: {
        scale: 10,
        components: meshes.map(({ part }) => ({
          part,
          solid: true,
          toughness: 0,
          roughness: 0.31,
          thickness: 0.09,
          ...(part === "slab" && enabled && { lateralStock: true as const }),
        })),
        section: {
          pitch: 0.15,
          composite: true,
          ...(reserved && { clearances: [{ min: [-0.2, -0.2, -2.1], max: [0.2, 0.2, 0] }] }),
        },
      },
    });
    const cast = () => s.pick([0, 0, -4], [0, 0, 1]);
    const hit = cast();
    if (!hit || hit.part !== "slab") throw Error("Missing post");
    s.impact(hit, 0.85, 0.7);
    return { s, cast };
  };
  expect(build(false).cast()?.mesh).not.toBe(3);
  expect(build(true, true).cast()?.mesh).not.toBe(3);
  expect(build(true, false, true).cast()?.mesh).not.toBe(3);
  const { s, cast } = build(true);
  const scar = cast();
  if (scar?.mesh !== 3) throw Error("Expected packed post");
  expect(scar.point[2]).toBeGreaterThan(-1.7);
  expect(scar.point[2]).toBeLessThan(-1.45);
  s.impact(scar, 0.85, 0.7);
  const deeper = cast();
  expect(deeper?.mesh).toBe(3);
  expect(deeper?.distance).toBeGreaterThan(scar.distance + 0.35);
  expect(s.pick([0, 0, -3], [0, 0, 1], 1.5)).toBeUndefined();
  // Mis-declaring the upright on a generic section cannot activate it.
  const optIn = {
    ...recipe,
    components: recipe.components.map((c) => ({ ...c, lateralStock: true as const })),
  };
  expect(() => edit(model(1, optIn))).toThrow(/response/);
  expect(() =>
    edit(
      model(1, {
        ...optIn,
        section: { pitch: 0.15, composite: true },
        components: optIn.components.map((c) => ({ ...c, solid: false })),
      }),
    ),
  ).toThrow(/response/);
});
