import type { Elevation } from "../elevation";
import type { Finish } from "@scenurgy/buildings-pack/houses/draft";

/** Rectangular void in the wall chart. X is centred, Y starts at floor level. */
export interface Opening {
  /** Centre along the wall in metres. */ readonly x: number;
  /** Sill height relative to the chart origin. */ readonly y: number;
  /** Full width in metres. */ readonly w: number;
  /** Clear height in metres. */ readonly h: number;
}

/** @param e - Face chart at floor height. Positive chart Z points outdoors.
 * @param parent - Existing facade or bay owner. @param width - Facade span.
 * @param height - Net wall rise. @param thickness - Inward thickness.
 * @param holes - Windows, doors and passages measured in this chart.
 * @param finish - Actual wall stock. @returns Nothing. Sweep each horizontal
 * course once, skipping the union of active openings. Clip voids against
 * chart edges so a single threshold may straddle neighbouring bays. */
export function lining(
  e: Elevation,
  parent: string,
  width: number,
  height: number,
  thickness: number,
  holes: readonly Opening[],
  finish: Finish = "wall",
) {
  if (
    !(Math.min(width, height, thickness) > 0) ||
    !Number.isFinite(width + height + thickness) ||
    holes.length > 128
  )
    throw RangeError("Invalid lining sheet");
  const levels = new Set([0, height]);
  for (const { x, y, w, h } of holes) {
    if (!(w > 0 && h > 0) || !Number.isFinite(x + y + w + h)) throw RangeError("Invalid opening");
    if (y > 0 && y < height) levels.add(y);
    if (y + h > 0 && y + h < height) levels.add(y + h);
  }
  const spans = [...holes].sort((a, b) => a.x - a.w / 2 - (b.x - b.w / 2));
  let bottom = 0;
  for (const top of [...levels].sort((a, b) => a - b)) {
    if (top - bottom < 1e-6) continue;
    let left = -width / 2;
    /** @param right - Start of the next void, clipped at the right return.
     * @returns Nothing. Touching and overlapping holes leave no sliver. */
    function emit(right: number) {
      if (right - left > 1e-6)
        e.box(
          parent,
          parent + ".lining",
          "ExteriorWall",
          finish,
          (left + right) / 2,
          (bottom + top) / 2,
          -thickness / 2,
          right - left,
          top - bottom,
          thickness,
          true,
        );
    }
    for (const o of spans) {
      if (o.y >= top || o.y + o.h <= bottom) continue;
      emit(Math.min(width / 2, o.x - o.w / 2));
      left = Math.max(left, o.x + o.w / 2);
      if (left >= width / 2) break;
    }
    emit(width / 2);
    bottom = top;
  }
}
