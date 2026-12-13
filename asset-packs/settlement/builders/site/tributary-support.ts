import type { Cell } from "../../site/model";
import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { springSections } from "../../site/regions/tributary-reading";
import type { SiteGeometry } from "./stream";
/**
 * Identify only the owned quads incident to a new dry bank. Include the
 * other side of a page cut: that owner may have no wet face at all, but
 * contributes to the same native support at a station on its high edge.
 * Do not interpret baked tags or an unregistered plan as permission.
 * @param field - Exact re-opened spring.
 * @param cell - Signed page. @returns Relative dry corner witnesses and
 * their incident quads, or undefined for an untouched native page.
 */
export function tributaryBanks(field: SiteFrontier, cell: Cell) {
  const spans = springSections(field);
  if (!spans) throw Error("Unregistered tributary support");
  const quads = new Uint8Array(side * side);
  const dry = new Map<number, number>();
  for (const { b, branch } of spans) {
    if (!branch) continue;
    const u = b[0] - cell[0] * side,
      v = b[1] - cell[1] * side;
    if (u < -1 || u > side + 1 || v < -1 || v > side + 1) continue;
    for (let x = Math.max(0, u - 1); x <= Math.min(side, u + 1); x++)
      for (let z = Math.max(0, v - 1); z <= Math.min(side, v + 1); z++) {
        const t = field.sample(x + cell[0] * side, z + cell[1] * side);
        if (t.water) continue;
        if (t.road || t.bridge || t.excluded) throw Error("Occupied spring bank");
        dry.set(z * (side + 1) + x, Math.fround(t.y));
        for (let i = Math.max(0, x - 1); i <= x && i < side; i++)
          for (let j = Math.max(0, z - 1); j <= z && j < side; j++) quads[j * side + i] = 1;
      }
  }
  return dry.size ? { quads, dry } : undefined;
}
/** One side of an axial section. Coincident endpoints do not establish
 * continuity between them; a full chain of real upward wet edges must. */
interface Side {
  /** Lower longitudinal coordinate of the projected edge (metres). */ readonly start: number;
  /** Its upper coordinate, still in the local signed block. */ readonly end: number;
  /** Elevation at start in metres before Float32 upload. */ readonly lower: number;
  /** Elevation at end. May fall or rise with the sorted axis. */ readonly upper: number;
  /** Absolute lateral position in the local mesh. */ readonly cross: number;
  /** Contributions sorted by axial position after scanning. a and b are
   * the two ground coordinates, y and z their measured heights. */
  readonly spans: { a: number; b: number; y: number; z: number }[];
}

/** @param row - Transverse station, possibly the positive halo.
 * @param col - Smallest station on the span. @param alongX - Direction
 * of travel. @param plus - Higher-index side of the transverse axis.
 * @returns Page-local key for one owned bank side. */
const key = (row: number, col: number, alongX: boolean, plus: boolean) =>
  ((row * side + col) * 2 + Number(alongX)) * 2 + Number(plus);

/** @param section - One indexed ordered side of the wet centreline.
 * @returns Whether its edge heights agree with the physical grade,
 * abut without positive-length gaps or overlaps and never turn uphill. */
function complete(section: Side) {
  const { start, end, lower, upper, spans } = section;
  spans.sort((a, b) => a.a - b.a);
  let through = start,
    stage = Math.fround(lower);
  for (const { a, b, y, z } of spans) {
    if (a !== through || stage !== y || b <= a || b > end || (upper - lower) * (z - y) < 0)
      return false;
    // Interpolation and one Float32 rounding at at most 64 m. The
    // position used here has also crossed an independent Float32 wire.
    const expected = lower + ((b - start) / (end - start)) * (upper - lower);
    if (Math.abs(z - expected) > 0.000012) return false;
    through = b;
    stage = z;
  }
  return through === end && stage === Math.fround(upper);
}

/** @param field - Opened by the local installation, never reconstructed
 * from worker geometry. @param cell - Signed position of the received block.
 * @param mesh - Bounded indexed projection.
 * @returns Proof of both wetted sides for every tributary span and the
 * two main-channel spans that actually meet its junction. On a page
 * boundary each page pays only for its own incident quad. A station-only
 * test or native miss alone would accept a missing lip between stations.
 */
export function supportsTributary(field: SiteFrontier, cell: Cell, mesh: SiteGeometry) {
  const required = springSections(field);
  if (!required) return !field.plan.tributary;
  return supportsSections(field, cell, mesh, required);
}

interface WetLink {
  readonly a: Cell;
  readonly b: Cell;
  readonly first: number;
  readonly last: number;
}

/** @param field - Host-verified free course, not the sender's wet flags.
 * @param cell - One signed 8x8 block. @param mesh - Actual bounded transfer.
 * @returns Whether every admitted axial or elbow edge has all owned faces.
 * Include the high-side row and column: their incident quads on this page
 * must be proved here even when a different page owns their stations. */
export function supportsValleyCourse(field: SiteFrontier, cell: Cell, mesh: SiteGeometry) {
  if (field.valleyCourse !== "guides/v1") return false;
  // A dry page outside every reserved band needs no second pass. Include
  // the positive halo even if all 64 station centres on this page are dry.
  if (
    !field.ports.some((p) => {
      const axis = p.out[0] === 0 ? 1 : 0,
        cross = axis === 1 ? 0 : 1;
      const tip = cell[axis] * side + (p.out[axis] > 0 ? side : 0),
        lo = cell[cross] * side;
      return (
        (tip - p.at[axis]) * p.out[axis] > 0 &&
        lo <= p.at[cross] + p.swing &&
        lo + side >= p.at[cross] - p.swing
      );
    })
  )
    return true;
  const required: WetLink[] = [];
  const width = side + 1;
  const x = cell[0] * side,
    z = cell[1] * side;
  const tiles = Array.from({ length: width * width }, (_, i) =>
    field.sample(x + (i % width), z + Math.floor(i / width)),
  );
  for (let j = 0; j <= side; j++)
    for (let i = 0; i <= side; i++) {
      const k = j * width + i,
        a = tiles[k];
      if (!a?.port || !a.water) continue;
      for (const [dx, dz] of [
        [1, 0],
        [0, 1],
      ] as const) {
        if (i + dx > side || j + dz > side) continue;
        const b = tiles[k + dx + dz * width];
        if (!b) return false;
        if (a.port !== b.port) continue;
        if (!b.water || a.y !== b.y) return false;
        required.push({ a: [x + i, z + j], b: [x + i + dx, z + j + dz], first: a.y, last: b.y });
      }
    }
  return supportsSections(field, cell, mesh, required);
}

function supportsSections(
  field: SiteFrontier,
  cell: Cell,
  mesh: SiteGeometry,
  required: readonly WetLink[],
) {
  const sides = new Map<number, Side>();
  const pitch = field.plan.cellSize;
  // V1 is centred at the block's geometric centre. Round only the
  // final position, exactly as the upload does, never the global index.
  const metre = (i: number) => Math.fround((i + 0.5 - side / 2) * pitch);
  for (const { a, b, first, last } of required) {
    const alongX = a[0] !== b[0],
      axis = alongX ? 0 : 1,
      cross = alongX ? 1 : 0;
    const ascending = a[axis] < b[axis];
    const row = a[cross] - cell[cross] * side,
      col = Math.min(a[axis], b[axis]) - cell[axis] * side;
    if (col < 0 || col >= side || row < 0 || row > side) continue;
    for (const plus of [true, false]) {
      if (plus ? row === side : row === 0) continue;
      sides.set(key(row, col, alongX, plus), {
        start: metre(col),
        end: metre(col + 1),
        cross: metre(row),
        lower: ascending ? first : last,
        upper: ascending ? last : first,
        spans: [],
      });
    }
  }
  if (!sides.size) return true;
  for (const b of mesh.batches) {
    if (b.material !== "water") continue;
    const p = b.positions;
    for (const part of b.parts) {
      if (
        part.owner !== null ||
        !(part.part === "water" || part.part === "shallows" || part.part === "cascade")
      )
        continue;
      for (let k = part.firstFace * 3; k < (part.firstFace + part.faceCount) * 3; k += 3) {
        for (let e = 0; e < 3; e++) {
          const i = 3 * Number(b.indices[k + e]),
            j = 3 * Number(b.indices[k + ((e + 1) % 3)]),
            m = 3 * Number(b.indices[k + ((e + 2) % 3)]);
          const alongX = p[i + 2] === p[j + 2];
          if (!alongX && p[i] !== p[j]) continue;
          const axis = alongX ? 0 : 2,
            cross = 2 - axis;
          const a = Number(p[i + axis]),
            c = Number(p[j + axis]),
            v = Number(p[i + cross]);
          const r = Math.round(v / pitch + side / 2 - 0.5);
          const col = Math.floor((a + c) / (2 * pitch) + side / 2 - 0.5);
          if (col < 0 || col >= side || r < 0 || r > side) continue;
          const d = Number(p[m + cross]) - v;
          const s = sides.get(key(r, col, alongX, d > 0));
          if (!s || s.cross !== v) continue;
          // The third vertex must be strictly off the centreline,
          // and its emitted face must be visible from above.
          if (!(d * (c - a) * (alongX ? -1 : 1) > 0) || s.spans.length >= 8) return false;
          s.spans.push({
            a: Math.min(a, c),
            b: Math.max(a, c),
            y: Number(p[(a < c ? i : j) + 1]),
            z: Number(p[(a < c ? j : i) + 1]),
          });
        }
      }
    }
  }
  return [...sides.values()].every(complete);
}
