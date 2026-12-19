import { parseLocalId } from "@scenurgy/contracts";
import type { Context, Instance, Line, PageInput, XZ } from "../contracts";
import { boundsOf, pointInPolygon, segmentDistance } from "../core";
import { expand, touches } from "../core/spatial";
import { cut, distance, heading, relative } from "./metric";
import type { accessCourses } from "./quay-access-paving";

type Course = ReturnType<typeof accessCourses>[number];
/** @param line - Admitted lane stroke. @returns Its full physical width in metres. */
export const routeWidth = (line: Line) => line.width ?? 7;
/** @param c - Effective point context. @returns Whether passive public use is
 * consistent with the currently inherited land programme. */
export const inspect = (c: Context) =>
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
 * A plausible public green only where an authored quiet street rejoins
 * the same collector chord. The polygon is inferred, never a deed. */
export function* islands(input: PageInput) {
  const local = expand(input.bounds, 10);
  const roads = input.map.features.filter(
    (f): f is Line =>
      f.kind === "line" &&
      f.role === "road" &&
      !f.height &&
      touches(boundsOf(f.points), local),
  );
  const banks = roads.filter(
    (r) => routeWidth(r) >= 10.4 && routeWidth(r) <= 17,
  );
  for (const loop of roads) {
    const poly = loop.points,
      a = poly[0],
      b = poly.at(-1);
    if (
      !a ||
      !b ||
      routeWidth(loop) > 10.8 ||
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
      if (routeWidth(bank) - routeWidth(loop) < 0.9) continue;
      if (
        !bank.points.some((p, i) => {
          const q = bank.points[i + 1];
          return (
            q &&
            segmentDistance(a, p, q) < 0.005 &&
            segmentDistance(b, p, q) < 0.005
          );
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
export function surfaceContact(
  item: Instance,
  p: XZ,
  foot: boolean,
): number | undefined {
  const probe = relative(item.at, item.yaw, p);
  for (const mesh of item.meshes) {
    const { indices, positions, surfaces } = mesh;
    for (const s of surfaces ?? []) {
      if (
        foot
          ? !s.part.endsWith(".sidewalk")
          : !s.part.includes(".lane.") &&
            !s.part.endsWith(".lane") &&
            !s.part.endsWith(".road")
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
export function roadLip(item: Instance, q: Course, intoBank: XZ) {
  const edge = tab(q);
  const heights = edge.map((p) => surfaceContact(item, p, true));
  // Across the walking direction the receiver must also be a real,
  // usable bank. Three vertices on a 70 cm curb are not a sidewalk.
  if (
    edge.some(
      (p) =>
        surfaceContact(
          item,
          { x: p.x + intoBank.x, z: p.z + intoBank.z },
          true,
        ) === undefined,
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
export function sectionRows(rows: readonly Course[]) {
  return rows
    .slice(1)
    .map((q, i) => [rows[i]!.left, rows[i]!.right, q.right, q.left]);
}

const ease = (x: number) => x * x * (3 - 2 * x);
/** @param rows - Ordered local-width frames.
 * @param heights - Independent native pavement height at both ends.
 * @param ground - Surveyed common terrain level in metres.
 * @returns New rows with zero-slope join tangents and a drained middle. */
export function profile(
  rows: readonly Course[],
  heights: readonly [number, number],
  ground: number,
) {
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
export function gravel(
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
    p.push(
      lx,
      y,
      lz,
      rx,
      y,
      rz,
      lx,
      y,
      lz,
      lx,
      depth,
      lz,
      rx,
      depth,
      rz,
      rx,
      y,
      rz,
    );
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
    params: { receiver: host, width, reach },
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

/** @param input - The complete admitted local drawing.
 * @param footprint - One short convex strip. @returns True if a painted
 * override touches the strip, even when no test corner lands inside it. */
export function coversVeto(input: PageInput, footprint: readonly XZ[]) {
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
            (f.context.region !== undefined &&
              f.context.region !== "russia")))) &&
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
