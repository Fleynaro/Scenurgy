import type { Draft, V } from "../houses/draft";
import type { GymPlan } from "./gym";

/** @param d - Painted aluminium, not a wall texture or fixed light.
 * @param g - Volumes sharing a public frontage. @param x - Centre of
 * the widest uninterrupted panel facing the connecting footway.
 * @param width - Actual clear width between two cladding ribs, metres.
 * @param parent - Registered ownership path for the raised court symbol.
 */
export function clubMark(d: Draft, g: GymPlan, x: number, width: number, parent: string) {
  const z = g.hall.z + g.hall.depth / 2,
    y = g.sill * 0.54,
    r = Math.min(width * 0.39, g.sill * 0.31);
  const id = parent + ".ball";
  d.group(id, "ClubCrest", [x, y, z], parent);
  // Generate a shallow convex plaque with two curved seams and two
  // diameters; only the optional seam subdivision depends on the tier.
  const steps = d.level === 2 ? 12 : 24,
    point = (i: number, dist: number): V => [
      x + r * Math.cos((2 * Math.PI * i) / steps),
      y + r * Math.sin((2 * Math.PI * i) / steps),
      z + dist,
    ];
  const rim: V[] = [];
  const seam = (a: V, b: V) => {
    d.beam(id + ".ribbon", "RunMarker", "panel", a, b, r * 0.067, 0.044, { parent: id });
  };
  for (let i = 0; i < steps; i++) {
    rim.push(point(i, 0.068));
    d.beam(
      id + ".edge",
      "RunMarker",
      "trim",
      point(i, 0.044),
      point(i + 1, 0.044),
      r * 0.135,
      0.098,
      { parent: id },
    );
  }
  // Sink the rear of the rim 5 mm into the cladding; both seam ends
  // reach it and their shoes also overlap the recessed plate by 2 mm.
  // The tessellator admits convex plates, including the sliced Far circle.
  d.face(id + ".face", "RunMarker", "accent", [0, 0, 1], rim, { parent: id });
  for (const i of [0, steps / 4]) seam(point(i, 0.088), point(i + steps / 2, 0.088));
  for (const side of [-1, 1]) {
    const count = d.level === 2 ? 4 : 8;
    const curve = (i: number): V => {
      const s = (2 * i) / count - 1;
      return [x + side * r * (0.39 + 0.305 * s * s), y + r * s * 0.706, z + 0.088];
    };
    for (let i = 0; i < count; i++) seam(curve(i), curve(i + 1));
  }
}
