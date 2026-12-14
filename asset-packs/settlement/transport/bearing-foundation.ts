import {
  meshLimits,
  readFaces,
  type Face,
  type HorizontalPatch,
  type MeshRefusal,
  type RouteMesh,
} from "@scenurgy/generation/routes/mesh";
import { literalFaces, literalScale, literalTick } from "./literal-faces";

/** A bearing can use a finer measured soil representation without allowing finer stock. */
export const exactGroundProof = "exact-dyadic-ground/v1";
export type FoundationProof = typeof exactGroundProof;

export type FoundationScale = number;
interface GroundFaces {
  readonly faces: readonly Face[];
  readonly scale: FoundationScale;
}
const radiusM = meshLimits.maxLocalTicks / meshLimits.ticksPerMetre;
const radius = radiusM * literalScale;
const exterior = { x0: -radius, x1: radius, z0: -radius, z1: radius };

/** At least one exact cross-product component must be nonzero. The fine footprint
 * decoder already computes the sign of the vertical one. Unlike a 2D footprint
 * reader, foundation admission also refuses a degenerate triangle anywhere in the read. */
function valid(face: Face) {
  if (face.normal[1]) return true;
  const [a, b, c] = face.points;
  const x = BigInt(b[0] - a[0]),
    y = BigInt(b[1] - a[1]),
    z = BigInt(b[2] - a[2]),
    u = BigInt(c[0] - a[0]),
    v = BigInt(c[1] - a[1]),
    w = BigInt(c[2] - a[2]);
  return y * w !== z * v || x * v !== y * u;
}

/** Only the external ground stream may use a finer exact basis. Missing data,
 * structural invalidity and broad reads are not exceptions. Keep the legacy
 * fast path plus its full-input and metric bounds; re-decode the original,
 * unchanged Float32 coordinates, never a quantized or selectively omitted mesh. */
export function readBearingFoundation(
  mesh: RouteMesh | undefined,
  permitFine: boolean,
): GroundFaces | MeshRefusal {
  const first = readFaces(mesh, [0, 0, 0]);
  if (typeof first !== "string") return { faces: first, scale: meshLimits.ticksPerMetre };
  if (
    first !== "InvalidMesh" ||
    !permitFine ||
    !(mesh?.positions instanceof Float32Array) ||
    !(mesh.positions.buffer instanceof ArrayBuffer) ||
    mesh.positions.length > meshLimits.vertices * 3
  )
    return first;
  let offGrid = false;
  for (const coord of mesh.positions) {
    if (Math.abs(coord) > radiusM || literalTick(coord) === undefined) return "InvalidMesh";
    if (!Number.isSafeInteger(coord * meshLimits.ticksPerMetre)) offGrid = true;
  }
  if (!offGrid) return first;
  const decoded = literalFaces(mesh, exterior, meshLimits.faces);
  if (typeof decoded === "string") return decoded === "BudgetExceeded" ? decoded : "InvalidMesh";
  if (decoded.faces.length !== decoded.examined || !decoded.faces.every(valid))
    return "InvalidMesh";
  return { faces: decoded.faces, scale: literalScale };
}

/** Input stock axes are already on the eighth-metre lattice. Convert those
 * coordinates to the evidence stream; never the other way around. */
export function foundationTicks(oldTicks: number, scale: GroundFaces["scale"]) {
  return scale === meshLimits.ticksPerMetre
    ? oldTicks
    : (oldTicks / meshLimits.ticksPerMetre) * scale;
}

export function foundationElevationMm(tick: number, scale: GroundFaces["scale"]) {
  return scale === meshLimits.ticksPerMetre ? tick / 2 : (tick / scale) * 1000;
}

export function foundationRect(rect: HorizontalPatch, scale: GroundFaces["scale"]) {
  const { x0, x1, z0, z1 } = rect;
  return {
    x0: foundationTicks(x0, scale),
    x1: foundationTicks(x1, scale),
    z0: foundationTicks(z0, scale),
    z1: foundationTicks(z1, scale),
  };
}

export const isFineFoundation = ({ scale }: GroundFaces) => scale === literalScale;
