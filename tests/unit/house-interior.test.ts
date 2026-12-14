import { describe, expect, it } from "vitest";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { interior, partitionStops } from "@scenurgy/buildings-pack/houses/interior";
import { decodeHouse, defaults, type House } from "@scenurgy/buildings-pack/houses/parameters";

// An independent profile from the Stage 1 house fixture. The tolerance only absorbs
// arithmetic round-off at shared faces. It cannot conceal a millimetre of missing support.
const radius = 0.3;
const height = 1.8;
const epsilon = 1e-7;

/** @param p - Decoded test recipe. @param level - Render level under test.
 * @returns The same unbatched construction that feeds the provider's colliders and surfaces. */
function build(p: House, level = 0): Draft {
  const d = new Draft(level);
  interior(d, p);
  return d;
}

/**
 * @param s - Measured construction piece. Axis-aligned stock has exact extents.
 * @returns A conservative world-axis obstacle even for sloping rails. Enclose the
 * rotated XY section first, then yaw that box into XZ. No layout helpers are used.
 */
function bounds(s: Shape) {
  if (s.options.rotateX || s.points) throw new Error("Unsupported interior primitive");
  const [x, y, z] = s.center;
  const [a, b, c] = s.size;
  const tilt = s.options.rotateZ ?? 0;
  const yaw = s.options.rotateY ?? 0;
  const run = Math.abs(a * Math.cos(tilt)) + Math.abs(b * Math.sin(tilt));
  const dx = (Math.abs(run * Math.cos(yaw)) + Math.abs(c * Math.sin(yaw))) / 2;
  const dy = (Math.abs(b * Math.cos(tilt)) + Math.abs(a * Math.sin(tilt))) / 2;
  const dz = (Math.abs(run * Math.sin(yaw)) + Math.abs(c * Math.cos(yaw))) / 2;
  return { s, x, z, x0: x - dx, x1: x + dx, y0: y - dy, y1: y + dy, z0: z - dz, z1: z + dz };
}

/**
 * Read only emitted solids and semantic origins. Find the stairs by ascending support elevation,
 * then connect actual horizontal surfaces through the turn and every room aperture. Never use the
 * construction's riser count, corner coordinates, door offsets or partition solver.
 * @param p - Public dimensional promises, not a planned route.
 * @param d - Possibly damaged detailed draft, to ensure the probe can fail.
 * @throws For unsupported travel, blocked headroom, a missing opening or a broken rise.
 */
function traverse(p: House, d: Draft): void {
  const pieces = d.shapes.map(bounds);
  const deck = pieces.filter(({ s }) => s.type === "FloorSlab" && s.options.solid);
  const flights = pieces
    .filter(({ s }) => s.type === "StairTread" || s.type === "StairLanding")
    .sort((a, b) => a.y1 - b.y1);
  const rooms = [...d.groups.values()].filter((g) => g.type === "Room");
  const end = p.depth / 2 - 0.24;
  const near = (a: number, b: number) => Math.abs(a - b) < epsilon;

  /** Check the full prism including visual trim. A walker straddling a narrow tread may
   * already have risen two 200 mm steps when the trailing shoulder leaves the strip.
   * @param x0 - Left limit. @param x1 - Right limit. @param y - Support height.
   * @param z0 - Rear limit. @param z1 - Front limit. @param crown - Extra stepping height. */
  function clear(x0: number, x1: number, y: number, z0: number, z1: number, crown = 0): void {
    for (const b of pieces) {
      if (
        b.y1 > y + epsilon &&
        b.y0 < y + height + crown - epsilon &&
        b.x1 > x0 + epsilon &&
        b.x0 < x1 - epsilon &&
        b.z1 > z0 + epsilon &&
        b.z0 < z1 - epsilon
      )
        throw Error("Obstructed by " + b.s.id);
    }
  }

  /** Require the union of adjacent plates to carry the entire swept strip, including
   * both shoulders. The ground floor itself is supplied by the exterior foundation.
   * @param x0 - Left limit. @param x1 - Right limit. @param y - Walking height.
   * @param z0 - Rear limit. @param z1 - Front limit. */
  function walk(x0: number, x1: number, y: number, z0: number, z1: number): void {
    clear(x0, x1, y, z0, z1);
    if (near(y, p.plinth)) return;
    let cursor = z0;
    for (const b of deck
      .filter((b) => near(b.y1, y) && b.x0 < x0 + epsilon && b.x1 > x1 - epsilon)
      .sort((a, b) => a.z0 - b.z0)) {
      if (b.z0 <= cursor + epsilon) cursor = Math.max(cursor, b.z1);
    }
    if (cursor < z1 - epsilon) throw Error("Unsupported floor");
  }

  for (let i = 0; i < p.floors; i++) {
    const y = p.plinth + i * p.storeyHeight;
    const upper = y + p.storeyHeight;
    walk(-p.hallWidth / 2, p.hallWidth / 2, y, -end, end);
    if (i === 0 || (i === 1 && p.balcony > 0))
      clear(-p.doorWidth / 2, p.doorWidth / 2, y, end - 0.6, end);
    const levelRooms = rooms.filter((r) => near(r.position[1], y));
    if (levelRooms.length !== p.roomsPerFloor) throw Error("Missing rooms");
    for (const {
      position: [x, , z],
    } of levelRooms) {
      walk(Math.min(0, x) - radius, Math.max(0, x) + radius, y, z - radius, z + radius);
      // Check the requested clear opening separately, including both shoulders of the jamb.
      clear(Math.min(0, x), Math.max(0, x), y, z - p.openingWidth / 2, z + p.openingWidth / 2);
    }
    const steps = flights.filter((b) => b.y1 > y + epsilon && b.y1 < upper - epsilon);
    if (i === p.floors - 1) {
      if (steps.length) throw Error("Stairs into roof");
      break;
    }
    const first = steps.at(0);
    const last = steps.at(-1);
    const turn = steps.find((b) => b.s.type === "StairLanding");
    if (!first || !last || !turn || !near(first.z1, last.z1)) throw Error("Missing stair return");
    if (Math.sign(first.x) !== (p.stairSide === "left" ? -1 : 1)) throw Error("Wrong wing");

    // Check both approaches, including a complete square at the change in direction.
    for (const [lane, floor] of [
      [first, y],
      [last, upper],
    ] as const) {
      walk(lane.x - radius, lane.x + radius, floor, lane.z1, lane.z1 + 0.9);
      walk(
        Math.min(0, lane.x) - radius,
        Math.max(0, lane.x) + radius,
        floor,
        lane.z1 + 0.3,
        lane.z1 + 0.9,
      );
    }
    let previous = y;
    let at = first.z1;
    for (const b of steps) {
      const rise = b.y1 - previous;
      if (
        !b.s.options.solid ||
        b.s.finish !== p.stairFinish ||
        rise < 0.15 - epsilon ||
        rise > 0.2 + epsilon ||
        b.y0 > previous + epsilon
      )
        throw Error("Broken rise");
      if (b === turn) {
        const lo = Math.min(first.x, last.x) - radius;
        const hi = Math.max(first.x, last.x) + radius;
        if (!near(b.z1, at) || b.x0 > lo || b.x1 < hi || b.z1 - b.z0 < 2 * radius)
          throw Error("Broken landing");
        clear(lo, hi, b.y1, b.z0, b.z1, 0.4);
      } else {
        const outbound = b.y1 < turn.y1;
        if (
          !near(outbound ? b.z1 : b.z0, at) ||
          !near(b.x, outbound ? first.x : last.x) ||
          b.x1 - b.x0 < 2 * radius ||
          b.z1 - b.z0 < 0.25 ||
          b.z1 - b.z0 > 0.32
        )
          throw Error("Broken flight");
        at = outbound ? b.z0 : b.z1;
        clear(b.x - radius, b.x + radius, b.y1, b.z0, b.z1, 0.4);
      }
      previous = b.y1;
    }
    if (upper - previous < 0.15 - epsilon || upper - previous > 0.2 + epsilon)
      throw Error("Missing final rise");
  }
}

describe("empty residential circulation", () => {
  it("reaches every room and storey in 100 distinct full-size builds", () => {
    for (let i = 0; i < 100; i++) {
      // Coprime strides separate side, height, room spacing, aperture and floor count.
      const p = decodeHouse({
        width: 9 + ((i * 41) % 111) / 10,
        depth: 9 + ((i * 19) % 91) / 10,
        floors: 1 + (i % 8),
        roomsPerFloor: 1 + (Math.floor(i / 2) % 6),
        stairSide: Math.floor(i / 7) % 2 ? "left" : "right",
        stairFinish: ["tile", "wood", "stone"][i % 3],
        plinth: ((i * 31) % 73) / 100,
        storeyHeight: 2.8 + ((i * 17) % 121) / 100,
        hallWidth: 1.2 + ((i * 29) % 81) / 100,
        openingWidth: 0.85 + ((i * 13) % 36) / 100,
        partitionThickness: 0.09 + ((i * 11) % 10) / 100,
        roomBias: ((i * 53) % 201) / 100 - 1,
      });
      traverse(p, build(p));
    }
  });
  it.each(["left", "right"])(
    "keeps the %s switchback clear in the tightest eight-level envelope",
    (side) => {
      const p = decodeHouse({
        width: 9,
        depth: 9,
        floors: 8,
        storeyHeight: 4,
        plinth: 0.72,
        roomsPerFloor: 6,
        doorWidth: 1.6,
        hallWidth: 1.2,
        partitionThickness: 0.18,
        openingWidth: 1.2,
        roomBias: side === "left" ? 1 : -1,
        stairSide: side,
      });
      const d = build(p);
      traverse(p, d);
      expect(d.shapes.length + d.groups.size).toBeLessThan(900);
      expect(new Set(d.shapes.map((s) => s.id)).size).toBe(d.shapes.length);
      expect(d.shapes.every((s) => s.options.parent && d.groups.has(s.options.parent))).toBe(true);
      expect(d.shapes).toEqual(build(p).shapes);
      expect(partitionStops(p, side === "left" ? "left" : "right").length).toBeGreaterThan(1);
    },
  );
  it("reserves no stair on one level and emits no near-only stock on exterior requests", () => {
    const single = decodeHouse({ floors: 1, roomsPerFloor: 1 });
    const d = build(single);
    traverse(single, d);
    expect(d.shapes.some((s) => s.type.startsWith("Stair"))).toBe(false);
    const off = decodeHouse({ interior: false });
    for (const outside of [build(off), build(defaults, 1), build(defaults, 2)]) {
      expect(outside.shapes).toHaveLength(0);
      expect(outside.groups.size).toBe(0);
    }
    expect(partitionStops(off, "back")).toEqual([]);
  });
  it("detects a sealed well, a missing tread and a blocked room independently of labels", () => {
    const d = build(defaults);
    const turn = d.shapes.find((s) => s.type === "StairLanding");
    const frame = d.shapes.find((s) => s.type === "DoorLintel");
    if (!turn || !frame) throw Error("Missing test geometry");
    d.box(
      "plug",
      "FloorSlab",
      "floor",
      [turn.center[0], defaults.plinth + defaults.storeyHeight - 0.1, turn.center[2]],
      turn.size,
      { solid: true },
    );
    expect(() => {
      traverse(defaults, d);
    }).toThrow("Obstructed by plug");
    d.shapes.pop();
    d.box(
      "wall",
      "Partition",
      "plaster",
      [frame.center[0], defaults.plinth + 1, frame.center[2]],
      [0.1, 2, 1],
      { solid: true },
    );
    expect(() => {
      traverse(defaults, d);
    }).toThrow("Obstructed by wall");
    d.shapes.pop();
    d.shapes.splice(
      d.shapes.findIndex((s) => s.type === "StairTread"),
      1,
    );
    expect(() => {
      traverse(defaults, d);
    }).toThrow();
  });
});
