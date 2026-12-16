import type { Vec3 } from "@scenurgy/contracts";

export type Detail = 0 | 1 | 2;
export type Station = readonly [z: number, width: number, up: number, down: number, chine?: number];
export type Surface = {
  vertices: Vec3[];
  triangles: [number, number, number][];
  /** Midpoints of unrolled shell cells, shared by the pair of triangles in each quad. */
  plates?: readonly (readonly [station: number, angle: number])[];
};
export type Opening = {
  /** Angular bounds measured from the specified outboard meridian. */
  side: "port" | "starboard";
  halfAngle: number;
  /** Signed vertical angle above each side meridian. */
  elevation?: number;
  fore: number;
  aft: number;
};
export type CruiseProfile = {
  stations: readonly Station[];
  opening: Opening;
  /** Fraction of the radius inset to the inner bulkhead, 0 = centreline. */
  bulkhead: number;
};

/** Indexed topology is required: fail rather than emit a malformed hull. */
export function elementAt<T>(items: readonly T[], index: number): T {
  const value = items[index];
  if (value === undefined)
    throw new RangeError(`Invalid MC75 element index ${String(index)} (${String(items.length)} entries)`);
  return value;
}

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

/** The chine is a waterline-like crease, not the centre of the ellipsoid.
 * Keeping the two crown heights absolute lets the flanks sweep lower without
 * thickening the whole hull. Positive angles climb the starboard flank. */
export function point([z, width, up, down, chine = 0]: Station, a: number): Vec3 {
  const slope = Math.sin(a);
  return [width * Math.cos(a), chine + slope * (slope > 0 ? up - chine : down + chine), z];
}

/** The wide cuirass has two recessed channels. Rows are authored in unrolled
 * station units (one hundredth of nominal length) before wrapping. The band
 * sweeps forward at the crown, around a pointed shoulder on both beam ends.
 * The opening lies in this swept band, not on an unwarped station. */
const steps = [
  [-11, 0],
  [-9.06, 0.14],
  [-8.86, -0.17],
  [-8.35, -0.17],
  [-8.14, 0.5],
  [-6.9, 0.67],
  [8.8, 0.7],
  [10.01, 0.58],
  [10.24, -0.17],
  [10.96, -0.17],
  [11.17, 0.095],
  [13.3, 0],
] as const;

/** Used by both shell and detail draw: decorations must follow the actual
 * curved metal, including intentional steps at the groove edges. */
export function skinPoint(profile: CruiseProfile, u: number, a: number, lift = 0): Vec3 {
  // Limit displacement at the bow so no two neighbouring contour rows can
  // cross. Over the 20-unit decay the steepest longitudinal derivative is .36.
  const fade = Math.max(0, Math.min(1, (u + 22) / 12, (33 - u) / 20));
  // The near side rounds through the equatorial crease. A fractional
  // circular bulge, instead of an exact chevron, softens its apex.
  const sine = Math.abs(Math.sin(a));
  const sweep = 0.62 * sine ** 1.48 + 0.38 * sine ** 2;
  const row = stationAt(profile.stations, u + fade * 7.1 * sweep);
  const i = steps.findIndex(([station]) => station >= u);
  if (i > 0) {
    const [start, p] = elementAt(steps, i - 1),
      [end, q] = elementAt(steps, i);
    lift += mix(p, q, (u - start) / (end - start));
  }
  return point([row[0], row[1] + lift, row[2] + lift, row[3] + lift, row[4] ?? 0], a);
}

const meridianOf = (opening: Opening) => {
  const sign = opening.side === "starboard" ? 1 : -1;
  return (sign === 1 ? 0 : Math.PI) + sign * (opening.elevation ?? 0);
};
const normalize = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Derive shell trim and room from the very same four survey points.
 * A ruled (straight) corner edge must be retained even when extra vertices
 * are sampled along it at higher quality. Otherwise the rolled hull would
 * extend past the lip or leave a gap between the sheet and the cheek. */
function jamb(profile: CruiseProfile, u: number) {
  const { opening } = profile;
  const side = opening.side === "starboard" ? 1 : -1;
  const centre = meridianOf(opening);
  const bottom = skinPoint(profile, u, centre - side * opening.halfAngle);
  const top = skinPoint(profile, u, centre + side * opening.halfAngle);
  return { bottom, top };
}

function aperture(profile: CruiseProfile, a: number) {
  const side = meridianOf(profile.opening);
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
export function monCalHull(profile: CruiseProfile, lod: Detail, quality = 1): Surface {
  const { stations, opening } = profile;
  // Keep the four axial meridians at every tier. Device quality scales
  // tessellation, independently of the distance recipe and paint quality.
  const count = lod === 2 ? 12 : 4 * Math.round((lod ? 11 : 22) * quality);
  const center = meridianOf(opening);
  const turn = (a: number) => (a + 4 * Math.PI) % (2 * Math.PI);
  const angles = [
    ...Array.from({ length: count }, (_, i) => (i * 2 * Math.PI) / count),
    turn(center - opening.halfAngle),
    turn(center + opening.halfAngle),
  ]
    .sort((a, b) => a - b)
    .filter((a, i, all) => !i || a - elementAt(all, i - 1) > 1e-10);
  const rings = [
    ...new Set([
      ...(lod === 2
        ? stations.filter((_, index) => ![1, 6, 12, 15, 17].includes(index))
        : stations
      ).map((s) => s[0]),
      ...(lod === 2 ? [-9.06, -8.14, 10.01, 11.17] : steps.map(([u]) => u)),
      opening.aft,
      opening.fore,
    ]),
  ].sort((a, b) => a - b);
  if (lod === 0) {
    // The tips turn faster than the body. Add tangent samples to those arcs,
    // never inside the mouth: both walls must still mate to exactly its rings.
    for (let i = rings.length - 1; i > 0; i--) {
      const a = elementAt(rings, i - 1),
        b = elementAt(rings, i);
      if ((a < opening.fore && b > opening.aft) || b - a < 0.15) continue;
      const n = Math.max(1, Math.ceil((quality * (b - a)) / (a >= 44 ? 0.8 : a >= 26 ? 1.9 : 3)));
      for (let j = 1; j < n; j++) rings.splice(i + j - 1, 0, mix(a, b, j / n));
    }
  }
  const vertices = rings.flatMap((u) => {
    if (u !== opening.aft && u !== opening.fore) return angles.map((a) => skinPoint(profile, u, a));
    const side = opening.side === "starboard" ? 1 : -1;
    const { bottom, top } = jamb(profile, u);
    return angles.map((a): Vec3 => {
      if (!aperture(profile, a)) return skinPoint(profile, u, a);
      const t = 0.5 + (side * normalize(a - center)) / (2 * opening.halfAngle);
      return [mix(bottom[0], top[0], t), mix(bottom[1], top[1], t), mix(bottom[2], top[2], t)];
    });
  });
  const plates: [number, number][] = [];
  const triangles: Surface["triangles"] = [];
  const stride = angles.length;
  for (let row = 0; row < rings.length - 1; row++) {
    const z = (elementAt(rings, row) + elementAt(rings, row + 1)) * 0.5;
    for (let j = 0; j < stride; j++) {
      const angle = (elementAt(angles, j) + (angles[j + 1] ?? 2 * Math.PI)) * 0.5;
      if (z > opening.aft && z < opening.fore && aperture(profile, angle)) continue;
      plates.push([z, angle]);
      const next = (j + 1) % stride;
      const a = row * stride + j,
        b = row * stride + next;
      triangles.push([a, b, a + stride], [b, b + stride, a + stride]);
    }
  }
  for (const row of [0, rings.length - 1]) {
    const centerVertex =
      vertices.push([0, stationAt(stations, elementAt(rings, row))[4] ?? 0, elementAt(rings, row)]) - 1;
    for (let j = 0; j < stride; j++) {
      const a = row * stride + j,
        b = row * stride + ((j + 1) % stride);
      triangles.push(row ? [centerVertex, a, b] : [centerVertex, b, a]);
    }
  }
  return { vertices, triangles, plates };
}

export function stationAt(stations: readonly Station[], z: number): Station {
  const next = stations.findIndex((s) => s[0] >= z);
  if (next < 0) return elementAt(stations, stations.length - 1);
  if (!next) return elementAt(stations, 0);
  const left = elementAt(stations, next - 1),
    right = elementAt(stations, next);
  const t = (z - left[0]) / (right[0] - left[0]);
  // Piecewise Hermite interpolation with a slope limiter preserves the
  // measured extrema. Keep the short aft shoulder transition linear to
  // preserve the break between the slender taper and the wider body.
  const span = right[0] - left[0];
  function ordinate(column: 1 | 2 | 3 | 4) {
    const a = left[column] ?? 0,
      b = right[column] ?? 0;
    if ((left[0] >= -32 && right[0] <= -22) || !t || t === 1) return mix(a, b, t);
    const d = (b - a) / span;
    const slope = (p: number) => (p * d <= 0 ? 0 : (2 * p * d) / (p + d));
    const prev = stations[next - 2],
      after = stations[next + 1];
    const m0 = prev ? slope((a - (prev[column] ?? 0)) / (left[0] - prev[0])) : d;
    const m1 = after ? slope(((after[column] ?? 0) - b) / (after[0] - right[0])) : d;
    return mix(a, b, t * t * (3 - 2 * t)) + span * t * (1 - t) * ((1 - t) * m0 - t * m1);
  }
  return [z, ordinate(1), ordinate(2), ordinate(3), ordinate(4)];
}

/**
 * Two structural cheeks, roof, floor and rear bulkhead; deliberately never
 * emits a solid quad across the external mouth. The separately rendered
 * visual sheet derives its corners from the same exterior registration.
 */
export function monCalBay(profile: CruiseProfile) {
  const { opening, stations, bulkhead } = profile;
  const side = opening.side === "starboard" ? 1 : -1;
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
    const { bottom, top } = jamb(profile, z);
    const inset = side * bulkhead * stationAt(stations, z)[1];
    // Keep the deck horizontal inboard while retaining the rake of each
    // jamb. Its bottom and top do not, in general, have the same Z.
    return {
      bottom,
      top,
      foot: [inset, bottom[1], bottom[2]] as Vec3,
      beam: [inset, top[1], top[2]] as Vec3,
    };
  }
  const rows = limits.map(row);
  const start = elementAt(rows, 0),
    end = elementAt(rows, rows.length - 1);
  quad(chamber, start.bottom, start.foot, start.beam, start.top, side === 1);
  quad(chamber, end.bottom, end.top, end.beam, end.foot, side === 1);
  for (let i = 1; i < rows.length; i++) {
    const a = elementAt(rows, i - 1),
      b = elementAt(rows, i);
    quad(chamber, a.bottom, b.bottom, b.foot, a.foot, side === 1);
    quad(chamber, a.top, a.beam, b.beam, b.top, side === 1);
    quad(chamber, a.foot, b.foot, b.beam, a.beam, side === 1);
    quad(field, a.bottom, a.top, b.top, b.bottom, side === -1);
  }
  const threshold = [
    (start.bottom[0] + end.bottom[0]) * 0.5,
    (start.bottom[1] + end.bottom[1]) * 0.5,
    (start.bottom[2] + end.bottom[2]) * 0.5,
  ] as Vec3;
  const width = opening.fore - opening.aft;
  const height = Math.min(...rows.map((x) => x.top[1] - x.bottom[1]));
  return {
    chamber,
    field,
    mouth: { position: threshold, outward: [side, 0, 0] as Vec3, width, height },
  };
}
