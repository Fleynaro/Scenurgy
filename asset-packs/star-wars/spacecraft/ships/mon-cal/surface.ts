import { checked } from "./checked";
import type { Vec3 } from "@scenurgy/contracts";

export type Detail = 0 | 1 | 2;
export type Station = readonly [z: number, width: number, up: number, down: number];
export type Surface = {
  vertices: Vec3[];
  triangles: [number, number, number][];
};
export type Opening = {
  /** Angular bounds measured from the specified outboard meridian. */
  side: "port" | "starboard";
  halfAngle: number;
  fore: number;
  aft: number;
};
export type CruiseProfile = {
  stations: readonly Station[];
  opening: Opening;
  /** Fraction of the radius inset to the inner bulkhead, 0 = centreline. */
  bulkhead: number;
};

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function point([z, width, up, down]: Station, a: number): Vec3 {
  const slope = Math.sin(a);
  return [width * Math.cos(a), slope * (slope > 0 ? up : down), z];
}

const normalize = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function aperture(profile: CruiseProfile, a: number) {
  const side = profile.opening.side === "starboard" ? 0 : Math.PI;
  return Math.abs(normalize(a - side)) < profile.opening.halfAngle;
}

/**
 * Loft optically and physically separate shell panels around a single actual
 * aperture. Insert aperture stations/angles before sampling LOD so its clear
 * bounds, field plane and bulkheads do not shift when tessellation changes.
 *
 * Stations run from aft to fore, along +Z. First and last taper to small
 * nonzero rings; end plates are emitted separately to avoid zero-area fans.
 */
export function monCalHull(profile: CruiseProfile, lod: Detail, dense = false): Surface {
  const { stations, opening } = profile;
  const count = dense && lod === 0 ? 128 : ([88, 44, 12] as const)[lod];
  const center = opening.side === "starboard" ? 0 : Math.PI;
  const turn = (a: number) => (a + 4 * Math.PI) % (2 * Math.PI);
  const angles = [
    ...Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count),
    turn(center - opening.halfAngle),
    turn(center + opening.halfAngle),
  ]
    .sort((a, b) => a - b)
    .filter((a, i, all) => !i || a - checked(all, i - 1) > 1e-10);
  const rings = [
    ...new Set([
      ...stations.map((s) => s[0]),
      ...stations.slice(1).flatMap((s, i) => {
        const before = stations[i];
        if (!before || lod === 2) return [];
        return [mix(before[0], s[0], 0.33), mix(before[0], s[0], 0.67)].filter(
          (z) => z < opening.aft || z > opening.fore,
        );
      }),
      opening.aft,
      opening.fore,
    ]),
  ]
    .sort((a, b) => a - b)
    .map((z) => stationAt(stations, z));
  const vertices = rings.flatMap((row) => angles.map((a) => point(row, a)));
  const triangles: Surface["triangles"] = [];
  const stride = angles.length;
  for (let row = 0; row < rings.length - 1; row++) {
    const z = (checked(rings, row)[0] + checked(rings, row + 1)[0]) * 0.5;
    for (let j = 0; j < stride; j++) {
      const angle = (checked(angles, j) + (angles[j + 1] ?? 2 * Math.PI)) * 0.5;
      if (z > opening.aft && z < opening.fore && aperture(profile, angle)) continue;
      const next = (j + 1) % stride;
      const a = row * stride + j,
        b = row * stride + next;
      triangles.push([a, b, a + stride], [b, b + stride, a + stride]);
    }
  }
  for (const row of [0, rings.length - 1]) {
    const centerVertex = vertices.push([0, 0, checked(rings, row)[0]]) - 1;
    for (let j = 0; j < stride; j++) {
      const a = row * stride + j,
        b = row * stride + ((j + 1) % stride);
      triangles.push(row ? [centerVertex, a, b] : [centerVertex, b, a]);
    }
  }
  // Rings passing through the aperture include dormant vertices between the
  // opening boundaries. Remove exactly those; an unused vertex has no incident
  // faces and therefore no surface normal. Never manufacture fallback normals.
  const compact: Vec3[] = [];
  const remap = new Int32Array(vertices.length).fill(-1);
  const index = (id: number) => {
    const moved = checked(remap, id);
    if (moved !== -1) return moved;
    const out = compact.push(checked(vertices, id)) - 1;
    remap[id] = out;
    return out;
  };
  return {
    vertices: compact,
    triangles: triangles.map(([a, b, c]) => [index(a), index(b), index(c)]),
  };
}

export function stationAt(stations: readonly Station[], z: number): Station {
  const next = stations.findIndex((s) => s[0] >= z);
  if (next < 0) return checked(stations, stations.length - 1);
  if (!next) return checked(stations, 0);
  const left = checked(stations, next - 1),
    right = checked(stations, next);
  const span = right[0] - left[0],
    t = (z - left[0]) / span;
  const rear = stations[Math.max(0, next - 2)] ?? left;
  const fore = stations[Math.min(stations.length - 1, next + 1)] ?? right;
  const monotone = (i: 1 | 2 | 3) => {
    const a = left[i],
      b = right[i],
      diff = b - a;
    const m = (value: number) =>
      diff * value <= 0 ? 0 : Math.sign(diff) * Math.min(Math.abs(value), 2 * Math.abs(diff));
    const m0 = m((span * (b - rear[i])) / (right[0] - rear[0]));
    const m1 = m((span * (fore[i] - a)) / (fore[0] - left[0]));
    return a + t * (m0 + t * (3 * diff - 2 * m0 - m1 + t * (m0 + m1 - 2 * diff)));
  };
  return [z, monotone(1), monotone(2), monotone(3)];
}

/**
 * Two structural cheeks, roof, floor and rear bulkhead; deliberately never
 * emits a solid quad across the external mouth. The separately rendered
 * visual sheet derives its corners from the same exterior registration.
 */
export function monCalBay(profile: CruiseProfile) {
  const { opening, stations, bulkhead } = profile;
  const side = opening.side === "starboard" ? 1 : -1;
  const meridian = side === 1 ? 0 : Math.PI;
  const limits = [
    opening.aft,
    ...stations.map((p) => p[0]).filter((z) => z > opening.aft && z < opening.fore),
    opening.fore,
  ];
  const chamber: Surface = { vertices: [], triangles: [] };
  const field: Surface = { vertices: [], triangles: [] };
  function quad(target: Surface, a: Vec3, b: Vec3, c: Vec3, d: Vec3, reverse = false) {
    const base = target.vertices.push(a, b, c, d) - 4;
    target.triangles.push(
      reverse ? [base, base + 2, base + 1] : [base, base + 1, base + 2],
      reverse ? [base, base + 3, base + 2] : [base, base + 2, base + 3],
    );
  }
  function row(z: number) {
    const s = stationAt(stations, z);
    const bottom = point(s, meridian - side * opening.halfAngle);
    const top = point(s, meridian + side * opening.halfAngle);
    const inset = side * bulkhead * s[1];
    return { bottom, top, foot: [inset, bottom[1], z] as Vec3, beam: [inset, top[1], z] as Vec3 };
  }
  const rows = limits.map(row);
  const start = checked(rows, 0),
    end = checked(rows, rows.length - 1);
  quad(chamber, start.bottom, start.foot, start.beam, start.top, side === 1);
  quad(chamber, end.bottom, end.top, end.beam, end.foot, side === 1);
  for (let i = 1; i < rows.length; i++) {
    const a = checked(rows, i - 1),
      b = checked(rows, i);
    quad(chamber, a.bottom, b.bottom, b.foot, a.foot, side === 1);
    quad(chamber, a.top, a.beam, b.beam, b.top, side === 1);
    quad(chamber, a.foot, b.foot, b.beam, a.beam, side === 1);
    quad(field, a.bottom, a.top, b.top, b.bottom, side === -1);
  }
  const threshold = row((opening.aft + opening.fore) * 0.5);
  const width = opening.fore - opening.aft;
  const height = Math.min(...rows.map((x) => x.top[1] - x.bottom[1]));
  return {
    chamber,
    field,
    mouth: { position: threshold.bottom, outward: [side, 0, 0] as Vec3, width, height },
  };
}
