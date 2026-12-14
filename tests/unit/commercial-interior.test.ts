import { describe, expect, it } from "vitest";
import type { Point } from "@scenurgy/buildings-pack/apartments/massing";
import { decodeCommercial, type Commercial } from "@scenurgy/buildings-pack/commercial/parameters";
import {
  deck,
  floorPlan,
  interior,
  interiorTypes,
  slab,
} from "@scenurgy/buildings-pack/commercial/interior";
import { hull, type Bearing } from "@scenurgy/buildings-pack/apartments/slab";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { towers } from "@scenurgy/buildings-pack/commercial/massing";

// Hand-authored limiting envelope independent of the production massing pass.
const minimum = [
  [-11, 9],
  [11, 9],
  [11, -9],
  [-11, -9],
] as const;

/** @param ring - Convex test shell.
 * @param station - Candidate contact in XZ metres.
 * @returns True on a finite side, including endpoints. A cross product checks
 * collinearity and the dot product rejects points on the line extension. */
function touches(ring: readonly Point[], [x, z]: Point): boolean {
  return ring.some(([a, b], i) => {
    const [c, d] = ring.at(i - 1) ?? [NaN, NaN];
    return (
      Math.abs((c - a) * (z - b) - (d - b) * (x - a)) < 1e-7 &&
      (x - a) * (x - c) + (z - b) * (z - d) < 1e-7
    );
  });
}

describe("commercial floor reservations", () => {
  it("separates use defaults, explicit plans and a truly unoccupied section", () => {
    for (const [purpose, ground, above] of [
      ["exhibition", 0, 0],
      ["shop", 1, 1],
      ["office", 2, 2],
      ["hotel", 0, 4],
      ["laboratory", 4, 4],
    ] as const) {
      const p = decodeCommercial({ purpose });
      expect(floorPlan(p, 0, minimum).banks).toHaveLength(ground);
      expect(floorPlan(p, 1, minimum).banks).toHaveLength(above);
      const open = floorPlan({ ...p, plan: "open" }, 1, minimum);
      expect(open.banks).toHaveLength(0);
      expect(open.holes).toHaveLength(2);
      expect(floorPlan({ ...p, interior: false, atrium: true }, 1, [])).toEqual({
        level: 1,
        holes: [],
        banks: [],
        stops: [],
      });
    }
    const shed = decodeCommercial({ floors: 1, atrium: true });
    expect(floorPlan(shed, 0, minimum)).not.toHaveProperty("stair");
    expect(floorPlan(shed, 0, minimum)).not.toHaveProperty("lift");
    expect(floorPlan(shed, 0, minimum)).not.toHaveProperty("atrium");
    expect(() => floorPlan(shed, 0, minimum, { width: 21, depth: 18 })).toThrow(/area/);
    expect(() =>
      floorPlan(shed, 0, [
        [-11, 3],
        [11, 3],
        [11, -3],
        [-11, -3],
      ]),
    ).toThrow(/frontage/);
  });

  it("reserves a fixed court between independent shafts and finds the moving walls", () => {
    for (const stairSide of ["left", "right"]) {
      const p = decodeCommercial({
        stairSide,
        purpose: "hotel",
        floors: 5,
        width: 68,
        depth: 32,
        footprint: "lens",
        twist: -144,
        driftX: 11,
        driftZ: -9,
        taper: 0.5,
        hallWidth: 4.8,
        stairWidth: 1.55,
        partitionThickness: 0.18,
        openingWidth: 1.7,
        roomsPerWing: 3,
        roomBias: -1,
        storeyHeight: 5,
        atrium: true,
        atriumSize: 1,
      });
      const ground = floorPlan(p, 0, minimum);
      expect(ground.holes).toHaveLength(0);
      expect(ground.atrium).toEqual({ x0: -3, x1: 3, z0: -7.5, z1: -2.6 });
      const upper = floorPlan(p, 1, [...minimum].reverse());
      expect(upper.holes).toEqual([ground.stair, ground.lift, ground.atrium]);
      expect(upper.banks.flatMap((bank) => bank.rooms)).toHaveLength(12);
      const [tower] = towers(p);
      if (!tower) throw Error("Missing deformed tower");
      const reference = floorPlan(p, 0, minimum, tower.core);
      for (const [i, ring] of tower.rings.entries()) {
        const level = floorPlan(p, i, ring, tower.core);
        if (!i) continue;
        expect(level.holes).toEqual([reference.stair, reference.lift, reference.atrium]);
        expect(level.stops).toHaveLength(16);
        expect(level.stops.every((s) => touches(ring, s))).toBe(true);
        const sorted = level.holes.slice().sort((a, b) => a.x0 - b.x0);
        for (const [j, hole] of sorted.entries()) {
          expect(hole.z1).toBeLessThan(-p.hallWidth / 2);
          if (j) expect(hole.x0 - (sorted[j - 1]?.x1 ?? Infinity)).toBeGreaterThan(1.2);
        }
      }
    }
  });

  it("spends spare length and width on the atrium without moving the crossing", () => {
    const ring = minimum.map(([x, z]): Point => [x * 2, z * 2]);
    const size = { width: 44, depth: 36 };
    const p = decodeCommercial({ atrium: true, elevator: false, plan: "suites" });
    const small = floorPlan({ ...p, atriumSize: 0 }, 1, ring, size);
    const large = floorPlan({ ...p, atriumSize: 1 }, 1, ring, size);
    expect(large.holes).toHaveLength(2);
    expect(small.atrium).toEqual({ x0: -1.25, x1: 1.25, z0: -4.5, z1: -2 });
    expect(large.atrium).toEqual({ x0: -14, x1: 14, z0: -16.5, z1: -2 });
    expect(large.banks.filter((b) => b.direction === 1)).toEqual(
      small.banks.filter((b) => b.direction === 1),
    );
  });
});

// A 600 mm wide and 1.8 m high walker. For each tread, allow an additional
// 400 mm of vertical clearance while straddling two rises. Double-precision
// arithmetic at coincident edges needs far less than a micrometre here.
const radius = 0.3;
const eps = 1e-7;
const close = (a: number, b: number) => Math.abs(a - b) < eps;

/** @param p - Resolved single-tower geometry.
 * @param seed - Local variation key.
 * @returns Near solids, including actual bearing strips of the floor sweep.
 * The harness keeps only contact for slabs and includes visible finishes for
 * everything else. No reservation data is passed on to the traversal test. */
function occupied(p: Commercial, seed: number): Draft {
  const [tower] = towers(p);
  if (!tower) throw Error("Missing test tower");
  const d = new Draft(0, seed);
  for (const [i, ring] of tower.rings.entries()) {
    const id = "f" + String(i);
    const plan = floorPlan(p, i, ring, tower.core);
    d.group(id, "Storey", [0, i * p.storeyHeight, 0]);
    interior(d, p, id, plan);
    const bearings: Bearing[] = [];
    const plates = new Draft(0);
    const before = tower.rings[i - 1] ?? ring;
    slab(plates, p, id, i, hull([...before, ...ring]), plan.holes, bearings);
    if (i === p.floors - 1)
      slab(plates, p, "roof", p.floors, ring, plan.atrium ? [plan.atrium] : [], bearings);
    d.shapes.push(...plates.shapes.filter((s) => s.options.solid));
    for (const stock of bearings)
      d.box(stock.id, "FloorSlab", "floor", stock.center, stock.size, { solid: true });
  }
  return d;
}

/** @param s - Local interior stock. Floors, walls, guards and steps are exact
 * rectangles. Stair handrails and panels are the only inclined pieces.
 * @returns Axis projections of the actual contact box. Overestimating the
 * sloping guard bounds makes the clearance check conservative. */
function bounds(s: Shape) {
  if (s.points || s.options.rotateX) throw Error("Unexpected interior geometry");
  const [x, y, z] = s.center;
  const [a, b, c] = s.size;
  const pitch = s.options.rotateZ ?? 0;
  const yaw = s.options.rotateY ?? 0;
  const run = Math.abs(a * Math.cos(pitch)) + Math.abs(b * Math.sin(pitch));
  const dx = (Math.abs(run * Math.cos(yaw)) + Math.abs(c * Math.sin(yaw))) / 2;
  const dy = (Math.abs(a * Math.sin(pitch)) + Math.abs(b * Math.cos(pitch))) / 2;
  const dz = (Math.abs(run * Math.sin(yaw)) + Math.abs(c * Math.cos(yaw))) / 2;
  return { s, x, z, x0: x - dx, x1: x + dx, y0: y - dy, y1: y + dy, z0: z - dz, z1: z + dz };
}

/**
 * @param d - As-built or deliberately obstructed contact set.
 * @param p - Public dimensions only. All turns, landings and openings
 * come from measured stock or the actual room and hallway poses.
 * @throws On a gap, exposed shaft, unsupported route or obstruction.
 */
function traverse(d: Draft, p: Commercial): void {
  const stock = d.shapes.map(bounds);
  const groups = [...d.groups.values()];
  const plates = stock.filter(({ s }) => s.type === "FloorSlab" && s.options.solid);
  const steps = stock
    .filter(({ s }) => s.type === "StairTread" || s.type === "StairLanding")
    .sort((a, b) => a.y1 - b.y1);

  /** @param x0 - West. @param x1 - East. @param z0 - Rear. @param z1 - Front.
   * @param y - Support height. @param height - Unoccupied vertical clearance. */
  function clear(x0: number, x1: number, z0: number, z1: number, y: number, height: number) {
    for (const b of stock)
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

  /** @param x0 - West. @param x1 - East. @param z0 - Rear. @param z1 - Front.
   * @param y - Elevation. Disjoint floor strips must supply the full foot area.
   * @param height - Specified clearance or normal walker height. */
  function walk(x0: number, x1: number, z0: number, z1: number, y: number, height = 1.8) {
    clear(x0, x1, z0, z1, y, height);
    let area = 0;
    for (const b of plates)
      if (close(b.y1, y))
        area +=
          Math.max(0, Math.min(b.x1, x1) - Math.max(b.x0, x0)) *
          Math.max(0, Math.min(b.z1, z1) - Math.max(b.z0, z0));
    if (!close(area, (x1 - x0) * (z1 - z0))) throw Error("Missing floor contact");
  }

  for (const room of groups.filter((g) => g.type === "Room")) {
    const aisle = d.groups.get(room.parent);
    if (aisle?.type !== "Hallway") throw Error("Missing room approach");
    const [inside, y, z] = room.position;
    const x = aisle.position[0];
    const half = p.openingWidth / 2;
    walk(x - radius, x + radius, Math.min(0, z) - radius, Math.max(0, z) + radius, y);
    walk(Math.min(x, inside) - radius, Math.max(x, inside) + radius, z - half, z + half, y, 2.1);
  }
  for (let i = 0; i < p.floors; i++) {
    const y = i * p.storeyHeight,
      upper = y + p.storeyHeight;
    // Both side links and the street approach retain the full advertised
    // public widths and an unobstructed 2.25 m high threshold.
    walk(-11, 11, -p.hallWidth / 2, p.hallWidth / 2, y, 2.25);
    walk(-p.hallWidth / 2, p.hallWidth / 2, 0, 9, y, 2.25);
    const runs = steps.filter((b) => b.y1 > y + eps && b.y1 < upper - eps);
    if (i === p.floors - 1) {
      if (runs.length) throw Error("Stairs above last occupied level");
      continue;
    }
    const landing = runs.find((b) => b.s.type === "StairLanding");
    const low = runs[0],
      high = runs.at(-1);
    if (!low || !high || !landing || !close(low.z1, high.z1)) throw Error("Disconnected flight");
    // Each run connects the lobby to the same half landing, with the
    // return lane supplying the last rise onto the upper floor.
    walk(low.x - radius, low.x + radius, low.z1, 0, y);
    walk(high.x - radius, high.x + radius, high.z1, 0, upper);
    let z = low.z1,
      elevation = y;
    for (const step of runs) {
      const rise = step.y1 - elevation;
      if (
        !step.s.options.solid ||
        step.s.finish !== p.stairFinish ||
        rise < 0.15 - eps ||
        rise > 0.19 + eps ||
        step.y0 > elevation + eps
      )
        throw Error("Missing or unusable rise");
      if (step === landing) {
        const left = Math.min(low.x, high.x) - radius,
          right = Math.max(low.x, high.x) + radius;
        if (
          !close(z, step.z1) ||
          step.z1 - step.z0 < 2 * radius ||
          left < step.x0 ||
          right > step.x1
        )
          throw Error("Unsupported turn");
        clear(left, right, step.z0, step.z1, step.y1, 2.2);
      } else {
        const out = step.y1 < landing.y1;
        if (
          !close(z, out ? step.z1 : step.z0) ||
          !close(step.x, out ? low.x : high.x) ||
          !close(step.x1 - step.x0, p.stairWidth) ||
          step.z1 - step.z0 < 0.25 ||
          step.z1 - step.z0 > 0.32
        )
          throw Error("Missing horizontal contact");
        z = out ? step.z0 : step.z1;
        clear(step.x - radius, step.x + radius, step.z0, step.z1, step.y1, 2.2);
      }
      elevation = step.y1;
    }
    if (upper - elevation < 0.15 - eps || upper - elevation > 0.19 + eps)
      throw Error("Missing final riser");
  }

  const shafts = groups.filter((g) => g.type === "ElevatorShaft");
  if (shafts.length !== (p.elevator && p.floors > 1 ? p.floors : 0)) throw Error("Lift count");
  for (const {
    position: [x, y, z],
  } of shafts) {
    clear(x - 0.8, x + 0.8, z - 0.8, z + 0.8, 0, p.floors * p.storeyHeight - deck);
    const [west, east] = stock
      .filter((b) => b.s.type === "ElevatorDoor" && b.s.options.solid && close(b.y0, y))
      .sort((a, b) => a.x - b.x);
    if (
      !west ||
      !east ||
      !close(west.x1, east.x0) ||
      !close(west.x1, x) ||
      west.y1 - y < 2 ||
      east.y1 - y < 2
    )
      throw Error("Exposed shaft");
    walk(x - radius, x + radius, east.z1 + 0.02, 0, y);
  }
  const curbs = stock.filter((b) => b.s.type === "GuardBase");
  if (curbs.length !== (p.atrium ? 4 * (p.floors - 1) : 0)) throw Error("Incomplete guarding");
  if (curbs.length) {
    // Recover the actual opening from the inside faces of its ground-facing
    // curbs. A solid inserted anywhere into the court must interrupt this sweep.
    const x0 = Math.min(...curbs.map((b) => b.x1)),
      x1 = Math.max(...curbs.map((b) => b.x0));
    const z0 = Math.min(...curbs.map((b) => b.z1)),
      z1 = Math.max(...curbs.map((b) => b.z0));
    if (x1 - x0 < 2.5 - eps || z1 - z0 < 2.5 - eps) throw Error("Narrow court");
    walk(x0, x1, z0, z1, 0, p.floors * p.storeyHeight);
    for (let i = 1; i < p.floors; i++) {
      const h = i * p.storeyHeight;
      // Complete a circuit around the open void, including its rear bypass.
      for (const at of [x0 - 0.65, x1 + 0.65]) walk(at - radius, at + radius, z0 - 0.95, 0, h);
      walk(x0 - 0.95, x1 + 0.95, z0 - 0.95, z0 - 0.35, h);
    }
  }
}

describe("commercial circulation against emitted solids", () => {
  it("supports the public routes, rooms and stair turn in 100 varied buildings", () => {
    for (let i = 0; i < 100; i++) {
      const p = decodeCommercial({
        floors: 1 + (i % 4),
        width: 22 + (i % 49),
        depth: 18 + (i % 39),
        footprint: ["rectangle", "oval", "lens", "soft", "chamfer", "polygon"][i % 6],
        twist: ((53 * i) % 450) - 225,
        taper: ((29 * i) % 130) / 100 - 0.65,
        driftX: (i % 41) - 20,
        driftZ: 20 - (i % 40),
        stairWidth: 1.1 + ((i * 7) % 45) / 100,
        stairSide: i % 3 ? "right" : "left",
        stairFinish: ["stone", "wood", "tile"][i % 3],
        plan: ["suites", "paired", "arcade", "open", "mixed"][i % 5],
        roomsPerWing: 1 + (Math.floor(i / 3) % 3),
        openingWidth: 0.9 + ((13 * i) % 80) / 100,
        roomBias: ((i * 37) % 201) / 100 - 1,
        hallWidth: 3.6 + ((19 * i) % 120) / 100,
        storeyHeight: 3.2 + ((i * 17) % 180) / 100,
        partitionThickness: 0.1 + (i % 8) / 100,
        atrium: i % 7 !== 0,
        atriumSize: ((i * 23) % 101) / 100,
        elevator: i % 3 !== 0,
      });
      traverse(occupied(p, i), p);
    }
  });

  it("measures twelve open rooms per floor on the minimum plan at maximum widths", () => {
    const p = decodeCommercial({
      width: 22,
      depth: 18,
      floors: 3,
      plan: "suites",
      roomsPerWing: 3,
      stairWidth: 1.55,
      stairSide: "right",
      storeyHeight: 5,
      openingWidth: 1.7,
      hallWidth: 4.8,
      partitionThickness: 0.18,
      atrium: true,
      atriumSize: 1,
      roomBias: 1,
    });
    const full = occupied(p, 711);
    traverse(full, p);
    expect([...full.groups.values()].filter((g) => g.type === "Room")).toHaveLength(36);
    const stock = full.shapes.filter((s) => s.type !== "FloorSlab");
    const names = new Set<string>(interiorTypes);
    expect(
      stock.every(
        (s) => names.has(s.type) && s.options.parent && full.groups.has(s.options.parent),
      ),
    ).toBe(true);
    expect(new Set(stock.map((s) => s.id)).size).toBe(stock.length);
    expect(stock.length).toBeLessThan(150 * p.floors);
    expect(occupied(p, 711).shapes).toEqual(full.shapes);
    const alternate = occupied(p, 20);
    expect(alternate.shapes.map((s) => s.finish)).not.toEqual(full.shapes.map((s) => s.finish));
    expect(alternate.shapes.map((s) => s.center)).toEqual(full.shapes.map((s) => s.center));
    expect(
      occupied({ ...p, technology: 1 }, 711).shapes.filter(
        (s) => s.type === "Balustrade" && s.finish === "glass",
      ),
    ).toHaveLength(8);
  });

  it("leaves no distant or disabled interior stock", () => {
    for (const level of [0, 1, 2]) {
      const d = new Draft(level);
      const p = decodeCommercial({ atrium: true, interior: level !== 0 });
      interior(d, p, "f1", floorPlan(p, 1, minimum));
      expect(d.shapes).toHaveLength(0);
      expect(d.groups.size).toBe(0);
    }
  });

  it("detects a blocked doorway, shaft, stair or court and a missing step or deck", () => {
    const p = decodeCommercial({ floors: 3, atrium: true });
    const d = occupied(p, 401);
    for (const type of ["DoorLintel", "ElevatorShaft", "StairLanding", "Atrium"]) {
      const point =
        [...d.groups.values()].find((g) => g.type === type)?.position ??
        d.shapes.find((s) => s.type === type && s.id.includes(".room"))?.center ??
        d.shapes.find((s) => s.type === type)?.center;
      if (!point) throw Error("Missing obstruction target");
      const [x, y, z] = point;
      d.box(
        "plug",
        "Partition",
        "plaster",
        [x, type === "StairLanding" ? y + 0.4 : 1, z],
        [2, 0.25, 1],
        { solid: true },
      );
      expect(() => {
        traverse(d, p);
      }).toThrow("Blocked by plug");
      d.shapes.pop();
    }
    for (const type of ["StairTread", "FloorSlab"]) {
      const broken = occupied(p, 401);
      broken.shapes.splice(
        broken.shapes.findIndex((s) => s.type === type),
        1,
      );
      expect(() => {
        traverse(broken, p);
      }).toThrow(type === "StairTread" ? "Disconnected flight" : "Missing floor contact");
    }
  });
});
