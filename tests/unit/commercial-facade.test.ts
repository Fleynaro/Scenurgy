import { expect, it } from "vitest";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { decodeCommercial, type Commercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { facade, facadeTypes, type Wall } from "@scenurgy/buildings-pack/commercial/facade";

/** Offset entrance, duplicated and unsorted partition contacts on a 25 m run. */
const street: Wall = {
  id: "bar.low.front",
  parent: "bar.low",
  a: [-10, 7],
  b: [15, 7],
  entrance: 10,
  floor: 0,
  count: 41,
  contacts: [18, 4.05, 18, 4, 22],
};

/** @param controls - Sparse values interpreted by the actual pack decoder.
 * @param edge - Oriented station domain including the protected stops.
 * @param level - Provider visual level.
 * @param seed - Deterministic key for local damage.
 * @returns A draft with unmerged stock and semantic paths suitable for independent probes. */
function build(controls: Partial<Commercial>, edge = street, level = 0, seed = 9) {
  const d = new Draft(level, seed);
  facade(d, decodeCommercial(controls), edge);
  return d;
}

/** @param s - Single visual length.
 * @returns A material and identity witness independent of stock allocation order. */
function slot(s: Shape) {
  return [s.options.parent, s.id, s.type, s.finish].join("/");
}

it("keeps the whole entrance clear and retains stock identities through residency changes", () => {
  const p = decodeCommercial({
    interior: true,
    storeyHeight: 3.2,
    doorWidth: 3.2,
    curtainWall: 1,
    storefront: 1,
  });
  // On this wall the entrance centre is X=0. Project every contact independently
  // onto X and Y, including the folded door leaves, without relying on their labels.
  const blocks = (s: Shape) =>
    s.options.solid &&
    Math.abs(s.center[0]) < (p.doorWidth + s.size[0]) / 2 - 1e-7 &&
    s.center[1] - s.size[1] / 2 < 2.25 - 1e-7;
  const near = build(p);
  const slots = new Set(near.shapes.map(slot));
  expect(near.shapes.filter((s) => s.type === "DoorLeaf")).toHaveLength(2);
  for (const level of [0, 1, 2]) {
    const d = build(p, street, level);
    expect(d.shapes.some(blocks)).toBe(false);
    expect(build({ ...p, interior: false }, street, level).shapes.some(blocks)).toBe(true);
    expect(d.shapes.every((s) => slots.has(slot(s)))).toBe(true);
    expect(d.shapes.filter((s) => s.options.solid)).toEqual(
      near.shapes.filter((s) => s.options.solid),
    );
  }
  expect(() => build(p, { ...street, contacts: [10] })).toThrow(/Blocked/);
  expect(() => build(p, { ...street, entrance: 0.4 })).toThrow(/Blocked/);
  expect(() => build(p, { ...street, b: street.a })).toThrow(/Empty/);
  expect(() => build(p, { ...street, passage: 5 })).toThrow(/Conflicting/);
});

it("leaves the bridge abutment flush even when all public fixtures are requested", () => {
  const link: Wall = {
    id: "bar.f3.w",
    parent: "bar.f3",
    a: [-10, 7],
    b: [15, 7],
    floor: 3,
    count: 160,
    contacts: [4, 19],
    passage: 10,
  };
  const p = decodeCommercial({
    doorWidth: 3.2,
    storeyHeight: 3.2,
    wallThickness: 0.18,
    canopy: 1,
    columns: 1,
    bracing: 1,
    curtainWall: 1,
    fins: 1,
    screens: 1,
    bands: 1,
    ornament: 1,
    windowStyle: "arched",
  });
  const d = build(p, link);
  expect(d.shapes.some((s) => s.type === "WindowPane")).toBe(true);
  for (const s of d.shapes) {
    // Upper-floor opening is unobstructed, including decorative stock. Every
    // projecting face would conflict with a bridge end plate, even at its sides.
    expect(s.center[2] + s.size[2] / 2).toBeLessThanOrEqual(7 + p.wallThickness + 1e-7);
    if (s.center[1] - s.size[1] / 2 < 3 * p.storeyHeight + 2.25 - 1e-7)
      expect(Math.abs(s.center[0]) - s.size[0] / 2).toBeGreaterThanOrEqual(p.doorWidth / 2 - 1e-7);
  }
});

it("cuts through the physical wall on 100 oblique elevations with repeated stops", () => {
  const types = new Set<string>(facadeTypes);
  for (let i = 0; i < 100; i++) {
    const theta = 2.39996 * i,
      x = Math.cos(theta),
      z = Math.sin(theta);
    const edge: Wall = { ...street, b: [-10 + 25 * x, 7 + 25 * z], count: i * 7 };
    const p = decodeCommercial({
      wallThickness: i % 2 === 0 ? 0.18 : 0.48,
      glazing: (i % 7) / 6,
      curtainWall: (i % 5) / 4,
      partitionThickness: i % 3 === 0 ? 0.1 : 0.18,
      rhythm: (i % 11) / 10,
      storefront: 0.25,
      windowStyle: i % 2 === 0 ? "punched" : "ribbon",
    });
    const d = build(p, edge, i % 3, i + 1);
    expect(d.shapes.every((s) => types.has(s.type))).toBe(true);
    const wall = d.shapes.filter((s) =>
      ["WallPier", "Lintel", "Spandrel", "ExteriorWall"].includes(s.type),
    );
    const panes = d.shapes.filter((s) => s.type === "WindowPane");
    expect(panes.length).toBeGreaterThan(0);
    // Recover the station of each as-built stock centre by projection onto AB.
    // Rectangle area equality also detects unfilled slivers and corner overrun.
    const station = (s: Shape) => (s.center[0] + 10) * x + (s.center[2] - 7) * z;
    for (const pane of panes) {
      for (const u of edge.contacts)
        if (Math.abs(station(pane) - u) < (pane.size[0] + p.partitionThickness) / 2)
          throw Error("Glass intersects partition " + pane.id);
      for (const other of wall)
        if (
          Math.abs(station(pane) - station(other)) < (pane.size[0] + other.size[0]) / 2 - 1e-7 &&
          Math.abs(pane.center[1] - other.center[1]) < (pane.size[1] + other.size[1]) / 2 - 1e-7
        )
          throw Error("Opaque wall across window " + pane.id);
    }
    const total = [...wall, ...panes].reduce(
      (area, s) => area + s.size[0] * s.size[1],
      p.doorWidth * 2.25,
    );
    expect(total).toBeCloseTo((25 + 2 * p.wallThickness) * (p.storeyHeight - 0.22), 7);
  }
});

it("distinguishes a deliberately blank room from broken glazing and lost contacts", () => {
  const blank = build({ glazing: 0, storefront: 0, curtainWall: 0 });
  expect(blank.shapes.some((s) => s.type === "WindowPane")).toBe(false);
  const intact = build({ abandonment: 0 });
  const ruined = build({ abandonment: 1 });
  const count = (d: Draft) =>
    d.shapes.filter((s) => s.type === "WindowPane" && s.options.solid).length;
  expect(count(ruined)).toBeLessThan(count(intact));
  expect(ruined).toEqual(build({ abandonment: 1 }));
  expect(ruined.shapes.filter((s) => s.type === "WallPier").map((s) => s.size)).toEqual(
    intact.shapes.filter((s) => s.type === "WallPier").map((s) => s.size),
  );
});

it("supports a tapered colonnade clear of both leaves with the same bases at each level", () => {
  const p = decodeCommercial({
    roman: 1,
    columns: 1,
    interior: true,
    doorWidth: 3.2,
    storeyHeight: 3.2,
    ornament: 1,
  });
  const near = build(p);
  const shafts = near.shapes.filter((s) => s.type === "Column" && s.options.solid);
  expect(shafts.length).toBeGreaterThan(2);
  const top = near.shapes.find((s) => s.type === "Entablature" && s.finish === "stone");
  if (!top) throw Error("Missing portico");
  for (const shaft of shafts) {
    const base = near.shapes.find(
      (s) => s.options.parent === shaft.id && s.type === "ColumnBase" && s.options.solid,
    );
    const cap = near.shapes.find(
      (s) => s.options.parent === shaft.id && s.type === "Capital" && s.finish === "stone",
    );
    if (!base || !cap) throw Error("Column lacks a bearing");
    expect(base.center[1] - base.size[1] / 2).toBeCloseTo(0);
    expect(Math.abs(base.center[0]) - base.size[0] / 2).toBeGreaterThan(p.doorWidth / 2);
    expect(cap.center[1] + cap.size[1] / 2).toBeCloseTo(top.center[1] - top.size[1] / 2);
  }
  const slots = new Set(near.shapes.map(slot));
  for (const level of [1, 2]) {
    const draft = build(p, street, level);
    expect(draft.shapes.every((s) => slots.has(slot(s)))).toBe(true);
    expect(draft.shapes.filter((s) => s.options.solid)).toEqual(
      near.shapes.filter((s) => s.options.solid),
    );
  }
});

it("keeps the title clear of projecting awnings even at the shortest storefront", () => {
  const p = decodeCommercial({
    purpose: "exhibition",
    storeyHeight: 3.2,
    signage: 1,
    storefront: 1,
    canopy: 0.28,
    technology: 0.7,
    awnings: 0.74,
  });
  const d = build(p);
  const sign = d.shapes.find((s) => s.type === "Sign");
  if (!sign) throw Error("Missing sign");
  const text = d.shapes.filter((s) => s.type === "SignLetter");
  expect(new Set(text.map((s) => s.id)).size).toBe(p.purpose.length);
  expect(text.every((s) => s.options.parent === sign.id)).toBe(true);
  const valances = d.shapes.filter((s) => s.type === "Valance");
  expect(valances.length).toBeGreaterThan(1);
  for (const s of valances) {
    expect(Math.abs(s.center[0] - sign.center[0])).toBeGreaterThan((sign.size[0] + s.size[0]) / 2);
    expect(s.center[1] - s.size[1] / 2).toBeGreaterThan(2.25);
  }
  const dark = build({ ...p, abandonment: 1, signage: 0 });
  expect(
    dark.shapes.some((s) => s.type === "Sign" || s.type === "EntranceLamp" || s.type === "Awning"),
  ).toBe(false);
});

it("changes actual head profiles and preserves every arch slot when thinning the moulding", () => {
  const p = decodeCommercial({
    windowStyle: "lancet",
    glazing: 0.4,
    storefront: 0,
    curtainWall: 0,
    ornament: 1,
    gothic: 1,
  });
  const near = build(p);
  const slots = new Set(near.shapes.map(slot));
  const shoulders = (d: Draft) =>
    d.shapes.filter((s) => s.type === "WindowArch" && s.points && (s.outward?.[2] ?? 0) > 0);
  const low = (d: Draft) =>
    Math.min(...shoulders(d).flatMap((s) => s.points?.map((v) => v[1]) ?? []));
  expect(low(near)).toBeLessThan(low(build({ ...p, windowStyle: "arched" })));
  expect(near.shapes.some((s) => s.type === "Tracery")).toBe(true);
  expect(near.shapes.some((s) => s.type === "Transom")).toBe(false);
  expect(shoulders(build({ ...p, windowStyle: "ribbon" }))).toHaveLength(0);
  for (const level of [1, 2]) {
    const d = build(p, street, level);
    expect(shoulders(d).length).toBeGreaterThan(0);
    expect(shoulders(d).length).toBeLessThan(shoulders(near).length);
    expect(d.shapes.every((s) => slots.has(slot(s)))).toBe(true);
  }
});

it("keeps the diagonal truss outside projecting screen tips and combines independent relief", () => {
  const p = decodeCommercial({
    curtainWall: 1,
    bracing: 1,
    highTech: 1,
    scifi: 1,
    screens: 0.75,
    fins: 0.72,
    bands: 1,
    lighting: 1,
  });
  const d = build(p);
  const outer = Math.max(
    ...d.shapes
      .filter((s) => s.type === "SunScreen")
      .flatMap((s) => s.points?.map((v) => v[2]) ?? []),
  );
  expect(outer).toBeGreaterThan(7 + p.wallThickness);
  const steel = d.shapes.filter((s) => s.type === "FacadeTruss" && s.finish === "accent");
  expect(steel.length).toBeGreaterThan(1);
  expect(steel.every((s) => s.center[2] - s.size[2] / 2 > outer)).toBe(true);
  expect(d.shapes.some((s) => s.type === "SunFin" && s.finish === "light")).toBe(true);
  expect(d.shapes.some((s) => s.type === "StringCourse")).toBe(true);
  const wood = build({
    ...p,
    highTech: 0,
    scifi: 0,
    medieval: 1,
    tropical: 1,
    storefront: 0,
    curtainWall: 0,
  });
  expect(wood.shapes.some((s) => s.type === "TimberBrace" && s.options.rotateZ)).toBe(true);
  expect(wood.shapes.some((s) => s.type === "Louvre")).toBe(true);
});

it("reduces a high-rise to outward sheets without replacing its light by an opaque wall", () => {
  const edge: Wall = {
    id: "tower.f119.w",
    parent: "tower.f119",
    a: [-13, -6],
    b: [3, 6],
    floor: 119,
    count: 3200,
    contacts: [],
  };
  const p = decodeCommercial({
    floors: 120,
    interior: false,
    curtainWall: 1,
    glazing: 1,
    fins: 0.37,
    modern: 1,
  });
  const near = build(p, edge),
    mid = build(p, edge, 1),
    far = build(p, edge, 2);
  const triangles = (d: Draft) =>
    d.shapes.reduce((sum, s) => sum + (s.points ? s.points.length - 2 : 12), 0);
  const slots = new Set(near.shapes.map(slot));
  expect(far.shapes.every((s) => slots.has(slot(s)))).toBe(true);
  expect(triangles(mid)).toBeLessThan(triangles(near));
  expect(triangles(far)).toBeLessThan(triangles(mid) / 3);
  expect(triangles(far)).toBeLessThanOrEqual(40);
  expect(far.shapes.some((s) => s.type === "WindowPane")).toBe(true);
  for (const type of ["ExteriorWall", "WindowPane"]) {
    // The chosen tangent is (0.8,0.6), giving an independent area oracle in
    // coordinates along the physical wall. A 20 m opaque billboard spanning
    // the full storey would fail even if the correct glass remained in front.
    const physical = near.shapes
      .filter((s) => s.type === type && s.options.solid)
      .reduce((sum, s) => sum + s.size[0] * s.size[1], 0);
    let skin = 0;
    for (const s of far.shapes.filter((s) => s.type === type)) {
      if (!s.points || !s.outward) throw Error("Expected exposed patch " + s.id);
      expect(s.outward[0]).toBeCloseTo(-0.6);
      expect(s.outward[2]).toBeCloseTo(0.8);
      const u = s.points.map(([x, , z]) => 0.8 * x + 0.6 * z);
      const h = s.points.map(([, y]) => y);
      skin += (Math.max(...u) - Math.min(...u)) * (Math.max(...h) - Math.min(...h));
      for (const [x, , z] of s.points)
        expect(-0.6 * (x + 13) + 0.8 * (z + 6)).toBeCloseTo(p.wallThickness);
    }
    expect(skin).toBeCloseTo(physical, 7);
  }
});
