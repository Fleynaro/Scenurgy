import type { Vec3 } from "@scenurgy/contracts";
import { dot, jitter, offset, sub } from "./geometry";
import type { SectionStock } from "./projection";
import type { Cut } from "./section";

/** @param stock - Existing mixed-material section draw. @param cut - One
 * clipped source triangle. @param part - Real pane owner, never the frame.
 * @param color - Pigment of a rough edge, not baked light. @param gauge -
 * Effective sheet thickness. @param a - Start of fresh edge. @param b - End.
 * @returns Nothing. Add one short tapered stress mark wholly on the retained
 * pane. No decal, material, extra draw or persistent crack state. */
export function craze(
  stock: SectionStock,
  cut: Cut,
  part: string,
  color: Vec3,
  gauge: number,
  a: Vec3,
  b: Vec3,
) {
  const { stamp: s } = cut;
  const edge = sub(b, a);
  const span = Math.hypot(...edge);
  // Ignore tiny perimeter pieces on densely tessellated glazing. The number
  // of marks scales with a visible perimeter, not the number of source faces.
  if (!gauge || span < 0.075 * s.radius) return;
  const mid = offset(a, edge, 0.5);
  const radial = sub(mid, s.point);
  const eps = s.radius * 1e-7;
  const plane = s.planes.find(
    ({ axis, limit }, i) =>
      i >= 2 && Math.abs(dot(axis, radial) - limit) < eps && Math.abs(dot(axis, edge)) < 2 * eps,
  );
  if (!plane) return;
  // The original triangle intersected with the exterior half-space is
  // convex. Every convex combination of a, b and this OUTSIDE vertex
  // therefore lies on real surviving stock, including on curved canopies.
  let tip: Vec3 | undefined;
  let score = 0;
  for (const polygon of cut.retained) {
    for (const { p } of polygon) {
      const d = sub(p, mid);
      const alignment = dot(d, plane.axis) / Math.max(s.radius * 0.4, Math.hypot(...d));
      if (alignment > score) {
        tip = p;
        score = alignment;
      }
    }
  }
  if (!tip || score < 0.16) return;
  const random = jitter(Math.floor((dot(radial, [73, 37, 151]) / s.radius) * 19937));
  const t = 0.22 + 0.56 * random();
  const start = offset(a, edge, t);
  const width = Math.min(0.86 * gauge, 0.021 * s.radius, 0.084 * span) / span;
  const along = sub(tip, start);
  const reach = Math.min(0.85, ((0.32 + random() * 0.78) * s.radius) / Math.hypot(...along));
  const bend = 0.24 * (random() - 0.5);
  // Scatter sits just *inside* the pane: no raised picking flap or coplanar
  // shimmer. Keep the base welded, so a later edit can release its trace
  // through the normal owner-aware lining check.
  const corner = (u: number) => {
    const p = offset(start, edge, bend + u * width);
    return offset(offset(p, sub(tip, p), reach * 0.45), s.normal, -gauge * 0.11);
  };
  const left = corner(-0.32);
  const right = corner(0.32);
  const end = offset(offset(start, along, reach), s.normal, -gauge * 0.13);
  const from = offset(start, edge, -width / 2);
  const to = offset(start, edge, width / 2);
  stock.add(part, color, from, to, right, "glass");
  stock.add(part, color, from, right, left, "glass");
  stock.add(part, color, left, right, end, "glass");
}
