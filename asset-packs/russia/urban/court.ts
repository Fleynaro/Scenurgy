import type { V } from "@scenurgy/buildings-pack/houses/draft";
import type { EntranceApproach, MeasuredHousing, PanelRecipe, PlanPoint, PlanRect } from "./measure";

/** A side is a separate, already measured native slab; no hidden touching façades. */
export interface PanelCourtRequest {
  /** Transverse block, facing the court mouth along +Z. */ readonly spine: MeasuredHousing<PanelRecipe>;
  /** Left court arm, its native +Z turned inward. */ readonly left?: MeasuredHousing<PanelRecipe>;
  /** Right court arm, its native +Z turned inward. */ readonly right?: MeasuredHousing<PanelRecipe>;
  /** Clear shoulder passage width, in metres, measured after all projections (4–20). */
  readonly gap?: number;
}
/** One exact native placement at a local planar site; the host supplies terrain. */
export interface PanelCourtModule {
  /** Stable arrangement role for qualified occurrence IDs. */ readonly id: "spine" | "left" | "right";
  /** Bounded native recipe and the seed used for this measurement/build. */
  readonly stock: MeasuredHousing<PanelRecipe>;
  /** Local X/Z metres at the original foundation pivot. */ readonly at: PlanPoint;
  /** Right-handed radians; the surrounding site can rotate the complete plan. */
  readonly yaw: number;
  /** Occupied appearance envelope including railings, canopies and roof eaves. */
  readonly footprint: PlanRect;
  /** Named load-bearing volume projections; they are not merged into one box. */
  readonly occupied: MeasuredHousing<PanelRecipe>["occupied"];
  /** Named reference-grade foundations. */
  readonly ground: MeasuredHousing<PanelRecipe>["ground"];
  /** Transformed exterior approaches, none advertising an interior path. */
  readonly entries: readonly EntranceApproach[];
}
/** An open L or U arrangement. Neither geometry nor ground is authored here. */
export interface PanelCourtPlan {
  /** Number of attached *layout sides*, not number of physical party walls. */ readonly shape: "L" | "U";
  /** Separated native components, stable spine→left→right order. */
  readonly modules: readonly PanelCourtModule[];
  /** Positive face of the open mouth at Z = court.max[1]. */ readonly court: PlanRect;
  /** Two-sided gaps at the offset ends of the spine; passable only on admitted ground. */
  readonly passages: readonly PlanRect[];
  /** External clearance reservations may join the court, not other solids. */
  readonly envelope: PlanRect;
}
/** Quarter-turns in the local site, exact at cardinal angles. */
type Turn = -1 | 0 | 1;

/** @param p - Native relative point. @param turn - Quarter-turn around +Y.
 * @returns Rotated native point. Signed swaps avoid numerical contact drift. */
function turnPoint([x, z]: PlanPoint, turn: Turn): PlanPoint {
  if (turn === 1) return [z, -x];
  if (turn === -1) return [-z, x];
  return [x, z];
}

/** @param rect - Native X/Z rectangle. @param turn - Module turn.
 * @param delta - Module origin in the site. @returns Axis-aligned placed rectangle. */
function placeRect(rect: PlanRect, turn: Turn, delta: PlanPoint): PlanRect {
  const [x0, z0] = turnPoint(rect.min, turn), [x1, z1] = turnPoint(rect.max, turn);
  return {
    min: [delta[0] + Math.min(x0, x1), delta[1] + Math.min(z0, z1)],
    max: [delta[0] + Math.max(x0, x1), delta[1] + Math.max(z0, z1)],
  };
}
/** @param a - First rectangle. @param b - Second rectangle.
 * @returns True only for positive-area overlap; mere contact is legal. */
const overlaps = (a: PlanRect, b: PlanRect) =>
  a.min[0] < b.max[0] && b.min[0] < a.max[0] && a.min[1] < b.max[1] && b.min[1] < a.max[1];

/** @param id - Stable site role. @param stock - Measured actor and recipe.
 * @param at - Site origin in metres. @param turn - Native yaw in quarter turns.
 * @returns One placed measurement, not a baked combined building. */
function placement(
  id: PanelCourtModule["id"],
  stock: MeasuredHousing<PanelRecipe>,
  at: PlanPoint,
  turn: Turn,
): PanelCourtModule {
  /** @param local - Native X/Z metres. @returns Position in the local court. */
  const point = (local: PlanPoint): PlanPoint => {
    const [x, z] = turnPoint(local, turn);
    return [x + at[0], z + at[1]];
  };
  return {
    id,
    stock,
    at,
    yaw: (turn * Math.PI) / 2,
    footprint: placeRect(stock.bounds, turn, at),
    occupied: stock.occupied.map((c) => ({ ...c, footprint: placeRect(c.footprint, turn, at) })),
    ground: stock.ground.map((c) => ({ ...c, footprint: placeRect(c.footprint, turn, at) })),
    entries: stock.entries.map((e) => {
      const [x, z] = point([e.threshold[0], e.threshold[2]]);
      const threshold: V = [x, e.threshold[1], z];
      return {
        ...e,
        threshold,
        normal: turnPoint(e.normal, turn),
        approach: point(e.approach),
        clearance: placeRect(e.clearance, turn, at),
      };
    }),
  };
}

/** @param rects - A non-empty collection of reservations.
 * @returns Conservative whole-site envelope; not a substitute for the contents. */
function envelope(rects: readonly PlanRect[]): PlanRect {
  return {
    min: [
      Math.min(...rects.map((r) => r.min[0])),
      Math.min(...rects.map((r) => r.min[1])),
    ],
    max: [
      Math.max(...rects.map((r) => r.max[0])),
      Math.max(...rects.map((r) => r.max[1])),
    ],
  };
}

/**
 * Assemble separate slabs in an orthogonal local site. A gap across each
 * shoulder makes it physically honest to retain the original end walls and
 * their glazing, while deployed approaches face the common yard. One shared
 * flat datum is required; the caller owns terrain and public circulation.
 * @param input - Real stock measurements from measureHousing, one or both arms.
 * @returns Plan with a mouth, clear passages and original independently buildable native modules.
 * @throws RangeError for unsupported gaps, missing leaf access or conflicting clearances.
 */
export function planPanelCourt({ spine, left, right, gap = 5 }: PanelCourtRequest): PanelCourtPlan {
  if (!left && !right) throw RangeError("A panel court needs at least one return arm");
  if (!Number.isFinite(gap) || gap < 4 || gap > 20)
    throw RangeError("Invalid panel court shoulder clearance");
  const { min, max } = spine.bounds;
  const half = (max[0] - min[0]) / 2;
  const back = placement("spine", spine, [-(min[0] + max[0]) / 2, -max[1]], 0);
  const modules = [back];
  const arms: PanelCourtModule[] = [];
  const passages: PlanRect[] = [];
  const backZ = back.footprint.max[1];
  let innerLeft = back.footprint.min[0], innerRight = back.footprint.max[0];
  if (left) {
    const face = left.bounds.max[1], start = -left.bounds.max[0];
    const arm = placement("left", left, [-half - face, gap - start], 1);
    arms.push(arm);
    innerLeft = arm.footprint.max[0];
    passages.push({ min: [arm.footprint.min[0], backZ], max: [innerLeft, arm.footprint.min[1]] });
  }
  if (right) {
    const face = -right.bounds.max[1], start = right.bounds.min[0];
    const arm = placement("right", right, [half - face, gap - start], -1);
    arms.push(arm);
    innerRight = arm.footprint.min[0];
    passages.push({ min: [innerRight, backZ], max: [arm.footprint.max[0], arm.footprint.min[1]] });
  }
  modules.push(...arms);
  // The shorter arm governs the common enclosed yard. The longer end does
  // not create another phantom wall or a smaller open mouth.
  // Share the *actual placed* AABB edge with the open court/passages.
  // Recomputing ±half after separate translations can disagree by an ULP
  // and manufacture a microscopic false overlap in a signed boundary test.
  const court: PlanRect = {
    min: [innerLeft, backZ],
    max: [innerRight, Math.min(...arms.map((a) => a.footprint.max[1]))],
  };
  for (const m of modules) {
    if (!m.entries.length || !m.ground.length || !m.occupied.length)
      throw RangeError("Panel module has no verified supported entrance");
    for (const n of modules) {
      if (m === n) continue;
      if (overlaps(m.footprint, n.footprint) || m.entries.some((a) => overlaps(a.clearance, n.footprint)))
        throw RangeError("Panel court covers another module or its approach");
    }
  }
  return {
    shape: arms.length === 2 ? "U" : "L",
    modules,
    passages,
    court,
    envelope: envelope([...modules.map((m) => m.footprint), ...modules.flatMap((m) => m.entries.map((e) => e.clearance))]),
  };
}
