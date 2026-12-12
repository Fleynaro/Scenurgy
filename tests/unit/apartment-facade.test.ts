import { expect, it } from "vitest";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { decodeApartment, type Apartment } from "@scenurgy/buildings-pack/apartments/parameters";
import { facade, facadeTypes, type FacadeEdge } from "@scenurgy/buildings-pack/apartments/facade";

/** A deliberately asymmetric door and repeated, unsorted stations exercise interval union. */
const front: FacadeEdge = {
  a: [-12, 4],
  b: [9, 4],
  floor: 0,
  entrance: 9,
  id: "wing.ground.front",
  parent: "wing.ground",
  contacts: [15, 4, 15, 18.2],
};

/** @param controls - Sparse request, validated through the actual provider decoder.
 * @param edge - Oriented finished perimeter.
 * @param level - Requested visual level.
 * @param seed - Per-construction seed.
 * @returns Unbatched, individually inspectable geometry in wing axes. */
function build(controls: Partial<Apartment>, edge = front, level = 0, seed = 11) {
  const d = new Draft(level, seed);
  facade(d, decodeApartment(controls), edge);
  return d;
}

/** @param s - A built piece.
 * @returns Stable surface identity including its material and owner. */
function slot(s: Shape) {
  return [s.id, s.options.parent, s.type, s.finish].join("/");
}

it("preserves the whole doorway and every wall contact through all three levels", () => {
  const p = decodeApartment({
    doorWidth: 1.85,
    storeyHeight: 2.8,
    curtainWall: 1,
    interior: true,
    abandonment: 0.75,
  });
  const near = build(p),
    ids = new Set(near.shapes.map(slot));
  /** @param s - Single piece in world-aligned wall.
   * @returns True when its solid enters the advertised 2.25 m high door throat. */
  function blocks(s: Shape) {
    return (
      s.options.solid &&
      Math.abs(s.center[0] + 3) < (p.doorWidth + s.size[0]) / 2 - 1e-7 &&
      s.center[1] - s.size[1] / 2 < 2.25 - 1e-7
    );
  }
  for (const level of [0, 1, 2]) {
    const d = build(p, front, level);
    expect(d.shapes.some(blocks)).toBe(false);
    expect(d.shapes.every((s) => ids.has(slot(s)))).toBe(true);
    expect(d.shapes.filter((s) => s.options.solid)).toEqual(
      near.shapes.filter((s) => s.options.solid),
    );
    expect(build({ ...p, interior: false }, front, level).shapes.some(blocks)).toBe(true);
  }
  expect(() => build(p, { ...front, b: front.a })).toThrow(/Empty apartment wall/);
});

it("keeps the glass clear of masonry and partition contacts on 100 rotated elevations", () => {
  const types = new Set<string>(facadeTypes);
  for (let i = 0; i < 100; i++) {
    const angle = i * 2.4,
      x = Math.cos(angle),
      z = Math.sin(angle);
    const edge: FacadeEdge = { ...front, b: [-12 + 21 * x, 4 + 21 * z], count: i * 10 };
    const p = decodeApartment({
      balconies: 0,
      bayWindows: 0,
      loggias: 0,
      modern: (i % 3) / 2,
      glazing: (i % 7) / 6,
      curtainWall: (i % 5) / 4,
      rhythm: (i % 11) / 10,
      wallThickness: 0.18 + 0.3 * (i % 2),
    });
    const d = build(p, edge, i % 3, 41 * i);
    expect(d.shapes.every((s) => types.has(s.type))).toBe(true);
    const walls = d.shapes.filter((s) =>
      ["ExteriorWall", "WallPier", "Spandrel", "Lintel"].includes(s.type),
    );
    const panes = d.shapes.filter((s) => s.type === "WindowPane");
    expect(panes.length).toBeGreaterThan(0);
    // Dot with the observed unit tangent independently of the provider's local frame.
    const station = (s: Shape) => (s.center[0] + 12) * x + (s.center[2] - 4) * z;
    for (const pane of panes) {
      for (const box of walls) {
        if (
          Math.abs(station(box) - station(pane)) < (box.size[0] + pane.size[0]) / 2 - 1e-7 &&
          Math.abs(box.center[1] - pane.center[1]) < (box.size[1] + pane.size[1]) / 2 - 1e-7
        )
          throw new Error("Opaque backing at " + pane.id + " on rotation " + String(i));
      }
      for (const u of edge.contacts ?? []) {
        if (Math.abs(station(pane) - u) < (pane.size[0] + p.partitionThickness) / 2)
          throw new Error("Partition in window " + pane.id);
      }
    }
  }
});

it("fits open and enclosed decks, loggias and three-sided oriels to the same oblique wall", () => {
  const edge: FacadeEdge = {
    a: [0, 0],
    b: [12, 9],
    floor: 1,
    id: "w1.f1.e0",
    parent: "w1.f1",
    blocked: [
      [15, 10],
      [12, 14],
    ],
  };
  const common = {
    interior: true,
    glazing: 1,
    balconies: 0,
    bayWindows: 0,
    loggias: 0,
    balconyGlass: 0,
  };
  const open = build({ ...common, balconies: 1 }, edge);
  expect(open.shapes.some((s) => s.type === "Deck")).toBe(true);
  expect(open.shapes.some((s) => s.type === "BalconyDoor")).toBe(true);
  expect(open.shapes.some((s) => s.type === "BalconyScreen")).toBe(false);
  const glazed = build({ ...common, balconies: 1, balconyGlass: 1 }, edge);
  expect(glazed.shapes.some((s) => s.type === "BalconyScreen")).toBe(true);
  for (const p of [
    { ...common, bayWindows: 1 },
    { ...common, loggias: 1 },
  ]) {
    const near = build(p, edge),
      ids = new Set(near.shapes.map(slot));
    const glass = near.shapes.filter((s) => s.finish === "glass");
    expect(glass.length).toBeGreaterThan(1);
    // AB is a 3:4:5 triangle. Dot products recover the independent station and
    // depth of every member, even when the oriel's returns have their own yaw.
    for (const s of glass) expect(0.8 * s.center[0] + 0.6 * s.center[2]).toBeLessThan(10);
    for (const level of [1, 2]) {
      const d = build(p, edge, level);
      expect(d.shapes.every((s) => ids.has(slot(s)))).toBe(true);
      expect(d.shapes.filter((s) => s.options.solid)).toEqual(
        near.shapes.filter((s) => s.options.solid),
      );
    }
    if (p.bayWindows) {
      expect(glass.some((s) => Math.abs((s.options.rotateY ?? 0) + Math.atan2(9, 12)) > 0.1)).toBe(
        true,
      );
      expect(near.shapes.some((s) => s.type === "BayApron" && s.points)).toBe(true);
    } else {
      expect([...near.groups.values()].some((g) => g.type === "Loggia")).toBe(true);
      expect(near.shapes.some((s) => s.type === "BalconyScreen")).toBe(true);
    }
  }
});

it("composes arcades, Gothic tracery and lit fins without a style switch", () => {
  const controls = {
    gothic: 0.72,
    roman: 0.81,
    industrial: 0.42,
    scifi: 0.86,
    ornament: 1,
    fins: 1,
    bands: 0.95,
    lighting: 1,
    balconies: 0,
    bayWindows: 0,
    loggias: 0,
  };
  const levels = [0, 1, 2].map((n) => build(controls, front, n));
  const near = build(controls);
  const types = new Set(near.shapes.map((s) => s.type));
  for (const t of ["WindowPediment", "Tracery", "Keystone", "LightStrip", "SunFin"])
    expect(types.has(t)).toBe(true);
  const ids = new Set(near.shapes.map(slot));
  let previous = Infinity;
  for (const d of levels) {
    expect(d.shapes.every((s) => ids.has(slot(s)))).toBe(true);
    expect(d.shapes.length).toBeLessThan(previous);
    previous = d.shapes.length;
  }
  const bare = build({ ...controls, ornament: 0 });
  expect(bare.shapes.some((s) => s.type === "WindowPediment")).toBe(false);
  expect(bare.shapes.some((s) => s.type === "SunFin")).toBe(true);
  expect(build({ ...controls, shutters: 1 }).shapes.some((s) => s.type === "Shutter")).toBe(true);
});

it("retains deep primary ribs on a hundred-storey curtain at every level", () => {
  const controls = {
    floors: 100,
    interior: false,
    modern: 1,
    curtainWall: 1,
    fins: 1,
    balconies: 0,
    loggias: 0,
    bayWindows: 0,
  };
  const edge: FacadeEdge = {
    id: "w0.f99.e0",
    parent: "w0.f99",
    floor: 99,
    a: [0, 0],
    b: [21, 0],
    count: 2300,
  };
  const near = build(controls, edge);
  const ids = new Set(near.shapes.map(slot));
  for (const level of [0, 1, 2]) {
    const d = build(controls, edge, level);
    expect(d.shapes.every((s) => ids.has(slot(s)))).toBe(true);
    expect(
      d.shapes.filter((s) => s.type === "WindowFrame" && (s.size[2] > 0.2 || s.points)).length,
    ).toBeGreaterThan(2);
    expect(d.shapes.every((s) => s.center[1] > 300)).toBe(true);
  }
});

it("keeps a full-height lens and open glazing in the simplified skin", () => {
  const edge: FacadeEdge = {
    a: [0, 0],
    b: [21, 0],
    floor: 2,
    parent: "wing.f2",
    id: "wing.f2.e0",
    count: 410,
  };
  const p = decodeApartment({
    fins: 1,
    lighting: 1,
    modern: 1,
    interior: false,
    balconies: 0,
    loggias: 0,
    bayWindows: 0,
  });
  const near = build(p, edge);
  const far = build(p, edge, 2);
  expect(near.shapes.filter((s) => s.type === "WindowPane").length).toBeGreaterThan(4);
  const strips = near.shapes.filter((s) => s.type === "LightStrip");
  expect(strips.length).toBeGreaterThan(1);
  for (const s of strips) expect(s.size[1]).toBe(p.storeyHeight);
  const panes = far.shapes.filter((s) => s.type === "WindowPane");
  const walls = far.shapes.filter((s) => s.type === "ExteriorWall");
  expect(panes.length).toBeGreaterThan(4);
  for (const glass of panes) {
    expect(glass.points).toHaveLength(4);
    expect(glass.outward?.[2]).toBe(1);
    // Read projected extents of actual faces. Replacing the cut wall by a single
    // broad polygon must fail even when the window ID and picture remain present.
    for (const wall of walls) {
      const points = wall.points ?? [];
      const x = points.map((p) => p[0]),
        y = points.map((p) => p[1]);
      expect(
        glass.center[0] > Math.min(...x) &&
          glass.center[0] < Math.max(...x) &&
          glass.center[1] > Math.min(...y) &&
          glass.center[1] < Math.max(...y),
      ).toBe(false);
    }
  }
});
