import type { Vec3 } from "@scenurgy/contracts";
import type { Cell, SitePlan } from "../../site/model";
import { roadSection, roadSurface } from "../../site/road-profile";

const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const quantum = 125;
const token = /^site-free\/1:(\d{1,2}):(\d{1,2}):([0-3]):(\d{3,4}):(\d{3,5}):(\d{4})$/u;
type Profile = {
  readonly widthMm: number;
  readonly headroomMm: number;
  readonly landingMm: number;
};
type Aperture = Profile & {
  readonly at: Cell;
  readonly turn: number;
};

/** Deliberately bounded local goal. Missing address means one uniquely
 * possible signed terminal, never silently selecting between branches. */
export type LiteralTerminalRequirement = Partial<Profile> & {
  readonly station?: Cell;
  readonly gradePermille: number;
};

const lattice = (n: number) => Number.isSafeInteger(n) && n % quantum === 0;
const profileFits = (p: Profile) =>
  lattice(p.widthMm / 2) &&
  p.widthMm >= 500 &&
  p.widthMm <= 4000 &&
  lattice(p.headroomMm) &&
  p.headroomMm >= 125 &&
  p.headroomMm <= 16000 &&
  lattice(p.landingMm) &&
  p.landingMm >= 1000 &&
  p.landingMm <= 8000;
const gradeFits = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= 1000;

/** Encode only the station, side and normalized stock envelope. The old
 * string remains opaque to legacy readers and never carries World authority. */
function encode(a: Aperture) {
  return ["site-free/1", ...a.at, a.turn, a.widthMm, a.headroomMm, a.landingMm].join(":");
}

/** @param wire - Exact archived aperture. @returns A canonical opt-in
 * nomination only. No new interpretation for older opaque names. */
export function decodeIndexedLiteralSiteAperture(wire: string): Aperture | undefined {
  const match = token.exec(wire);
  if (!match) return;
  const row = {
    at: [Number(match[1]), Number(match[2])] as const,
    turn: Number(match[3]),
    widthMm: Number(match[4]),
    headroomMm: Number(match[5]),
    landingMm: Number(match[6]),
  };
  return profileFits(row) && encode(row) === wire ? row : undefined;
}

/** @param plan - Actually restored Site. @param at - Col/row in that survey.
 * @returns The direction away from the single dry paved neighbour at a truly
 * interior hub. A rim, a turn, a crossing and a junction cannot extend this way. */
function freeSide(plan: SitePlan, [x, z]: Cell) {
  const { size, tiles } = plan;
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(z) ||
    x < 1 ||
    z < 1 ||
    x >= size - 1 ||
    z >= size - 1
  )
    return;
  const hub = tiles[z * size + x];
  if (!hub?.road || hub.water || hub.bridge || hub.excluded) return;
  let turn: number | undefined;
  for (const [i, [dx, dz]] of directions.entries()) {
    const peer = tiles[(z + dz) * size + x + dx];
    if (!peer?.road) continue;
    if (peer.water || peer.bridge || turn !== undefined) return;
    turn = (i + 2) % 4;
  }
  return turn;
}

/** @param plan - Independently recovered survey. @param a - Normalized
 * address/profile. @param grade - Max grade in parts per thousand.
 * @returns One nomination in the original frame, not physical proof.
 * The independent verifier must still cover the complete indexed collars,
 * refuse continuing pavement, and measure the actual exact bedding plane. */
export function projectIndexedLiteralSiteAperture(plan: SitePlan, a: Aperture, grade: number) {
  if (!profileFits(a) || !gradeFits(grade) || freeSide(plan, a.at) !== a.turn) return;
  const side = directions[a.turn];
  const tile = plan.tiles[a.at[1] * plan.size + a.at[0]];
  if (!side || !tile) return;
  const pitch = plan.cellSize;
  const half = roadSection(pitch).pathHalf;
  const centre = (i: number) => (i + 0.5 - plan.size / 2) * pitch;
  const [dx, dz] = side;
  const axis = dx ? 0 : 2,
    cross = axis === 0 ? 2 : 0,
    sign = dx || dz;
  const fromM: [number, number, number] = [
    centre(a.at[0]),
    Math.fround(roadSurface(tile.y, false)),
    centre(a.at[1]),
  ];
  if (a.widthMm > half * 2000) return;
  // The retained hub is captured in its own original Float32 basis. Only
  // the novel stock target uses the 125 mm grid; do not snap the original.
  fromM[axis] = Math.fround(fromM[axis] + sign * half);
  const bedMm = tile.y * 1000;
  if (!lattice(bedMm) || !lattice(fromM[cross] * 1000)) return;
  const cap = bedMm + quantum;
  const run = Math.max(1500, (Math.abs(cap - fromM[1] * 1000) * 1000) / grade);
  const toMm: [number, number, number] = [fromM[0] * 1000, cap, fromM[2] * 1000];
  toMm[axis] = sign * Math.ceil((sign * toMm[axis] + run) / quantum) * quantum;
  const landingEndMm: [number, number, number] = [...toMm];
  landingEndMm[axis] += sign * a.landingMm;
  const extent = Math.min(64, (plan.size * pitch) / 2);
  // Both cut collars remain within the original signed body. Under an
  // unknown outside owner, no terminal nomination can become authority.
  const shoulder = a.widthMm / 2000 + 0.125;
  const endpoint: Vec3 = [landingEndMm[0] / 1000, cap / 1000, landingEndMm[2] / 1000];
  if (
    Math.abs(toMm[axis] / 1000 - fromM[axis]) > 8 ||
    [fromM, endpoint].some(
      (p) => Math.abs(p[0]) + shoulder > extent || Math.abs(p[2]) + shoulder > extent,
    )
  )
    return;
  return {
    literal: {
      fromM,
      toMm,
      landingEndMm,
      bedM: tile.y,
      widthMm: a.widthMm,
      headroomMm: a.headroomMm,
      landingThicknessMm: quantum,
    },
    min: [
      Math.min(fromM[0], endpoint[0]) - shoulder,
      Math.min(fromM[2], endpoint[2]) - shoulder,
    ] as const,
    max: [
      Math.max(fromM[0], endpoint[0]) + shoulder,
      Math.max(fromM[2], endpoint[2]) + shoulder,
    ] as const,
  };
}

/** @param plan - Checked original Site. @param goal - Finite local road
 * requirement. @returns Its only projectable nominal aperture, or no
 * selection. A physically untested alternative is never a verified terminal. */
export function nominateIndexedLiteralSiteAperture(
  plan: SitePlan,
  goal: LiteralTerminalRequirement,
) {
  const { station, gradePermille } = goal;
  const stock = {
    widthMm: goal.widthMm ?? 1000,
    headroomMm: goal.headroomMm ?? 3000,
    landingMm: goal.landingMm ?? 2500,
  };
  if (!profileFits(stock) || !gradeFits(gradePermille)) return;
  const make = (at: Cell): Aperture | undefined => {
    const turn = freeSide(plan, at);
    if (turn === undefined) return;
    const value = { ...stock, at, turn };
    return projectIndexedLiteralSiteAperture(plan, value, gradePermille) ? value : undefined;
  };
  let aperture: Aperture | undefined;
  if (station !== undefined) {
    aperture = make(station);
  } else {
    // Independent of mesh order. Do not promote a second possible side to
    // an implicit output authorization; the host can review an exact pin.
    for (let z = 1; z < plan.size - 1; z++)
      for (let x = 1; x < plan.size - 1; x++) {
        const candidate = make([x, z]);
        if (!candidate) continue;
        if (aperture) return;
        aperture = candidate;
      }
  }
  return aperture ? { key: encode(aperture), at: aperture.at } : undefined;
}

/** @param plan - An admitted, bounded, retained survey (unchanged).
 * @param station - The hub of the road passing underneath the desired link.
 * @param lowerAxis - Along the existing road: 0 = X, 1 = Z.
 * @returns Two candidate ends in increasing upper-axis order. They are
 * addresses, NOT certified pavement. The first occupied station on either
 * approach is an absolute stop: even if its direction or degree is wrong,
 * looking beyond it would require the right to pave through an old road.
 * This takes at most one line of the survey, not a Cartesian product. */
export function opposedSiteStubs(
  plan: SitePlan,
  station: Cell,
  lowerAxis: 0 | 1,
): readonly [Cell, Cell] | undefined {
  const { size, tiles } = plan;
  if (
    !Number.isSafeInteger(size) ||
    size < 3 ||
    size > 48 ||
    tiles.length !== size * size ||
    ![0, 1].includes(lowerAxis) ||
    !station.every((n) => Number.isSafeInteger(n) && n > 0 && n < size - 1)
  )
    return;
  const centre = tiles[station[1] * size + station[0]];
  if (!centre?.road || centre.bridge || centre.water || centre.excluded) return;
  const cross = lowerAxis === 0 ? 1 : 0;
  const next = (sign: -1 | 1): Cell | undefined => {
    for (let u = station[cross] + sign; u > 0 && u < size - 1; u += sign) {
      const at: Cell = lowerAxis === 0 ? [station[0], u] : [u, station[1]];
      const tile = tiles[at[1] * size + at[0]];
      if (!tile || tile.water || tile.bridge || tile.excluded) return;
      if (!tile.road) continue;
      const turn = freeSide(plan, at);
      return turn !== undefined && directions[turn]?.[cross] === -sign ? at : undefined;
    }
    return;
  };
  const a = next(-1),
    b = next(1);
  return a && b ? [a, b] : undefined;
}
