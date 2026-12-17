import { shift, sub, type Point } from "./index";

/** @param polygon - One convex oriented face. @param distance - Affine
 * inside distance. @returns The retained half, preserving winding. When
 * only one corner survives, compute both intersections on the original
 * edges; projecting the closest vertex instead would move a switch toe. */
export function clip(polygon: readonly Point[], distance: (v: Point) => number) {
  let a = polygon.at(-1);
  if (!a) return [];
  const result: Point[] = [];
  let da = distance(a);
  for (const b of polygon) {
    const db = distance(b);
    if (da < 0 !== db < 0) result.push(shift(a, sub(b, a), da / (da - db)));
    if (db >= 0) result.push(b);
    a = b;
    da = db;
  }
  return result;
}
