import { describe, expect, it } from "vitest";
import { Draft, type Shape } from "@scenurgy/buildings-pack/houses/draft";
import { budget, mesh, slot } from "@scenurgy/buildings-pack/houses/mesh";
import { interior, interiorTypes } from "@scenurgy/buildings-pack/industrial/interior";
import { halls, type Bearing, type Hall } from "@scenurgy/buildings-pack/industrial/plan";
import { decodeIndustrial } from "@scenurgy/buildings-pack/industrial/parameters";

// Contact checks use site-space doubles. 0.1 micrometre tolerates coincident
// face arithmetic without accepting a measurable gap in a step or slab.
const eps = 1e-7;
const near = (a: number, b: number) => Math.abs(a - b) < eps;

/** @param b - Box stock, including inclined handrails.
 * @returns Site bounds by projecting the section axes. Only rails are sloped,
 * so support area and step bounds are exact and clearance is conservative. */
function bounds(b: Shape | Bearing) {
  const [x, y, z] = b.center,
    [a, h, c] = b.size;
  const solid = "options" in b;
  const pitch = solid ? (b.options.rotateZ ?? 0) : 0;
  const yaw = solid ? (b.options.rotateY ?? 0) : 0;
  const run = Math.abs(a * Math.cos(pitch)) + Math.abs(h * Math.sin(pitch));
  const dx = (Math.abs(run * Math.cos(yaw)) + Math.abs(c * Math.sin(yaw))) / 2;
  const dy = (Math.abs(a * Math.sin(pitch)) + Math.abs(h * Math.cos(pitch))) / 2;
  const dz = (Math.abs(run * Math.sin(yaw)) + Math.abs(c * Math.cos(yaw))) / 2;
  return {
    id: b.id,
    type: solid ? b.type : "FloorSlab",
    x,
    y,
    z,
    x0: x - dx,
    x1: x + dx,
    y0: y - dy,
    y1: y + dy,
    z0: z - dz,
    z1: z + dz,
  };
}

/** @param h - Actual signed site placement, including any adjacent wings.
 * @param lod - Requested visual level. @param seed - Deterministic feature seed.
 * @returns Physical and visual products without consulting the internal floor plan. */
function build(h: Hall, lod = 0, seed = 335) {
  const d = new Draft(lod, seed);
  d.group(h.id, "Hall", [h.x, 0, h.z], "building");
  const bearings: Bearing[] = [];
  interior(d, h, bearings);
  return { d, h, bearings };
}

/**
 * @param model - Measured stock and faceted slab bearings. May contain an injected fault.
 * @throws On missing support, tread discontinuity, an obstructed turn or a blocked aperture.
 */
function traverse({ h, d, bearings }: ReturnType<typeof build>): void {
  const { p } = h;
  const boxes = [...d.shapes.filter((s) => s.options.solid), ...bearings].map(bounds);
  const floors = boxes.filter((b) => b.type === "FloorSlab");
  const stairs = boxes
    .filter((b) => ["StairTread", "StairLanding", "Deck"].includes(b.type))
    .sort((a, b) => a.y1 - b.y1);

  /** @param x0 - West edge. @param x1 - East edge. @param z0 - Rear edge.
   * @param z1 - Front edge. @param y - Foot plane.
   * @param height - At least 1.8 m for the 600 mm reference walker. */
  function clear(x0: number, x1: number, z0: number, z1: number, y: number, height = 2.1) {
    for (const b of boxes)
      if (
        b.x0 < x1 - eps &&
        b.x1 > x0 + eps &&
        b.z0 < z1 - eps &&
        b.z1 > z0 + eps &&
        b.y0 < y + height - eps &&
        b.y1 > y + eps
      )
        throw Error("Blocked by " + b.id);
  }

  /** @param x0 - West edge. @param x1 - East edge. @param z0 - Rear edge.
   * @param z1 - Front edge. @param y - Walking elevation.
   * Disjoint strips must support the entire swept area including both ends. */
  function walk(x0: number, x1: number, z0: number, z1: number, y: number) {
    clear(x0, x1, z0, z1, y);
    let area = 0;
    for (const b of floors)
      if (near(b.y1, y))
        area +=
          Math.max(0, Math.min(b.x1, x1) - Math.max(b.x0, x0)) *
          Math.max(0, Math.min(b.z1, z1) - Math.max(b.z0, z0));
    if (!near(area, (x1 - x0) * (z1 - z0))) throw Error("Missing floor support");
  }

  for (let i = 0; i < p.floors; i++) {
    const y = i * p.storeyHeight,
      upper = y + p.storeyHeight;
    // Probe the entire side crossing and the central personnel door from
    // just outside the grade wall, even when there are no neighbouring halls.
    walk(h.x - p.width / 2, h.x + p.width / 2, h.z - 1.35, h.z + 1.35, y);
    if (!i) walk(h.x - 0.75, h.x + 0.75, h.z, h.z + p.depth / 2 + p.wallThickness, y);
    if (!p.interior) continue;
    const groups = [...d.groups.values()].filter((g) => near(g.position[1], y));
    const rooms = groups.filter((g) => g.type === "Room");
    const shafts = groups.filter((g) => g.type === "ElevatorShaft");
    const count = { open: 0, single: 1, paired: 2, auto: rooms.length }[p.serviceRooms];
    if (rooms.length !== count || !groups.some((g) => g.type === "Corridor"))
      throw Error("Wrong room inventory");
    for (const {
      position: [x, , z],
    } of rooms)
      walk(x - p.openingWidth / 2, x + p.openingWidth / 2, z, h.z, y);

    if (shafts.length !== (p.freightLift && p.floors > 1 ? 1 : 0))
      throw Error("Wrong shaft inventory");
    for (const {
      position: [x, , z],
    } of shafts) {
      clear(x - 1.2, x + 1.2, z - 1.4, z + 1.4, y, p.storeyHeight - 0.65);
      const leaves = boxes
        .filter((b) => b.type === "ElevatorDoor" && near(b.y0, y))
        .sort((a, b) => a.x - b.x);
      const [a, b] = leaves;
      if (
        !a ||
        !b ||
        leaves.length !== 2 ||
        !near(a.x1, x) ||
        !near(b.x0, x) ||
        !near(b.x1 - a.x0, 2.2) ||
        Math.min(a.y1, b.y1) < y + 2.6
      )
        throw Error("Exposed freight well");
      // Check the unloaded approach up to the door seal. Traverse through the
      // slab line itself, where a false support would plug the shaft.
      walk(a.x0, b.x1, a.z1 + 0.03, h.z, y);
      if (i) clear(x - 1.2, x + 1.2, z - 1.4, z + 1.4, y - 0.3, 0.35);
    }

    const gallery = i === p.floors - 1 && p.mezzanine && p.storeyHeight >= 5.2;
    const route = stairs.filter((b) => b.y1 > y + eps && b.y1 < upper - eps);
    if (i === p.floors - 1 && !gallery) {
      if (route.length) throw Error("Stair into roof");
      continue;
    }
    const first = route.at(0);
    if (!first || first.type !== "StairTread") throw Error("No stair approach");
    walk(first.x - 0.3, first.x + 0.3, first.z1, h.z, y);
    let foot = y,
      cursor = first.z1,
      lane = first.x,
      out = true;
    // Heights determine the traversal order. No ordinal, well dimension
    // or assumed number of flights from the generator enters this oracle.
    for (const [j, b] of route.entries()) {
      const rise = b.y1 - foot;
      if (rise < 0.15 - eps || rise > 0.19 + eps || b.y0 > foot + eps)
        throw Error("Unsupported step");
      if (!near(cursor, out ? b.z1 : b.z0)) throw Error("Gap before " + b.id);
      if (b.type === "StairTread") {
        const depth = b.z1 - b.z0;
        if (
          !near(b.x, lane) ||
          !near(b.x1 - b.x0, p.stairWidth) ||
          depth < 0.25 - eps ||
          depth > 0.32 + eps
        )
          throw Error("Broken flight");
        // Allow two additional 190 mm rises of clearance for the shoulders.
        clear(lane - 0.3, lane + 0.3, b.z0, b.z1, b.y1, 2.18);
        cursor = out ? b.z0 : b.z1;
      } else if (b.type === "Deck") {
        if (
          !gallery ||
          j !== route.length - 1 ||
          !near(b.z1 - b.z0, p.platformDepth) ||
          !near(b.z0, first.z1) ||
          upper - 0.42 - b.y1 < 2.1 - eps
        )
          throw Error("Invalid gallery arrival");
        clear(lane - 0.3, lane + 0.3, b.z0, b.z, b.y1);
        clear(b.x0 + 0.15, b.x1 - 0.15, b.z - 0.3, b.z + 0.3, b.y1);
        const supports = boxes.filter(
          (s) => s.type === "Corbel" && near(s.y1, b.y0) && near(s.z1, b.z1),
        );
        if (
          supports.length < 2 ||
          supports.some(
            (s) =>
              !boxes.some(
                (w) =>
                  w.type === "Partition" &&
                  near(w.z1, s.z0) &&
                  w.x0 <= s.x + eps &&
                  w.x1 >= s.x - eps &&
                  w.y1 >= s.y1 - eps,
              ),
          )
        )
          throw Error("Unseated gallery bracket");
      } else {
        const next = route[j + 1];
        if (!next || next.type !== "StairTread" || !near(Math.abs(next.x - lane), p.stairWidth))
          throw Error("Missing return flight");
        const left = Math.min(lane, next.x) - 0.3,
          right = Math.max(lane, next.x) + 0.3;
        if (b.x0 > left || b.x1 < right || b.z1 - b.z0 < 1) throw Error("Undersized turn");
        clear(left, right, out ? b.z0 + 0.1 : b.z0, out ? b.z1 : b.z1 - 0.1, b.y1, 2.18);
        lane = next.x;
        out = !out;
      }
      foot = b.y1;
    }
    if (out || !near(cursor, first.z1)) throw Error("Misaligned arrival");
    if (gallery) {
      if (route.at(-1)?.type !== "Deck") throw Error("Missing gallery");
    } else {
      if (upper - foot < 0.15 - eps || upper - foot > 0.19 + eps) throw Error("Unreachable deck");
      walk(lane - 0.3, lane + 0.3, cursor, h.z, upper);
    }
  }
}

/** @param d - Render stock at any level.
 * @param x - Vertical probe X. @param z - Probe Z.
 * @returns Unique floor owners under the probe, from actual indexed tops.
 * Each triangle must contain the point in XZ. Its owning surface range,
 * never a collision strip or the bounding box of the plate, supplies the ID. */
function decksAt(d: Draft, x: number, z: number): Set<string> {
  const ids = new Set(d.shapes.filter((s) => s.type === "FloorSlab").map(slot));
  const hit = new Set<string>();
  for (const batch of mesh(d)) {
    for (const { firstIndex, indexCount, slot: key } of batch.surfaces) {
      if (!ids.has(key)) continue;
      for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
        const edges = [];
        for (let j = 0; j < 3; j++) {
          const a = (batch.indices[i + j] ?? NaN) * 3,
            b = (batch.indices[i + ((j + 1) % 3)] ?? NaN) * 3;
          const ax = batch.positions[a] ?? NaN,
            az = batch.positions[a + 2] ?? NaN;
          const bx = batch.positions[b] ?? NaN,
            bz = batch.positions[b + 2] ?? NaN;
          edges.push((ax - x) * (bz - z) - (az - z) * (bx - x));
        }
        // Upward normals wind clockwise in XZ. Ignore projected edge-on faces.
        if (
          (batch.normals[3 * (batch.indices[i] ?? NaN) + 1] ?? 0) > 0.99 &&
          Math.max(...edges) < eps
        )
          hit.add(key);
      }
    }
  }
  return hit;
}

/** @param input - Sparse, independently chosen dimensions.
 * @returns First real hall, leaving its original site translation intact. */
function hall(input: unknown): Hall {
  const h = halls(decodeIndustrial(input))[0];
  if (!h) throw Error("Missing industrial hall fixture");
  return h;
}

describe("industrial interiors on measured stock", () => {
  it("sweeps every approach and switchback in 100 varied halls", () => {
    for (let i = 0; i < 100; i++) {
      const p = decodeIndustrial({
        purpose: ["hangar", "station", "laboratory", "forge", "warehouse"][i % 5],
        profile: ["rect", "soft", "oval", "round", "chamfer"][Math.floor(i / 4) % 5],
        corner: (i % 10) / 9,
        facets: 1 + (i % 6),
        bodies: 1 + (i % 3),
        layout: i % 2 ? "court" : "comb",
        wingLength: 1.21,
        width: 16 + ((i * 7) % 23),
        depth: 18 + ((i * 13) % 33),
        floors: 1 + (i % 4),
        storeyHeight: [4, 5.19, 5.2, 7.79, 7.8, 10.39, 10.4, 12][i % 8] ?? 4,
        stairSide: Math.floor(i / 3) % 2 ? "right" : "left",
        stairWidth: 1.05 + ((i * 7) % 26) / 100,
        mezzanine: i % 5 !== 2,
        platformDepth: 1.4 + ((i * 23) % 160) / 100,
        freightLift: i % 5 !== 1,
        serviceRooms: ["auto", "single", "paired", "open"][Math.floor(i / 7) % 4],
        serviceDepth: 2.4 + ((i * 17) % 65) / 10,
        openingWidth: 0.95 + ((i * 31) % 56) / 100,
      });
      const wings = halls(p);
      const chosen = wings[i % wings.length];
      if (!chosen) throw Error("Missing wing");
      traverse(build(chosen, 0, i));
    }
  });

  it("keeps both real holes on every LOD and restores continuous decks in a bare shell", () => {
    const input = {
      profile: "oval",
      floors: 3,
      width: 16,
      depth: 18,
      storeyHeight: 5.19,
      corner: 1,
      stairWidth: 1.3,
      openingWidth: 1.5,
      serviceRooms: "paired",
      serviceDepth: 9,
    };
    const h = hall(input);
    const near = build(h);
    traverse(near);
    const tread = near.d.shapes.find((s) => s.type === "StairTread");
    const shaft = [...near.d.groups.values()].find((g) => g.type === "ElevatorShaft");
    if (!tread || !shaft) throw Error("Missing test apertures");
    const keys = new Set(near.d.shapes.map(slot));
    for (const lod of [0, 1, 2]) {
      const occupied = build(h, lod);
      const bare = build(hall({ ...input, interior: false }), lod);
      if (!lod) traverse(bare);
      for (const [x, , z] of [tread.center, shaft.position]) {
        expect(decksAt(occupied.d, x, z).size).toBe(1);
        expect(decksAt(bare.d, x, z).size).toBe(h.p.floors);
      }
      expect(decksAt(occupied.d, h.x, h.z + 0.2).size).toBe(h.p.floors);
      expect(decksAt(bare.d, h.x, h.z + h.p.depth / 2 + 0.1).size).toBe(1);
      expect(occupied.d.shapes.every((s) => keys.has(slot(s)))).toBe(true);
      expect(bare.d.shapes.every((s) => s.type === "FloorSlab")).toBe(true);
      if (lod) expect(occupied.bearings).toHaveLength(0);
    }
  });

  it("lets the programme suggest room density without overriding an explicit empty hall", () => {
    const count = (input: unknown) =>
      [...build(hall(input)).d.groups.values()].filter((g) => g.type === "Room").length;
    expect(count({ purpose: "laboratory" })).toBeGreaterThan(count({ purpose: "warehouse" }));
    expect(count({ purpose: "laboratory", serviceRooms: "open" })).toBe(0);
    const compact = hall({
      floors: 2,
      width: 16,
      depth: 18,
      profile: "chamfer",
      corner: 1,
      mezzanine: true,
    });
    expect(() => build({ ...compact, coreWidth: 6 })).toThrow(/frontage/);
    const tall = hall({
      floors: 3,
      storeyHeight: 12,
      serviceRooms: "paired",
      mezzanine: true,
      platformDepth: 3,
    });
    const model = build(tall);
    traverse(model);
    expect(model.d.shapes).toEqual(build(tall).d.shapes);
    const types = new Set<string>(interiorTypes);
    expect(
      model.d.shapes.every(
        (s) => types.has(s.type) && s.options.parent && model.d.groups.has(s.options.parent),
      ),
    ).toBe(true);
    expect(budget(model.d).maxTriangles).toBeLessThan(7000);
    const alternative = build(tall, 0, 701);
    expect(alternative.d.shapes.map((s) => s.center)).toEqual(model.d.shapes.map((s) => s.center));
  });

  it("rejects sealed openings, a missing step, a missing slab and detached support", () => {
    const h = hall({ floors: 2, mezzanine: true, serviceRooms: "paired" });
    for (const type of ["DoorLintel", "StairLanding", "ElevatorGuide"]) {
      const model = build(h);
      const s = model.d.shapes.find((s) => s.type === type);
      if (!s) throw Error("Missing test target");
      const [x, y, z] = s.center;
      const at =
        type === "DoorLintel" ? 1 : type === "ElevatorGuide" ? h.p.storeyHeight - 0.12 : y + 0.4;
      model.d.box("plug", "Partition", "panel", [x, at, z], [3, 0.2, 0.8], { solid: true });
      expect(() => {
        traverse(model);
      }).toThrow(/Blocked by plug/);
    }
    for (const type of ["StairTread", "FloorSlab", "Corbel"]) {
      const model = build(h);
      // Remove a single tread, all slab contact at grade, or every bracket.
      for (let i = model.d.shapes.length - 1; i >= 0; i--) {
        if (model.d.shapes[i]?.type !== type) continue;
        model.d.shapes.splice(i, 1);
        if (type === "StairTread") break;
      }
      expect(() => {
        traverse(model);
      }).toThrow(/Unsupported step|Missing floor support|gallery bracket/);
    }
  });
});
