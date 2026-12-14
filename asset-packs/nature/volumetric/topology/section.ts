import { ContractFault, parseLocalId } from "@scenurgy/contracts";
import { cellIndex } from "../contract";
import type { SubtractiveVolume } from "../contract";
import type { DecodedVolume } from "../readback";
import { refused, networkLimits } from "./contract";
import type { ChamberFootprint, ChamberNetworkQuery, ChamberNetworkResult } from "./contract";

// Keep the typed readonly element contract when testing a detached list at runtime.
const isList = (value: unknown): boolean => Array.isArray(value);
/** @param value - An entry arriving across a typed-but-detached boundary. @returns Whether fields can be inspected. */
const isObject = (value: unknown): boolean => typeof value === "object" && value !== null;
/** Check detached runtime values without widening typed readonly room arrays to `any[]`.
 * @param value - Candidate corner. @returns Whether both real (non-hole) entries are cell indices. */
const cellCorner = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length === 2 &&
  Number.isSafeInteger(value[0]) &&
  Number.isSafeInteger(value[1]);
/** @param value - Untrusted element before deterministic role sorting. @returns Whether reading its label is safe. */
const labelled = (value: unknown): boolean =>
  typeof value === "object" && value !== null && "id" in value && typeof value.id === "string";
type Failure = Exclude<ChamberNetworkResult, { kind: "Verified" }>;
export interface SurveyedSection {
  readonly kind: "Section";
  readonly chambers: readonly ChamberFootprint[];
  /** Zero rock, -1 yet-unassigned air, 1-based chamber labels. Local scratch; never World state. */
  readonly labels: Int16Array;
}

/** @param q - Granted voxel grid. @param r - Chamber roles and optional graph predicates.
 * @param decoded - Occupied cells independently recovered from the complete physical boundary.
 * @returns An exhaustive partition of ONE closed level, or a refusal if another route might exist.
 * In particular an open boundary, a shaft or a second air band must NOT silently be discarded. */
export function surveySection(
  q: SubtractiveVolume,
  r: ChamberNetworkQuery,
  decoded: DecodedVolume,
): SurveyedSection | Failure {
  if (r.frame !== q.frame || r.sourcePin !== q.sourcePin)
    return { kind: "Rejected", reason: "Provenance" };
  if (!isList(r.chambers) || !r.chambers.length) return refused("Unknown", "NetworkScope");
  if (r.chambers.length > networkLimits.chambers)
    return { kind: "BudgetExceeded", reason: "Budget" };
  const [nx, ny, nz] = q.size;
  if (
    ![r.floorCell, r.ceilingCell, r.widthMm, r.heightMm].every(Number.isSafeInteger) ||
    r.floorCell < 1 ||
    r.ceilingCell <= r.floorCell ||
    r.ceilingCell >= ny ||
    r.widthMm <= 0 ||
    r.heightMm <= 0 ||
    (r.cycles &&
      (!Number.isSafeInteger(r.cycles.min) ||
        !Number.isSafeInteger(r.cycles.max) ||
        r.cycles.min < 0 ||
        r.cycles.max < r.cycles.min))
  )
    return refused("Unknown", "NetworkScope");
  if (r.heightMm > (r.ceilingCell - r.floorCell) * q.cellMm)
    return refused("Rejected", "RoomFootprint");
  const labels = new Int16Array(nx * nz);
  for (let z = 0; z < nz; z++)
    for (let x = 0; x < nx; x++) {
      const open = decoded.occupied[cellIndex(q.size, x, r.floorCell, z)] === 0;
      for (let y = 0; y < ny; y++) {
        const shouldBeVoid = open && y >= r.floorCell && y < r.ceilingCell;
        if ((decoded.occupied[cellIndex(q.size, x, y, z)] === 0) !== shouldBeVoid)
          return refused("Unknown", "UnsupportedVoid");
      }
      if (open && (x === 0 || z === 0 || x === nx - 1 || z === nz - 1))
        return refused("Unknown", "UnsupportedVoid");
      if (open) labels[x + nx * z] = -1;
    }
  // A chamber is a measured rectangular role, not a flood seed that absorbs arbitrary corridors.
  // Every named cell must be fully empty and have exactly one owner. Order has no semantic meaning.
  if (!Array.from(r.chambers).every(labelled)) return refused("Unknown", "NetworkScope");
  const rooms = [...r.chambers].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const identities = new Set<string>();
  for (const [i, room] of rooms.entries()) {
    try {
      parseLocalId(room.id, "/section/chamber");
    } catch (error) {
      if (error instanceof ContractFault) return refused("Unknown", "NetworkScope");
      throw error;
    }
    if (identities.has(room.id)) return refused("Unknown", "NetworkScope");
    identities.add(room.id);
    if (
      ![room.min, room.max].every(cellCorner) ||
      room.min[0] < 1 ||
      room.min[1] < 1 ||
      room.max[0] >= nx ||
      room.max[1] >= nz ||
      room.min[0] >= room.max[0] ||
      room.min[1] >= room.max[1]
    )
      return refused("Unknown", "NetworkScope");
    if (Math.min(room.max[0] - room.min[0], room.max[1] - room.min[1]) * q.cellMm < r.widthMm)
      return refused("Rejected", "RoomFootprint");
    for (let z = room.min[1]; z < room.max[1]; z++)
      for (let x = room.min[0]; x < room.max[0]; x++) {
        const at = x + nx * z;
        if (labels[at] !== -1) return refused("Rejected", "RoomFootprint");
        labels[at] = i + 1;
      }
  }
  if (r.relations !== undefined && !isList(r.relations)) return refused("Unknown", "NetworkScope");
  if ((r.relations?.length ?? 0) > networkLimits.relations)
    return { kind: "BudgetExceeded", reason: "Budget" };
  for (const relation of r.relations ?? []) {
    if (
      !isObject(relation) ||
      !identities.has(relation.from) ||
      !identities.has(relation.to) ||
      relation.from === relation.to
    )
      return refused("Unknown", "NetworkScope");
    switch (relation.kind) {
      case "through":
        if (
          !identities.has(relation.through) ||
          relation.through === relation.from ||
          relation.through === relation.to
        )
          return refused("Unknown", "NetworkScope");
        break;
      case "passageCount":
        if (
          !Number.isSafeInteger(relation.min) ||
          !Number.isSafeInteger(relation.max) ||
          relation.min < 0 ||
          relation.max < relation.min
        )
          return refused("Unknown", "NetworkScope");
        break;
      default:
        // Runtime callers cannot opt into an unknown geometric predicate by omitting its checker.
        return refused("Unknown", "NetworkScope");
    }
  }
  // A direct unmeasured room seam would be an unenumerated second connection. Refuse this
  // specialization rather than missing an edge when a host supplies adjacent room footprints.
  for (let z = 1; z < nz - 1; z++)
    for (let x = 1; x < nx - 1; x++) {
      const at = x + z * nx,
        a = Number(labels[at]);
      if (a > 0 && [Number(labels[at + 1]), Number(labels[at + nx])].some((b) => b > 0 && b !== a))
        return refused("Unknown", "UnresolvedPassage");
    }
  return { kind: "Section", chambers: rooms, labels };
}

/** @param at - In-bounds linear index. @param nx - Section width. @param count - Total cells.
 * @returns Cardinal neighbors in a stable order; no wrap between the last column and next row. */
function neighbors(at: number, nx: number, count: number): readonly number[] {
  return [at % nx ? at - 1 : -1, at % nx < nx - 1 ? at + 1 : -1, at - nx, at + nx].filter(
    (v) => v >= 0 && v < count,
  );
}

/** @param start - First unassigned air cell. @param tag - Unique negative label for this passage.
 * @param nx - Grid width. @param labels - Complete band including room identities and closed border.
 * @returns Two room identities for an independently recognized corridor, or undefined for a
 * junction/hole/ambiguous contact. The flood consults final topological occupancy, not input edges. */
export function traceConnector(
  start: number,
  tag: number,
  nx: number,
  labels: Int16Array,
): readonly [number, number] | undefined {
  type Mouth = { side: number; low: number; high: number; count: number };
  const mouths = new Map<number, Mouth>(),
    cells = [start];
  labels[start] = tag;
  for (let i = 0; i < cells.length; i++) {
    const at = Number(cells[i]);
    for (const next of neighbors(at, nx, labels.length)) {
      const room = Number(labels[next]);
      if (room === -1) {
        labels[next] = tag;
        cells.push(next);
        continue;
      }
      if (room <= 0) continue;
      const side = next - at,
        along = Math.abs(side) === 1 ? Math.floor(at / nx) : at % nx,
        old = mouths.get(room);
      if (!old) mouths.set(room, { side, low: along, high: along, count: 1 });
      else {
        // Two disjoint mouths into the same room also make a loop. Do not contract them into
        // one invisible connection or silently accept the wrong number of independent cycles.
        if (old.side !== side) return undefined;
        old.low = Math.min(old.low, along);
        old.high = Math.max(old.high, along);
        old.count++;
      }
    }
  }
  const [a, b] = [...mouths.keys()].sort((x, y) => x - y);
  if (
    a === undefined ||
    b === undefined ||
    mouths.size !== 2 ||
    [...mouths.values()].some((m) => m.high - m.low + 1 !== m.count)
  )
    return undefined;
  // A wide or bent corridor is contractible only if it does not itself enclose a solid island.
  // A 4-connected complement is intentionally conservative at diagonal pinches. The solid
  // border makes cell zero an exterior seed. Ignore other passage tags in this one-hole test.
  const outside = [0],
    seen = new Uint8Array(labels.length);
  seen[0] = 1;
  for (let i = 0; i < outside.length; i++)
    for (const n of neighbors(Number(outside[i]), nx, labels.length)) {
      if (!seen[n] && labels[n] !== tag) {
        seen[n] = 1;
        outside.push(n);
      }
    }
  return outside.length + cells.length === labels.length ? [a, b] : undefined;
}
