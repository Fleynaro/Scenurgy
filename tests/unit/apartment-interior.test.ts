import { describe, expect, it } from "vitest";
import { outlines, type Point } from "@scenurgy/buildings-pack/apartments/massing";
import { slab, type Bearing } from "@scenurgy/buildings-pack/apartments/slab";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import {
  deck,
  floorPlan,
  interior,
  interiorTypes,
} from "@scenurgy/buildings-pack/apartments/interior";
import {
  decodeApartment,
  defaults,
  type Apartment,
} from "@scenurgy/buildings-pack/apartments/parameters";

// Independent inner perimeter samples. The chamfers lie outside the smallest supported core.
const minimum = [
  [-8.5, -6.5],
  [8.5, -6.5],
  [8.5, 6.5],
  [-8.5, 6.5],
] as const;
const chamfer = [
  [-13, -5],
  [-8, -10],
  [8, -10],
  [12, -6],
  [12, 6],
  [8, 10],
  [-8, 10],
  [-13, 5],
] as const;

describe("apartment floor reservations", () => {
  it("keeps voids vertical, fits the narrowest room openings and projects onto the actual shell", () => {
    for (const side of ["left", "right"]) {
      for (const apartmentsPerFloor of [2, 3, 4]) {
        const p = decodeApartment({
          apartmentsPerFloor,
          stairSide: side,
          doorWidth: 1.85,
          storeyHeight: 4,
          stairWidth: 1.35,
          hallWidth: 2.2,
          roomsPerApartment: 3,
          openingWidth: 1.2,
          partitionThickness: 0.18,
          roomBias: side === "left" ? 1 : -1,
        });
        const base = floorPlan(p, 0, minimum);
        expect(base.holes).toHaveLength(0);
        for (const shape of [minimum, [...chamfer].reverse()]) {
          const next = floorPlan(p, 1, shape);
          expect(next.holes).toEqual([base.stair, base.lift]);
          expect(next.units).toHaveLength(apartmentsPerFloor);
          for (const u of next.units) {
            expect(u.rooms).toHaveLength(3);
            for (const room of u.rooms)
              expect(room.front - room.back).toBeGreaterThan(p.openingWidth + 0.1);
          }
          for (const [x, z] of next.stops) {
            // Collinear with a finite edge, including the endpoints. This test uses
            // cross and dot products and never calls the layout's ray intersection.
            expect(
              shape.some(([a, b], i) => {
                const [c, d] = shape.at(i - 1) ?? [NaN, NaN];
                return (
                  Math.abs((x - a) * (d - b) - (z - b) * (c - a)) < 1e-8 &&
                  (x - a) * (x - c) + (z - b) * (z - d) < 1e-8
                );
              }),
            ).toBe(true);
          }
        }
      }
    }
  });
  it("releases absent shafts and refuses an unusable interior", () => {
    const noLift = decodeApartment({ elevator: false });
    expect(floorPlan(noLift, 1, minimum).holes).toHaveLength(1);
    const off = decodeApartment({ interior: false });
    expect(floorPlan(off, 1, minimum)).toEqual({ level: 1, holes: [], stops: [], units: [] });
    expect(() =>
      floorPlan(defaults, 0, [
        [-9, -2],
        [9, -2],
        [9, 2],
        [-9, 2],
      ]),
    ).toThrow(/Insufficient/);
  });
});

// The reference walker is 600 mm wide and 1.8 m tall. A tenth of a micrometre
// covers arithmetic at coincident faces without concealing construction gaps.
const radius = 0.3;
const eps = 1e-7;
const near = (a: number, b: number) => Math.abs(a - b) < eps;

/** @param p - Admitted local recipe. @param seed - Independent variation key.
 * @param rings - Optional clockwise inner polygons for a varying building.
 * @returns Emitted stock and the real slab collider strips. Render-only faces stay
 * outside the probe because the test checks static contact, including the stair void. */
function build(p: Apartment, seed = 71, rings?: readonly (readonly Point[])[]): Draft {
  const d = new Draft(0, seed);
  for (let i = 0; i <= p.floors; i++) {
    const parent = "f" + String(i);
    const ring = rings?.[Math.min(i, p.floors - 1)] ?? [...minimum].reverse();
    const plan = floorPlan(p, i, ring);
    const y = i * p.storeyHeight;
    d.group(parent, "Storey", [0, y, 0]);
    if (i < p.floors) interior(d, p, parent, plan);
    const bearings: Bearing[] = [];
    const plates = new Draft(0);
    slab(plates, p, parent, i, ring, i < p.floors ? plan.holes : [], bearings);
    d.shapes.push(...plates.shapes.filter((s) => s.options.solid));
    for (const b of bearings)
      d.box(b.id, "FloorSlab", "floor", b.center, b.size, { parent, solid: true });
  }
  return d;
}

/** @param s - Actual stock with local slope then yaw.
 * @returns Conservative box by projecting the rotated basis onto the three world axes.
 * Only rails are inclined. All tested support surfaces are exact rectangles. */
function box(s: Shape) {
  if (s.options.rotateX || s.points) throw Error("Unexpected interior shape");
  const [x, y, z] = s.center;
  const [a, b, c] = s.size;
  const pitch = s.options.rotateZ ?? 0;
  const yaw = s.options.rotateY ?? 0;
  const run = Math.abs(a * Math.cos(pitch)) + Math.abs(b * Math.sin(pitch));
  const dx = (Math.abs(run * Math.cos(yaw)) + Math.abs(c * Math.sin(yaw))) / 2;
  const dy = (Math.abs(a * Math.sin(pitch)) + Math.abs(b * Math.cos(pitch))) / 2;
  const dz = (Math.abs(run * Math.sin(yaw)) + Math.abs(c * Math.cos(yaw))) / 2;
  return { s, x, y, z, x0: x - dx, x1: x + dx, y0: y - dy, y1: y + dy, z0: z - dz, z1: z + dz };
}

/**
 * @param d - Complete draft, possibly damaged. No layout data enters this pass.
 * @param p - Public count, opening width, material and height promises.
 * @throws For a blocked route, unsupported foot strip or broken vertical connection.
 */
function traverse(d: Draft, p: Apartment) {
  const pieces = d.shapes.map(box);
  const floors = pieces.filter((b) => b.s.type === "FloorSlab" && b.s.options.solid);
  const steps = pieces
    .filter((b) => b.s.type === "StairTread" || b.s.type === "StairLanding")
    .sort((a, b) => a.y1 - b.y1);
  const groups = [...d.groups.entries()];

  /** Reject any obstacle in the full swept prism, including decorative details.
   * @param x0 - West. @param x1 - East. @param z0 - Rear. @param z1 - Front.
   * @param y - Support elevation. @param height - Body or shaft clearance. */
  function clear(x0: number, x1: number, z0: number, z1: number, y: number, height = 1.8): void {
    for (const b of pieces)
      if (
        b.x0 < x1 - eps &&
        b.x1 > x0 + eps &&
        b.z0 < z1 - eps &&
        b.z1 > z0 + eps &&
        b.y0 < y + height - eps &&
        b.y1 > y + eps
      )
        throw Error("Blocked by " + b.s.id);
  }

  /** Independent area check against the disjoint supporting plates of one floor.
   * @param x0 - West. @param x1 - East. @param z0 - Rear. @param z1 - Front.
   * @param y - Walking surface. */
  function walk(x0: number, x1: number, z0: number, z1: number, y: number): void {
    clear(x0, x1, z0, z1, y);
    let area = 0;
    for (const b of floors)
      if (near(b.y1, y))
        area +=
          Math.max(0, Math.min(x1, b.x1) - Math.max(x0, b.x0)) *
          Math.max(0, Math.min(z1, b.z1) - Math.max(z0, b.z0));
    if (!near(area, (x1 - x0) * (z1 - z0))) throw Error("Missing floor support");
  }
  for (let i = 0; i < p.floors; i++) {
    const y = i * p.storeyHeight;
    const upper = y + p.storeyHeight;
    const flats = groups.filter(([, g]) => g.type === "ApartmentUnit" && near(g.position[1], y));
    if (flats.length !== p.apartmentsPerFloor) throw Error("Missing flat");
    // Sweep the complete front entrance width and the public longitudinal corridor.
    walk(-p.hallWidth / 2, p.hallWidth / 2, -6.5, 6.5, y);
    if (i === 0) walk(-p.doorWidth / 2, p.doorWidth / 2, 0, 6.5, y);
    for (const [key] of flats) {
      const children = groups.map(([, g]) => g).filter((g) => g.parent === key);
      const hall = children.find((g) => g.type === "Hallway");
      const rooms = children.filter((g) => g.type === "Room");
      if (!hall || rooms.length !== p.roomsPerApartment) throw Error("Missing room or hallway");
      const x = hall.position[0];
      const r = p.openingWidth / 2;
      // The entry lies on the cross lobby or the first run of the private hall.
      walk(Math.min(x, 0) - radius, Math.max(x, 0) + radius, -r, r, y);
      for (const {
        position: [target, , z],
      } of rooms) {
        walk(x - r, x + r, Math.min(z, 0) - radius, Math.max(z, 0) + radius, y);
        walk(Math.min(x, target) - radius, Math.max(x, target) + radius, z - r, z + r, y);
      }
    }
    const flight = steps.filter((s) => s.y1 > y + eps && s.y1 < upper - eps);
    if (i === p.floors - 1) {
      if (flight.length) throw Error("Stair through roof");
      continue;
    }
    const low = flight.at(0);
    const high = flight.at(-1);
    const landing = flight.find((b) => b.s.type === "StairLanding");
    if (!low || !high || !landing || !near(low.z1, high.z1)) throw Error("Missing landing");
    if (low.x < 0 !== (p.stairSide === "left")) throw Error("Wrong stair side");
    for (const [b, at] of [
      [low, y],
      [high, upper],
    ] as const) {
      walk(b.x - radius, b.x + radius, b.z1, radius, at);
      walk(Math.min(0, b.x) - radius, Math.max(0, b.x) + radius, -radius, radius, at);
    }
    let last = y;
    let cursor = low.z1;
    for (const b of flight) {
      const rise = b.y1 - last;
      if (
        rise < 0.15 - eps ||
        rise > 0.19 + eps ||
        b.y0 > last + eps ||
        !b.s.options.solid ||
        b.s.finish !== p.stairFinish
      )
        throw Error("Unusable rise");
      if (b === landing) {
        const left = Math.min(low.x, high.x) - radius,
          right = Math.max(low.x, high.x) + radius;
        if (!near(cursor, b.z1) || b.x0 > left || b.x1 < right || b.z1 - b.z0 < 2 * radius)
          throw Error("Insufficient turn");
        clear(left, right, b.z0, b.z1, b.y1, 2.2);
      } else {
        const out = b.y1 < landing.y1;
        if (
          !near(out ? b.z1 : b.z0, cursor) ||
          !near(b.x, out ? low.x : high.x) ||
          !near(b.x1 - b.x0, p.stairWidth) ||
          b.z1 - b.z0 < 0.25 ||
          b.z1 - b.z0 > 0.32
        )
          throw Error("Broken run");
        cursor = out ? b.z0 : b.z1;
        // Allow two additional rises above the shoulder when straddling short goings.
        clear(b.x - radius, b.x + radius, b.z0, b.z1, b.y1, 2.2);
      }
      last = b.y1;
    }
    if (upper - last < 0.15 - eps || upper - last > 0.19 + eps) throw Error("Missing top rise");
  }
  const shafts = groups.filter(([, g]) => g.type === "ElevatorShaft");
  const doors = pieces.filter((b) => b.s.type === "ElevatorDoor" && b.s.options.solid);
  if (shafts.length !== (p.elevator ? p.floors : 0) || doors.length !== 2 * shafts.length)
    throw Error("Wrong lift inventory");
  for (const [
    ,
    {
      position: [x, y, z],
    },
  ] of shafts) {
    // A central 1.6 m square column must remain empty all the way to the roof slab.
    clear(x - 0.8, x + 0.8, z - 0.8, z + 0.8, 0, p.floors * p.storeyHeight - deck);
    const [a, b] = doors.filter((d) => near(d.y0, y)).sort((a, b) => a.x - b.x);
    if (!a || !b || !near(a.x1, b.x0) || !near(a.x1, x) || a.y1 - y < 2 || b.y1 - y < 2)
      throw Error("Exposed lift opening");
    walk(x - radius, x + radius, Math.max(a.z1, b.z1) + 0.02, radius, y);
  }
}

describe("apartment circulation on emitted stock", () => {
  it("connects all rooms, stair runs and landings in 100 varied buildings", () => {
    for (let i = 0; i < 100; i++) {
      const p = decodeApartment({
        floors: 2 + (i % 4),
        apartmentsPerFloor: 2 + (Math.floor(i / 2) % 3),
        roomsPerApartment: 1 + (Math.floor(i / 5) % 3),
        elevator: i % 7 !== 0,
        stairSide: i % 2 ? "right" : "left",
        stairFinish: ["tile", "stone", "wood"][i % 3],
        stairWidth: 1.05 + ((i * 17) % 31) / 100,
        openingWidth: 0.85 + ((i * 13) % 36) / 100,
        hallWidth: 1.5 + ((i * 19) % 71) / 100,
        doorWidth: 1.1 + ((i * 23) % 76) / 100,
        storeyHeight: 2.8 + ((i * 29) % 121) / 100,
        partitionThickness: 0.1 + ((i * 7) % 9) / 100,
        roomBias: ((i * 37) % 201) / 100 - 1,
      });
      traverse(build(p, i), p);
    }
  });
  it("reaches extreme rooms in a spiralling oval using real slab contact strips", () => {
    const p = decodeApartment({
      footprint: "oval",
      floors: 6,
      width: 31,
      depth: 13,
      twist: 133,
      facets: 5,
      driftX: -2.9,
      driftZ: 2.5,
      taper: 0.4,
      apartmentsPerFloor: 3,
      roomsPerApartment: 3,
      roomBias: -0.7,
      stairSide: "right",
      stairWidth: 1.07,
    });
    traverse(build(p, 701, outlines(p)), p);
  });
  it("protects all four deep flats at the extreme stair and opening widths", () => {
    const p = decodeApartment({
      floors: 7,
      stairWidth: 1.35,
      doorWidth: 1.85,
      openingWidth: 1.2,
      hallWidth: 2.2,
      partitionThickness: 0.18,
      roomsPerApartment: 3,
      roomBias: 1,
      storeyHeight: 4,
    });
    const d = build(p);
    traverse(d, p);
    expect(build(p).shapes).toEqual(d.shapes);
    const stock = d.shapes.filter((s) => s.type !== "FloorSlab");
    const types = new Set<string>(interiorTypes);
    expect(
      stock.every((s) => types.has(s.type) && s.options.parent && d.groups.has(s.options.parent)),
    ).toBe(true);
    expect(new Set(stock.map((s) => s.id)).size).toBe(stock.length);
    expect(stock.length).toBeLessThan(150 * p.floors);
    const altered = build(p, 509);
    expect(altered.shapes.map((s) => s.finish)).not.toEqual(d.shapes.map((s) => s.finish));
    expect(altered.shapes.map((s) => s.center)).toEqual(d.shapes.map((s) => s.center));
  });
  it("omits all interior geometry at a distance or on exterior-only assignments", () => {
    for (const level of [0, 1, 2]) {
      const d = new Draft(level);
      const p = level ? defaults : decodeApartment({ interior: false });
      interior(d, p, "f0", floorPlan(p, 0, minimum));
      expect(d.shapes).toHaveLength(0);
      expect(d.groups.size).toBe(0);
    }
  });
  it("rejects an obstructed door, a sealed well, an absent step and a missing floor", () => {
    const d = build(defaults);
    for (const type of ["DoorLintel", "StairLanding", "ElevatorGuide"]) {
      const b = d.shapes.find((s) => s.type === type);
      if (!b) throw Error("Missing fixture stock");
      const [x, , z] = b.center;
      d.box(
        "plug",
        "Partition",
        "plaster",
        [x, type === "DoorLintel" ? 1 : defaults.storeyHeight - 0.1, z],
        [2, 0.2, 1],
        { solid: true },
      );
      expect(() => {
        traverse(d, defaults);
      }).toThrow("Blocked by plug");
      d.shapes.pop();
    }
    const absent = build(defaults);
    absent.shapes.splice(
      absent.shapes.findIndex((s) => s.type === "StairTread"),
      1,
    );
    expect(() => {
      traverse(absent, defaults);
    }).toThrow();
    const gap = build(defaults);
    gap.shapes.splice(
      gap.shapes.findIndex((s) => s.type === "FloorSlab"),
      1,
    );
    expect(() => {
      traverse(gap, defaults);
    }).toThrow("Missing floor support");
  });
});
