import { rotateVector } from "@scenurgy/asset-sdk";
import { panelApproachLead } from "./entrances";
import type { BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import type { Shape, V } from "@scenurgy/buildings-pack/houses/draft";
import { rotation } from "@scenurgy/buildings-pack/houses/mesh";
import { survey as walkUps } from "../khrushchyovka/survey";
import type { Block } from "../khrushchyovka/parameters";
import { surveyBrezhnevka } from "../brezhnevka/survey";
import type { Brezhnevka } from "../brezhnevka/parameters";
import { surveyStalinka } from "../stalinka/survey";
import type { Stalinka } from "../stalinka/parameters";

/** Right-handed asset metres in plan; +Z is the street face at yaw zero. */
export type PlanPoint = readonly [x: number, z: number];
/** Closed rectangular planning envelope, not a solid collider. */
export interface PlanRect {
  /** Minimum x/z in metres. */ readonly min: PlanPoint;
  /** Maximum x/z in metres. */ readonly max: PlanPoint;
}
/** Native stock choice plus its fully decoded editable construction pins. */
export type PanelRecipe =
  | { readonly kind: "khrushchyovka"; readonly params: Block }
  | { readonly kind: "brezhnevka"; readonly params: Brezhnevka };
/** The masonry arm can already be part of one continuous Stalinka body. */
export type HousingRecipe = PanelRecipe | { readonly kind: "stalinka"; readonly params: Stalinka };

/** Exterior approach to an actual leaf, not a navigation portal inside the dwelling. */
export interface EntranceApproach {
  /** Semantic entrance assembly ID, stable across surviving LOD parts. */ readonly id: string;
  /** Leaf parts constructed at every detail level. */ readonly leaves: readonly string[];
  /** Closed threshold on the leaf axis, in local metres. */ readonly threshold: V;
  /** Net width of the constructed threshold, bounded by the narrower stair (metres). */
  readonly usableWidth: number;
  /** Narrowest load-bearing landing/tread across the approach, in metres. */
  readonly stairWidth: number;
  /** Vertical rise above the local support plane, in metres. */
  readonly landingRise: number;
  /** Outward horizontal direction in the assembly frame. */ readonly normal: PlanPoint;
  /** Exterior ground station after landing and treads. */ readonly approach: PlanPoint;
  /** Keep this corridor clear of neighboring modules and furniture planning. */
  readonly clearance: PlanRect;
}
/** Site evidence comes from actual stock, independently of draw/material baking. */
export interface MeasuredHousing<R extends HousingRecipe = HousingRecipe> {
  /** The recipe and seed measured by this result. */ readonly recipe: R;
  /** Asset-local unsigned variation key. */ readonly seed: number;
  /** Union of all exposed shape bounds at Near, Mid, and Far (including eaves/porches). */
  readonly bounds: PlanRect;
  /** Maximal height across the three schedules. */ readonly top: number;
  /** Occupied structural supports, split at a genuine corner rather than blocking the yard. */
  readonly occupied: readonly { readonly id: string; readonly footprint: PlanRect }[];
  /** Supported foundation pieces actually touching the grade plane on Near. */
  readonly ground: readonly { readonly id: string; readonly footprint: PlanRect }[];
  /** Exterior approach reservations; signed building entries remain unchanged. */
  readonly entries: readonly EntranceApproach[];
}

/** @param recipe - Complete checked native leaf. @param seed - Surface variation.
 * @param level - Production geometry distance tier. @param signal - Optional cancellation.
 * @returns Existing native stock, with live gallery controls not requested. */
function survey(recipe: HousingRecipe, seed: number, level: number, signal?: AbortSignal) {
  switch (recipe.kind) {
    case "khrushchyovka": return walkUps(recipe.params, seed, level, false, signal);
    case "brezhnevka": return surveyBrezhnevka(recipe.params, seed, level, false, signal);
    case "stalinka": return surveyStalinka(recipe.params, seed, level, false, signal);
  }
}

/** @param center - Box centre. @param size - Full half-extents' doubled sizes.
 * @returns The minimal X/Z rectangle of a horizontal structural bearing. */
const rectangle = (center: V, size: V): PlanRect => ({
  min: [center[0] - size[0] / 2, center[2] - size[2] / 2],
  max: [center[0] + size[0] / 2, center[2] + size[2] / 2],
});

/** @param piece - Native prism or planar stock, before meshing.
 * @returns Visual bounds and minimum Y with the same rigid rotation as the
 * emitted stock. The AABB radius is abs(R) times half-size and is exact
 * without allocating corners, triangles or coordinate buffers. */
function measure(piece: Shape): { min: V; max: V } {
  if (piece.points) {
    const [a, ...tail] = piece.points;
    if (!a) throw Error("Empty regional stock patch");
    let [xl, yl, zl] = a, [xh, yh, zh] = a;
    for (const [x, y, z] of tail) {
      xl = Math.min(xl, x); yl = Math.min(yl, y); zl = Math.min(zl, z);
      xh = Math.max(xh, x); yh = Math.max(yh, y); zh = Math.max(zh, z);
    }
    return { min: [xl, yl, zl], max: [xh, yh, zh] };
  }
  const r = rotation(piece.options), [w, h, d] = piece.size;
  const a = rotateVector([w / 2, 0, 0], r),
    b = rotateVector([0, h / 2, 0], r),
    c = rotateVector([0, 0, d / 2], r);
  const dx = Math.abs(a[0]) + Math.abs(b[0]) + Math.abs(c[0]),
    dy = Math.abs(a[1]) + Math.abs(b[1]) + Math.abs(c[1]),
    dz = Math.abs(a[2]) + Math.abs(b[2]) + Math.abs(c[2]);
  const [x, y, z] = piece.center;
  return { min: [x - dx, y - dy, z - dz], max: [x + dx, y + dy, z + dz] };
}

/** @param b - Measured 3D shape envelope. @returns Its exact X/Z projection. */
const flat = (b: { readonly min: V; readonly max: V }): PlanRect => ({
  min: [b.min[0], b.min[2]],
  max: [b.max[0], b.max[2]],
});

/** @param d - Near stock and its named entrance parents.
 * @param levels - Sets of leaf IDs in all three native schedules.
 * @returns Axial door, threshold and conservative ground approach witnesses;
 * excludes decorative portals, lateral doors and unserved leaves. */
function approaches(
  d: BuildingSurvey["d"],
  levels: readonly ReadonlySet<string>[],
): EntranceApproach[] {
  const byParent = new Map<string, Shape[]>();
  for (const p of d.shapes) {
    const parent = p.options.parent;
    if (
      parent === undefined ||
      !["EntranceDoor", "StairLanding", "StairTread"].includes(p.type)
    ) continue;
    const stock = byParent.get(parent);
    if (stock) stock.push(p);
    else byParent.set(parent, [p]);
  }
  const results: EntranceApproach[] = [];
  for (const [id, group] of d.groups) {
    if (group.type !== "Entrance") continue;
    const leased = byParent.get(id) ?? [];
    const leaves = leased.filter((p) => p.type === "EntranceDoor");
    const treads = leased.filter((p) => p.options.solid && p.type !== "EntranceDoor");
    if (!leaves.length || !treads.length || leaves.some((p) => levels.some((l) => !l.has(p.id))))
      continue;
    // Only the two longitudinal elevations have a certified external entry.
    // Validate the measured orientation, not a front/rear identifier alone.
    const outward = Math.cos(leaves[0]?.options.rotateY ?? 0) < 0 ? -1 : 1;
    if (leaves.some((p) => Math.abs(Math.cos(p.options.rotateY ?? 0) - outward) > 1e-12 ||
      Math.abs(Math.sin(p.options.rotateY ?? 0)) > 1e-8)) continue;
    const [, y] = group.position;
    const spans = leaves.map(measure);
    const west = Math.min(...spans.map((p) => p.min[0])),
      east = Math.max(...spans.map((p) => p.max[0])),
      z = leaves.reduce((sum, p) => sum + p.center[2], 0) / leaves.length,
      x = (west + east) / 2,
      stairWidth = Math.min(...treads.map((p) => p.size[0]));
    // Use actual leaf positions and keep 20 mm of jamb tolerance per side.
    // The wider exterior corridor is protected independently of door width.
    const usableWidth = Math.min(stairWidth, east - west - 0.04);
    if (usableWidth <= 0) continue;
    const end = Math.max(outward * z, ...treads.map((p) => {
      const b = measure(p);
      return outward > 0 ? b.max[2] : -b.min[2];
    }));
    const reach = outward * (end + 2.4);
    const w = Math.max(0.75, Math.min(1.2, stairWidth / 2));
    results.push({
      id,
      leaves: leaves.map((p) => p.id),
      threshold: [x, y, z],
      usableWidth,
      stairWidth,
      landingRise: y,
      normal: [0, outward],
      approach: [x, outward * (end + panelApproachLead)],
      clearance: { min: [x - w, Math.min(z, reach)], max: [x + w, Math.max(z, reach)] },
    });
  }
  return results;
}

/**
 * Measure a chosen module, not every planner candidate. No SDK seal/mesh,
 * vertex/index buffers, texture, forecast stage, or browser work is allocated.
 * The caller can retain/reuse the result for multiple orthogonal plans.
 * @param recipe - Already decoded native choice (no excluded pin is rewritten).
 * @param seed - The exact native variation key, uint32.
 * @param signal - Optional worker cancellation, sampled between schedules and large stock scans.
 * @returns Independently labelled support/entry and all-LOD projection evidence.
 */
export function measureHousing<R extends HousingRecipe>(
  recipe: R,
  seed: number,
  signal?: AbortSignal,
): MeasuredHousing<R> {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw RangeError("Invalid housing measure variation");
  signal?.throwIfAborted();
  const near = survey(recipe, seed, 0, signal);
  let xl = Infinity, zl = Infinity, xh = -Infinity, zh = -Infinity, top = -Infinity;
  const ground: { id: string; footprint: PlanRect }[] = [];
  const doorLevels: Set<string>[] = [];
  for (const lod of [0, 1, 2]) {
    signal?.throwIfAborted();
    const d = lod ? survey(recipe, seed, lod, signal).d : near.d;
    const doors = new Set<string>();
    for (const [i, shape] of d.shapes.entries()) {
      if ((i & 127) === 0) signal?.throwIfAborted();
      const b = measure(shape);
      xl = Math.min(xl, b.min[0]); zl = Math.min(zl, b.min[2]);
      xh = Math.max(xh, b.max[0]); zh = Math.max(zh, b.max[2]); top = Math.max(top, b.max[1]);
      if (shape.type === "EntranceDoor") doors.add(shape.id);
      if (!lod && shape.type === "Foundation" && shape.options.solid && Math.abs(b.min[1]) < 1e-8)
        ground.push({ id: shape.id, footprint: flat(b) });
    }
    doorLevels.push(doors);
  }
  if (!(xh > xl && zh > zl && Number.isFinite(top)) || !ground.length)
    throw Error("Unmeasurable regional housing stock");
  return {
    recipe,
    seed,
    bounds: { min: [xl, zl], max: [xh, zh] },
    top,
    occupied: near.bearings.map(({ id, center, size, orientation }) => {
      if (orientation !== undefined) throw Error("Rotated occupied housing bearing");
      return { id, footprint: rectangle(center, size) };
    }),
    ground,
    entries: approaches(near.d, doorLevels),
  };
}
