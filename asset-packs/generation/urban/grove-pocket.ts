import { parseLocalId } from "@scenurgy/contracts";
import type { Context, Instance, Line, PageInput, Parts, Surface, XZ } from "../contracts";
import { boundsOf, dice, inBounds, pointInPolygon, segmentDistance } from "../core";
import { expand, touches } from "../core/spatial";
import { cut, distance, heading, interpolate, offset, relative } from "./metric";
import { accessCourses } from "./quay-access-paving";

export const grovePocketLayout = "street-grove-pocket";
type Course = ReturnType<typeof accessCourses>[number];
/** @param line - Admitted lane stroke. @returns Its full physical width in metres. */
const routeWidth = (line: Line) => line.width ?? 7;
/** @param c - Effective point context. @returns Whether passive public use is
 * consistent with the currently inherited land programme. */
const inspect = (c: Context) =>
  c.region === "russia" &&
  (c.era ?? "modern") === "modern" &&
  (c.density ?? 0) >= 0.18 &&
  (c.density ?? 0) <= 0.51 &&
  (c.urbanDetail ?? 1) >= 0.54 &&
  c.plantCover !== 0 &&
  c.parkPaths === undefined &&
  (c.industry ?? 0) < 0.33 &&
  (c.cultivation ?? 0) < 0.15 &&
  (c.urbanRelief ?? 0) === 0 &&
  (c.landUse === undefined || c.landUse === "mixed");

/** @param input - Signed owner and the complete local vector features.
 * @yields Closed outlines whose accessibility and lease still require inspection.
 * A passive green island only where an authored low-speed street rejoins
 * the same segment of a collector. The polygon is inferred, never a deed. */
function* islands(input: PageInput) {
  const local = expand(input.bounds, 10);
  const roads = input.map.features.filter(
    (f): f is Line =>
      f.kind === "line" && f.role === "road" && !f.height && touches(boundsOf(f.points), local),
  );
  const banks = roads.filter((r) => routeWidth(r) >= 10.4 && routeWidth(r) <= 17);
  for (const loop of roads) {
    const poly = loop.points,
      a = poly[0],
      b = poly.at(-1);
    if (
      !a ||
      !b ||
      routeWidth(loop) > 8 ||
      poly.length < 3 ||
      poly.length > 8 ||
      distance(a, b) < 40 ||
      distance(a, b) > 180
    )
      continue;
    const yaw = heading(a, b);
    const inside = poly.slice(1, -1).map((p) => relative(a, yaw, p).x);
    const hand = Math.sign(inside[0] ?? 0);
    if (
      !hand ||
      inside.some((n) => hand * n < 8 || Math.abs(n) > 95) ||
      poly.some((p, i) => {
        const q = poly[(i + 1) % poly.length]!;
        return poly.slice(i + 2).some((u, j) => {
          const k = i + 2 + j,
            v = poly[(k + 1) % poly.length]!;
          return v !== p && !!cut(p, q, u, v);
        });
      })
    )
      continue;
    for (const bank of banks) {
      if (
        !bank.points.some((p, i) => {
          const q = bank.points[i + 1];
          return q && segmentDistance(a, p, q) < 0.005 && segmentDistance(b, p, q) < 0.005;
        })
      )
        continue;
      yield {
        poly,
        a,
        b,
        hand,
        yaw,
        loop,
        bank,
        key: JSON.stringify(["street-grove", bank.id, loop.id]),
      };
    }
  }
}

/** @param item - Actual installed native road occurrence.
 * @param p - Absolute signed XZ station in metres.
 * @param foot - Test named raised walks rather than named motor lanes.
 * @returns Native surface height, or no contact if the section is absent.
 * Measure indexed native triangles, not a nominal road-width/grade. A paint
 * line or the vertical kerb never certifies a pedestrian connection. */
function surfaceContact(item: Instance, p: XZ, foot: boolean): number | undefined {
  const probe = relative(item.at, item.yaw, p);
  for (const mesh of item.meshes) {
    const { indices, positions, surfaces } = mesh;
    for (const s of surfaces ?? []) {
      if (
        foot
          ? !s.part.endsWith(".sidewalk")
          : !s.part.includes(".lane.") && !s.part.endsWith(".lane") && !s.part.endsWith(".road")
      )
        continue;
      for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k += 3) {
        const i = indices[k]! * 3,
          j = indices[k + 1]! * 3,
          h = indices[k + 2]! * 3;
        const ax = positions[i]!,
          az = positions[i + 2]!,
          bx = positions[j]! - ax,
          bz = positions[j + 2]! - az;
        const cx = positions[h]! - ax,
          cz = positions[h + 2]! - az;
        const det = bx * cz - bz * cx;
        if (Math.abs(det) < 1e-8) continue;
        const dx = probe.x - ax,
          dz = probe.z - az;
        const u = (dx * cz - dz * cx) / det,
          v = (bx * dz - bz * dx) / det;
        if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001)
          return (
            item.at.y +
            (1 - u - v) * positions[i + 1]! +
            u * positions[j + 1]! +
            v * positions[h + 1]!
          );
      }
    }
  }
  return undefined;
}

const tab = (q: Course) => [q.left, { x: q.x, z: q.z }, q.right];
/** @param item - Physical at-grade road.
 * @param q - Width of one completed transverse walking mouth.
 * @param intoBank - Vector 1.38 metres inward from the receiving outer edge.
 * @returns A common usable bank height, not a reconstructed kerb height. */
function roadLip(item: Instance, q: Course, intoBank: XZ) {
  const edge = tab(q);
  const heights = edge.map((p) => surfaceContact(item, p, true));
  // Across the walking direction the receiver must also be a real,
  // usable bank. Three vertices on a 70 cm curb are not a sidewalk.
  if (
    edge.some(
      (p) => surfaceContact(item, { x: p.x + intoBank.x, z: p.z + intoBank.z }, true) === undefined,
    )
  )
    return;
  const [a, b, c] = heights;
  return a !== undefined &&
    b !== undefined &&
    c !== undefined &&
    Math.max(a, b, c) - Math.min(a, b, c) < 0.005
    ? b
    : undefined;
}

/** @param rows - Ordered transverse frames. @returns The four-corner
 * bearing strips in the same order used by the gravel triangles. */
function sectionRows(rows: readonly Course[]) {
  return rows.slice(1).map((q, i) => [rows[i]!.left, rows[i]!.right, q.right, q.left]);
}

const ease = (x: number) => x * x * (3 - 2 * x);
/** @param rows - Ordered local-width frames.
 * @param heights - Independent native pavement height at both ends.
 * @param ground - Surveyed common terrain level in metres.
 * @returns New rows with zero-slope join tangents and a drained middle. */
function profile(rows: readonly Course[], heights: readonly [number, number], ground: number) {
  return rows.map((row, i) => {
    const t = i / (rows.length - 1);
    const fraction = Math.min(1, Math.min(t, 1 - t) / 0.33);
    const mouth = t < 0.5 ? heights[0] : heights[1];
    return { ...row, y: mouth + (ground + 0.07 - mouth) * ease(fraction) };
  });
}

/** @param key - Municipality-independent stable occurrence address.
 * @param host - Native receiving road occurrence ID.
 * @param source - Closing authored street of the island.
 * @param rows - Certified signed width sections and heights.
 * @param earth - Common terrain datum in metres.
 * @param context - Local weather and land context.
 * @param width - Clear pedestrian width in metres.
 * @param reach - Chosen curve handle length in metres.
 * @returns A supported native pedestrian occurrence.
 * Continuous gravel with a buried side, not a colored plane or ground
 * replacement. The upper indices also provide ordinary walking contact. */
function gravel(
  key: string,
  host: string,
  source: string,
  rows: readonly Course[],
  earth: number,
  context: Context,
  width: number,
  reach: number,
): Instance {
  const p: number[] = [],
    n: number[] = [],
    ix: number[] = [];
  const base = rows[Math.floor(rows.length / 2)]!;
  for (const [i, q] of rows.entries()) {
    const lx = q.left.x - base.x,
      lz = q.left.z - base.z,
      rx = q.right.x - base.x,
      rz = q.right.z - base.z;
    const y = q.y - earth,
      depth = -0.035;
    p.push(lx, y, lz, rx, y, rz, lx, y, lz, lx, depth, lz, rx, depth, rz, rx, y, rz);
    n.push(
      0,
      1,
      0,
      0,
      1,
      0,
      -q.side.x,
      0,
      -q.side.z,
      -q.side.x,
      0,
      -q.side.z,
      q.side.x,
      0,
      q.side.z,
      q.side.x,
      0,
      q.side.z,
    );
    if (i) {
      const a = (i - 1) * 6,
        b = i * 6;
      ix.push(
        a,
        b,
        a + 1,
        a + 1,
        b,
        b + 1,
        a + 2,
        a + 3,
        b + 2,
        a + 3,
        b + 3,
        b + 2,
        a + 4,
        a + 5,
        b + 4,
        a + 5,
        b + 5,
        b + 4,
      );
    }
  }
  const part = parseLocalId("woodland-pedestrian-aggregate", "/grove-pocket");
  const wet = (context.wetness ?? 0) * 0.09,
    snow = (context.snow ?? 0) * 0.13;
  return {
    id: key,
    classId: "public-paving",
    providerId: "generation:grove-pocket",
    source,
    at: { x: base.x, y: earth, z: base.z },
    yaw: 0,
    params: { layout: grovePocketLayout, receiver: host, width, reach },
    context,
    meshes: [
      {
        part,
        material: "grove-gravel",
        stock: "gravel",
        color: [0.48 - wet + snow, 0.424 - wet + snow, 0.333 - wet + snow],
        roughness: 0.92,
        metallic: 0,
        positions: new Float32Array(p),
        normals: new Float32Array(n),
        indices: new Uint16Array(ix),
        surfaces: [{ part, slot: part, firstIndex: 0, indexCount: ix.length }],
      },
    ],
  };
}

/** @param plant - An installed tree or woody obstacle.
 * @param rows - Proposed route frames. @returns Whether the native stem
 * clearance would be violated; the crown may still shelter the path. */
function holdsPlant(plant: Instance, rows: readonly Course[]) {
  const q = plant.at,
    stand = plant.classId === "tree" ? 1.62 : 0.9;
  return rows
    .slice(1)
    .some((row, i) => segmentDistance(q, rows[i]!, row) < distance(row, row.right) + stand);
}

/** @param input - The complete admitted local drawing.
 * @param footprint - One short convex strip. @returns True if a painted
 * override touches the strip, even when no test corner lands inside it. */
function coversVeto(input: PageInput, footprint: readonly XZ[]) {
  const bounds = boundsOf(footprint);
  return input.map.features.some(
    (f) =>
      f.kind === "area" &&
      (f.role === "forest" ||
        f.role === "field" ||
        f.role === "lake" ||
        f.role === "sea" ||
        (!!f.context &&
          (f.context.parkPaths !== undefined ||
            f.context.plantCover === 0 ||
            f.context.density === 0 ||
            f.context.urbanDetail === 0 ||
            (f.context.region !== undefined && f.context.region !== "russia")))) &&
      touches(bounds, boundsOf(f.points)) &&
      (footprint.some((p) => pointInPolygon(p, f.points)) ||
        f.points.some((p) => pointInPolygon(p, footprint)) ||
        footprint.some((p, i) =>
          f.points.some(
            (q, j) =>
              !!cut(
                p,
                footprint[(i + 1) % footprint.length]!,
                q,
                f.points[(j + 1) % f.points.length]!,
              ),
          ),
        )),
  );
}

/** @param input - Complete foreground owner, before final packet admission.
 * @param ground - Same presented native terrain used for all visible roots.
 * @param urban - Unchanged native roads, lots, entrances and their reservations.
 * @param terrain - Existing ground and installed natural vegetation.
 * @param required - Explicit authored placements with priority over this walk.
 * @returns A native path and the exact intersecting herbaceous stock IDs, or no
 * grant. This leaf never mutates prior spatial or material decisions.
 * Offer one small public foot route per native signed owner. Reject rather
 * than reclaim housing or vegetation, alter a curb, or manufacture a park
 * over an authored programme. Capped to the same locally verifiable scope
 * on every LOD; a wider park programme needs a separate owner survey. */
export function streetGrovePocket(
  input: PageInput,
  ground: Surface,
  urban: Parts,
  terrain: Parts,
  required: Parts,
) {
  if (
    !ground.bearing ||
    input.crop ||
    (input.map.context?.region !== "russia" &&
      !input.map.features.some((f) => f.context?.region === "russia"))
  )
    return;
  const blockers = [
    ...input.reservations,
    ...urban.reservations,
    ...terrain.reservations,
    ...required.reservations,
  ];
  const roads = urban.instances.filter((i) => i.classId === "road");
  const trees = terrain.instances.filter(
    (i) => i.classId === "tree" && i.id.startsWith('["plant",5,'),
  );
  const roots = terrain.instances.filter(
    (i) => i.classId === "tree" || i.classId === "shrub" || i.classId === "boulder",
  );
  if (trees.length < 2) return;
  for (const site of islands(input)) {
    const { poly, a, b, hand, yaw, loop, bank, key } = site;
    const loopRoads = roads.filter((r) => r.source === loop.id);
    // Every different leg is already a native road, not just a map ink line.
    if (
      !poly
        .slice(1)
        .every((p, i) =>
          loopRoads.some(
            (r) => surfaceContact(r, interpolate(p, poly[i]!, 0.5), false) !== undefined,
          ),
        )
    )
      continue;
    const streets = roads.filter((r) => r.source === bank.id);
    const roll = (id: string) => dice(input.map.seed, key + ":" + id);
    const length = distance(a, b),
      lip = hand * (routeWidth(bank) / 2 - 0.145);
    const intoBank = offset({ x: 0, z: 0 }, yaw, -hand * 1.38, 0);
    const centre = [0.49, 0.55, 0.44, 0.62, 0.36, 0.25, 0.71, 0.31, 0.4, 0.66];
    const wide = roll("width") > 0.54,
      half = wide ? 0.99 : 0.86;
    const span = roll("form") > 0.42 ? 20 : 16.5;
    for (const breadth of [span, 13])
      for (const mid of centre)
        for (const reach of [11.8, 9.4, 6.9]) {
          const station = mid * length,
            lo = station - breadth / 2,
            hi = station + breadth / 2;
          if (lo < 13 || hi > length - 13) continue;
          const more = reach * (0.91 + 0.18 * roll("reach"));
          const coords = [
            offset(a, yaw, lip, lo),
            offset(a, yaw, lip + hand * more, lo),
            offset(a, yaw, lip + hand * more * (0.87 + 0.34 * roll("sweep")), hi),
            offset(a, yaw, lip, hi),
          ] as const;
          const sections = accessCourses(coords, { stations: 26, half, minimum: 14, maximum: 37 });
          const first = sections[0],
            last = sections.at(-1),
            middle = sections[13];
          if (!first || !last || !middle) continue;
          const bounds = boundsOf(sections.flatMap(tab));
          // Large ownership-crossing street gardens need real neighbour assets
          // and leases. Do not silently drop them into a single page.
          const place = expand(bounds, 6);
          if (!inBounds(input.bounds, place.min) || !inBounds(input.bounds, place.max)) continue;
          if (
            trees.filter((t) => pointInPolygon(t.at, poly) && distance(t.at, middle) < 16).length <
              2 ||
            roots.some((p) => holdsPlant(p, sections))
          )
            continue;
          const street = streets.find(
            (r) =>
              roadLip(r, first, intoBank) !== undefined && roadLip(r, last, intoBank) !== undefined,
          );
          if (!street) continue;
          const entry = roadLip(street, first, intoBank),
            exit = roadLip(street, last, intoBank);
          if (entry === undefined || exit === undefined || Math.abs(entry - exit) > 0.009) continue;
          const y = ground.groundAt(middle);
          if (entry - y < 0.055 || entry - y > 0.27) continue;
          const context = input.contextAt(middle);
          const town = input.map.features.find(
            (f) =>
              f.kind === "area" &&
              (f.role === "city" || f.role === "settlement") &&
              pointInPolygon(middle, f.points),
          );
          if (!inspect(context) || town?.kind !== "area") continue;
          const rows = profile(sections, [entry + 0.0006, exit + 0.0006], y);
          const quads = sectionRows(rows);
          if (
            quads.some((quad, i) => {
              const bear = ground.bearing?.(quad),
                s = rows[i]!,
                t = rows[i + 1]!;
              return (
                !bear ||
                Math.max(Math.abs(bear.min - y), Math.abs(bear.max - y)) > 0.009 ||
                !quad.every(
                  (p) =>
                    pointInPolygon(p, poly) &&
                    pointInPolygon(p, town.points) &&
                    inspect(input.contextAt(p)) &&
                    ground.waterAt(p) === undefined &&
                    ground.wetDistance(p) > 0.7,
                ) ||
                Math.abs(s.y - t.y) >
                  0.05 * Math.min(distance(s.left, t.left), distance(s.right, t.right)) ||
                input.protectedLand?.(quad) ||
                input.landUseOverlap?.(quad, ["industrial", "service", "residential"]) ||
                coversVeto(input, quad) ||
                blockers.some((r) => r.id !== street.id && touches(r.bounds, boundsOf(quad)))
              );
            })
          )
            continue;
          // Refuse to bury or move any tree or shrub. Only the exact tuft heads
          // with live blades across the narrow new aggregate are removed.
          const tufts = new Set(
            terrain.instances
              .filter(
                (i) =>
                  i.classId === "grass" &&
                  touches(expand({ min: i.at, max: i.at }, 1.6), bounds) &&
                  i.meshes.some((m) => {
                    for (let j = 0; j < m.positions.length; j += 3)
                      if (
                        quads.some((q) =>
                          pointInPolygon(
                            offset(i.at, i.yaw, m.positions[j]!, m.positions[j + 2]!),
                            q,
                          ),
                        )
                      )
                        return true;
                    return false;
                  }),
              )
              .map((i) => i.id),
          );
          return { walk: gravel(key, street.id, loop.id, rows, y, context, half * 2, more), tufts };
        }
  }
  return undefined;
}
