import type { Cell, SitePlacement, SitePlan, SiteTurn } from "../../site/model";
import { sitePathLiftM, sitePedestrian } from "../../site/model";
import { roadSection } from "../../site/road-profile";
import type { SiteFabrication } from "./fabrication";
import { Stock, type SiteGeometry, type SitePoint } from "./stream";

/** A registration contract, not a nominal setback. Door cheek or leaf surfaces
 * establish a vertical threshold. The top and outer edge of a bearing panel
 * establish a landing. Suppliers select their actual persistent feature slots. */
export interface SiteFrontage {
  readonly kind: "door" | "landing";
  readonly member: (slot: string) => boolean;
  /** Optional masonry edges of the ground-facing exterior, not its roof or canopy. */
  readonly wall?: (slot: string) => boolean;
}

const lane = "frontage.walk";
const tolerance = 0.00002;
const clearance = sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;

/** @param at - Fixed parcel centre. @param depth - Odd local depth in cells.
 * @param turn - Exact access orientation. @param size - Survey width.
 * @returns The one boundary station used by both placement proof and emission. */
export function frontageStation(at: Cell, depth: number, turn: SiteTurn, size: number) {
  const distance = (depth + 1) / 2;
  const x = at[0] + (turn === 1 ? distance : turn === 3 ? -distance : 0);
  const z = at[1] + (turn === 0 ? distance : turn === 2 ? -distance : 0);
  return x < 0 || z < 0 || x >= size || z >= size ? -1 : z * size + x;
}

/** @param item - Placed stock, not a desired or hinted street direction.
 * @param plan - Verified survey of the final network. @returns True only at
 * a dry, clear, same-grade pavement terminal. A bare reservation never creates
 * a spurious road, and a bridge cannot borrow a landing on unverified soil. */
export function hasFrontage(item: SitePlacement, plan: SitePlan): boolean {
  if (!item.entrance) return false;
  const i = frontageStation(item.at, item.depth, item.turn, plan.size);
  if (i < 0) return false;
  const tile = plan.tiles[i];
  return (
    !!tile?.road &&
    !tile.water &&
    !tile.bridge &&
    !tile.excluded &&
    !tile.rock &&
    !tile.vegetation &&
    Math.abs(tile.y - item.y) < tolerance
  );
}

/** Bounded local gauge. Read only the designated functional surfaces. Overhanging
 * roofs, trim, wheel flanges and guard bollards are not pavement endpoints. */
class Mouth {
  private left = Infinity;
  private right = -Infinity;
  private top = -Infinity;
  private bottom = Infinity;
  private first = Infinity;
  private last = -Infinity;
  constructor(readonly source: SiteFrontage) {}

  /** @param p - One referenced vertex, local datum in metres. */
  add([x, y, z]: SitePoint) {
    this.left = Math.min(this.left, x);
    this.right = Math.max(this.right, x);
    this.bottom = Math.min(this.bottom, y);
    this.top = Math.max(this.top, y);
    this.first = Math.min(this.first, z);
    this.last = Math.max(this.last, z);
  }

  /** @param step - Resolution of the actual road on the other side of the seam.
   * @param depth - Length of the reserved, level parcel. @returns The upward
   * winding of the complete walking face, or refuses an unusable registration.
   * Both cross-sections straddle the local access ray with a full walker's
   * clearance. Their convex hull therefore stays inside that graded strip. */
  outline(step: number, depth: number): readonly SitePoint[] {
    const door = this.source.kind === "door";
    const target = door ? this.first : this.last;
    const height = door ? sitePathLiftM : this.top;
    const end = depth / 2,
      outer = roadSection(step).pathHalf;
    const inner = Math.min(1.05, Math.min(this.right, -this.left) - 0.05);
    if (
      !Number.isFinite(target + height + inner + end + outer) ||
      Math.abs(this.bottom) > tolerance ||
      (door && this.top < sitePedestrian.height + sitePedestrian.skinMetres) ||
      inner < clearance ||
      target <= 0 ||
      end - target < 0.02 ||
      height <= 0 ||
      Math.abs(height - sitePathLiftM) > (end - target) * sitePedestrian.maxGrade
    )
      throw RangeError("Unusable physical site entrance");
    return [
      [-inner, height, target],
      [-outer, sitePathLiftM, end],
      [outer, sitePathLiftM, end],
      [inner, height, target],
    ];
  }
}

/** @param frame - Rotated World frame. @param stock - Same native fabrication
 * submitted for projection. @param port - Concrete family registration.
 * @param step - Cell pitch. @param depth - Reserved metric depth.
 * @param support - Optional paving/rail builder. Slabs are forwarded once,
 * with their local coordinates measured before the World transform. Doors
 * instead resolve from the SDK's indexed slot partitions at this exact LOD. */
export function paveFrontage(
  frame: Stock,
  stock: SiteFabrication,
  port: SiteFrontage,
  step: number,
  depth: number,
  support?: (frame: Stock) => void,
): void {
  const mouth = new Mouth(port);
  if (support) {
    const observer = new Stock(
      {
        detail: frame.mesh.detail,
        face(owner, part, mat, tint, points, normals, colours) {
          if (owner !== frame.owner || normals || colours)
            throw Error("Invalid site landing stock");
          if (port.member(part)) for (const point of points) mouth.add(point);
          frame.face(part, mat, tint, ...points);
        },
      },
      frame.owner,
      [0, 0, 0],
    );
    support(observer);
  }
  if (port.kind === "door") {
    const [dx, dy, dz] = stock.offset ?? [0, 0, 0];
    for (const batch of stock.geometry)
      for (const run of batch.surfaces) {
        if (!port.member(run.slot)) continue;
        for (let i = run.firstIndex; i < run.firstIndex + run.indexCount; i++) {
          const vertex = batch.indices[i];
          if (vertex === undefined) throw RangeError("Missing entrance triangle");
          const x = batch.positions[vertex * 3],
            y = batch.positions[vertex * 3 + 1],
            z = batch.positions[vertex * 3 + 2];
          if (x === undefined || y === undefined || z === undefined)
            throw RangeError("Missing entrance vertex");
          mouth.add([x + dx, y + dy, z + dz]);
        }
      }
  }
  // The full reservation includes this face even where no walk was requested.
  // Mark only its emission, not its name: other stock can reuse a part label.
  frame.mesh.face(
    frame.owner,
    lane,
    "stone",
    0xa5a499,
    mouth.outline(step, depth).map((point) => frame.point(point)),
    undefined,
    undefined,
    true,
  );
}

/** @param mesh - Isolated measured owner, after native projection and batching.
 * @param port - Supplier's own declaration. @param depth - Actual metric parcel
 * depth. @returns Whether the final indexed pavement joins the actual physical
 * mouth to both rims of the adjacent dry station. Missing, repeated, translated,
 * inverted and one-sided walks fail even when their whole-object AABB fits. */
export function verifyFrontage(mesh: SiteGeometry, port: SiteFrontage, depth: number): boolean {
  const mouth = new Mouth(port),
    walk: SitePoint[] = [];
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      const road = run.part === lane;
      if (!road && !port.member(run.part)) continue;
      if (road && (batch.material !== "stone" || run.faceCount !== 2 || walk.length)) return false;
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
        const v = batch.indices[i];
        if (v === undefined) return false;
        const x = batch.positions[v * 3],
          y = batch.positions[v * 3 + 1],
          z = batch.positions[v * 3 + 2];
        if (x === undefined || y === undefined || z === undefined) return false;
        if (road) walk.push([x, y, z]);
        else mouth.add([x, y, z]);
      }
    }
  if (walk.length !== 6) return false;
  const expected = mouth.outline(mesh.coverage.cellSize, depth);
  return [0, 1, 2, 0, 2, 3].every((j, i) => {
    const a = expected[j],
      b = walk[i];
    return (
      a &&
      b &&
      Math.abs(a[0] - b[0]) < tolerance &&
      Math.abs(a[1] - b[1]) < tolerance &&
      Math.abs(a[2] - b[2]) < tolerance
    );
  });
}
