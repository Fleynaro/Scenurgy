import { isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { TerrainHeightSource } from "../../builders/tile";
import { signedNoise } from "../../terrain/relief";

/** Extension resource generation and geometry policy, separate from historical height pins. */
export const caveVersion = "nature:eroded-entrance/v1";
/** Dry and flood-stage reads belong to one pinned source. */
export interface CaveField extends TerrainHeightSource {
  /** @param x - Whole X metres. @param z - Whole Z metres. @returns Unclipped water potential (mm). */
  stageMm(x: number, z: number): number;
}
/** A closed, protected rectangle in tile-local metres; vertical ownership is conservative. */
export interface CaveProtection {
  /** Inclusive X minimum. */ readonly minX: number;
  /** Inclusive X maximum. */ readonly maxX: number;
  /** Inclusive Z minimum. */ readonly minZ: number;
  /** Inclusive Z maximum. */ readonly maxZ: number;
}
/** Caller must explicitly supply all protected columns. Unknown is never equivalent to dry. */
export interface CaveSurvey {
  /** Closed local columns occupied by other owners. */ readonly protected: readonly CaveProtection[];
  /** Negative reads require a complete context. */ readonly complete: boolean;
  /** Allow all, or restrict the search to one cardinal forward direction. */
  readonly toward?: "north" | "south" | "east" | "west";
}
/** Local right-handed frame (+v into the passage, +u across). */
export interface CaveSite {
  /** Exterior centre X in tile metres. */ readonly x: number;
  /** Exterior centre Z in tile metres. */ readonly z: number;
  /** Forward unit vector X. */ readonly dx: number;
  /** Forward unit vector Z. */ readonly dz: number;
  /** Existing central landing height, absolute metres. */ readonly top: number;
  /** Protected aperture floor height, absolute metres. */ readonly floor: number;
  /** Stable cropped seed for variations, never a feature identity. */ readonly seed: number;
}
const W = surfaceCellMetres;
/** @param s - Local placement. @param u - Transverse distance. @param v - Depth into the hill.
 * @returns Tile-local plan metres. A rotation, not a mirror, so face winding is unchanged. */
export function footprint(s: CaveSite, u: number, v: number): readonly [number, number] {
  return [s.x + u * s.dz + v * s.dx, s.z - u * s.dx + v * s.dz];
}
/** @param s - Local placement. @param x - Local X. @param z - Local Z.
 * @param margin - Nonnegative root/cover clearance in metres.
 * @returns Whether the proposed XZ point touches the rectangular open approach. */
export function inMouth(s: CaveSite, x: number, z: number, margin = 0): boolean {
  const u = (x - s.x) * s.dz - (z - s.z) * s.dx,
    v = (x - s.x) * s.dx + (z - s.z) * s.dz;
  return Math.abs(u) <= 8 + margin && v >= -margin && v <= 16 + margin;
}
/** @param field - Authorised terrain. @param cell - Owner.
 * @returns A sparse geological proposal. Does not imply permission or physical feasibility. */
export function caveCandidate(field: CaveField, cell: SurfaceCell): boolean {
  return signedNoise(Number.parseInt(field.digest.slice(0, 8), 16), 10, cell.x, cell.z, 1) < -0.66;
}

const directions = [
  { name: "north", dx: 0, dz: 1 },
  { name: "east", dx: 1, dz: 0 },
  { name: "south", dx: 0, dz: -1 },
  { name: "west", dx: -1, dz: 0 },
] as const;

/** @param field - Exact signed potential and height samples. @param cell - Signed owner.
 * @param grant - Complete, bounded prior survey. @param signal - Optional retirement fence.
 * @returns First witnessed arrangement, or undefined after bounded rejection (not global impossibility).
 * Walking downward into level ground and entering a naturally rising slope use the SAME clearance
 * check. No "mountain" category, fixed scene IDs or story eligibility tests are consulted. */
export function surveyCave(
  field: CaveField,
  cell: SurfaceCell,
  grant: CaveSurvey,
  signal?: AbortSignal,
): CaveSite | undefined {
  signal?.throwIfAborted();
  if (
    !isSurfaceCell(cell) ||
    !grant.complete ||
    grant.protected.length > 64 ||
    grant.protected.some(
      (p) =>
        ![p.minX, p.maxX, p.minZ, p.maxZ].every(Number.isFinite) ||
        p.minX > p.maxX ||
        p.minZ > p.maxZ,
    )
  )
    return;
  const ox = cell.x * W,
    oz = cell.z * W;
  const seed = Number.parseInt(field.digest.slice(8, 16), 16);
  const draw = signedNoise(seed, 11, cell.x, cell.z, 1);
  // Rotate the twelve independent poses, preserving the same candidate order at all LODs.
  const start = Math.floor(6 * (draw + 1));
  for (let attempt = 0; attempt < 12; attempt++) {
    signal?.throwIfAborted();
    const index = (start + attempt) % 12;
    const dir = directions[index % 4];
    if (!dir || (grant.toward && grant.toward !== dir.name)) continue;
    const { dx, dz } = dir,
      lateral = (Math.floor(index / 4) - 1) * 16;
    // At least 8 m from the edge (including the gate and tunnel cap).
    const x = 32 - 24 * dx + lateral * dz,
      z = 32 - 24 * dz - lateral * dx;
    const top = field.heightMm(ox + x, oz + z) / 1000;
    let site: CaveSite = {
      x,
      z,
      dx,
      dz,
      top,
      floor: top,
      seed: seed ^ Math.imul(cell.x, 127) ^ Math.imul(cell.z, 313),
    };
    const [ax, az] = footprint(site, -8, 0),
      [bx, bz] = footprint(site, 8, 40);
    if (
      grant.protected.some(
        (p) =>
          p.minX <= Math.max(ax, bx) &&
          p.maxX >= Math.min(ax, bx) &&
          p.minZ <= Math.max(az, bz) &&
          p.maxZ >= Math.min(az, bz),
      )
    )
      continue;
    // All 8/16/32-detail tile vertices in this envelope belong to the common
    // two-metre lattice. Interior tile faces are affine; corners bound all of
    // every retained roof triangle. Keep at least 0.7 m over the chamber crown.
    let ceiling = Infinity,
      stage = -Infinity,
      dry = true;
    for (let v = 0; v <= 40 && dry; v += 2)
      for (let u = -8; u <= 8; u += 2) {
        const [a, b] = footprint(site, u, v);
        const h = field.heightMm(ox + a, oz + b) / 1000,
          y = field.stageMm(ox + a, oz + b) / 1000;
        if (!Number.isFinite(h + y) || h - y < 0.25) {
          dry = false;
          break;
        }
        stage = Math.max(stage, y);
        if (v >= 16) ceiling = Math.min(ceiling, h);
      }
    // A perched stream above a gallery is not a dry guarantee. Do not
    // manufacture drainage; only accept a protected dry floor and roof.
    const floor = Math.min(top - 0.5, ceiling - 4.7);
    if (!dry || top - floor > 5.2 || floor - stage < 0.55 || floor < -3998 || top > 3998) continue;
    site = { ...site, floor };
    return Object.freeze(site);
  }
  return;
}
