import { sitePaintConflict, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import type { MapReview } from "./vector-review";

interface EdgeMark {
  /** Exact boundary cell, once even at a corner. */
  readonly at: Cell;
  /** A local restriction on a dry road here. Absence is not support evidence. */
  readonly caution: string | undefined;
}
interface Approach extends EdgeMark {
  readonly course: string;
  readonly side: "west" | "east" | "north" | "south";
  /** One explicit endpoint edit, only for an unchanged sketch with no known conflict. */
  readonly extend?: (current: SiteSketch) => SiteSketch;
}

/** Read the actual projected course and brush cells, not the canvas stroke.
 * A requested border station is not a resolved port. Conversely an unmarked
 * border is not a conflict: the solver can bring a legal route to the edge.
 * @param s - Current map owned by the field.
 * @param map - Review for the same snapshot, with all local overlays applied.
 * @returns Authored marks and optional one-cell edits. Never chooses an
 * access, wet bearing or route on behalf of a signed district. */
export function roadEnds(s: SiteSketch, map: MapReview) {
  const n = s.size,
    last = n - 1;
  const pins = new Map<number, string>();
  for (const item of s.items) if (item.pin) pins.set(item.pin[0] + n * item.pin[1], item.id);
  const caution = (i: number) => {
    const p = map.paint.get(i);
    if (p?.road === 0) return "Roads are explicitly off here.";
    if (p?.exclude === 1) return "This cell excludes routes.";
    const issue = map.warnings.get(i) ?? sitePaintConflict({ ...p, road: 1 }, s.relief);
    if (issue) return issue;
    if (p?.water === 1) return "Water requested. A crossing needs verified bearings.";
    const owner = pins.get(i);
    if (owner) return "Pinned object: " + owner + ".";
    return;
  };
  const marks: EdgeMark[] = [];
  for (const [i, p] of map.paint) {
    if (p.road !== 1) continue;
    const x = i % n,
      z = Math.floor(i / n);
    if (x === 0 || x === last || z === 0 || z === last)
      marks.push({ at: [x, z], caution: caution(i) });
  }

  const tips: Approach[] = [];
  for (const course of s.courses ?? []) {
    if (course.layer !== "road") continue;
    const { vertices } = course;
    for (const index of [0, vertices.length - 1]) {
      const tip = vertices[index],
        previous = vertices[index === 0 ? 1 : index - 1];
      if (!tip || !previous) continue;
      const [x, z] = tip,
        dx = Math.sign(x - previous[0]),
        dz = Math.sign(z - previous[1]);
      // A straight cardinal extension adds exactly one new station. Do not
      // reinterpret bends, join a diagonal, or create two outlets at a corner.
      if (x === 0 || x === last || z === 0 || z === last || !!dx === !!dz) continue;
      const at: Cell = [x + dx, z + dz];
      const side =
        at[0] === 0
          ? "west"
          : at[0] === last
            ? "east"
            : at[1] === 0
              ? "north"
              : at[1] === last
                ? "south"
                : undefined;
      const i = at[0] + n * at[1];
      if (!side || map.paint.get(i)?.road === 1) continue;
      const why = caution(i);
      const extend = (current: SiteSketch) => {
        if (current !== s) throw Error("The road has changed. Review the new endpoint.");
        // Update in place in the *order*, not in storage: moving a drawing
        // to the end would change the identity of unrelated constraints.
        const changed = { ...course, vertices: vertices.map((v, k) => (k === index ? at : v)) };
        return { ...s, courses: (s.courses ?? []).map((c) => (c === course ? changed : c)) };
      };
      tips.push({ course: course.id, side, at, caution: why, ...(!why && { extend }) });
    }
  }
  return { marks, tips };
}
