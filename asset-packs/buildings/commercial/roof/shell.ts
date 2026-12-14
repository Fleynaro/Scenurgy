import { edges, type Point } from "../../apartments/massing";
import type { Draft, Finish, V } from "../../houses/draft";
import type { Commercial } from "../parameters";
import { rim, type Frame } from "./frame";

/** @param ring - Centred outline in the wing frame.
 * @param centre - Fixed contraction point inside the ring.
 * @param scale - Nonnegative plan scale. Zero denotes the single apex.
 * @returns A matching ring. Corresponding edges remain parallel even when the
 * original outline is asymmetric, so pairs of edges span planar trapezoids. */
export function homothetic(ring: readonly Point[], centre: Point, scale: number): Point[] {
  return ring.map(([x, z]) => [
    centre[0] + scale * (x - centre[0]),
    centre[1] + scale * (z - centre[1]),
  ]);
}

/** @param d - Requested draft.
 * @param parent - Owner of the continuous cap.
 * @param path - Convex boundary in metres.
 * @param y - Top elevation. A cap provides an actual bearing for a lantern. */
export function cap(d: Draft, parent: string, path: readonly Point[], y: number) {
  d.face(
    parent + ".cap",
    "RoofPlane",
    "roof",
    [0, 1, 0],
    path.map(([x, z]): V => [x, y, z]),
    { parent },
  );
}

/** @param d - Requested draft.
 * @param p - Physical controls.
 * @param parent - Roof assembly.
 * @param f - Terminal support frame.
 * @param shape - Discrete polygonal profile.
 * @param height - Dominant rise in metres.
 * @param seat - Radius of the required horizontal mounting disk, zero for a true point.
 * @returns Absolute elevation of the top. One ring sweep makes receding
 * risers, flat ledges, flared skirts and glazed facets with identical joints. */
export function shell(
  d: Draft,
  p: Commercial,
  parent: string,
  f: Frame,
  shape: "spire" | "stepped" | "pyramid" | "mansard" | "pavilion",
  height: number,
  seat: number,
) {
  const { polygon, centre } = f;
  const tip = seat / f.radius;
  let current = 1,
    low = f.y,
    outline = polygon,
    step = 0;
  /** @param scale - New plan fraction, with zero collapsing to the summit.
   * @param high - Absolute elevation in metres, identical at both ends of a ledge.
   * @param finish - Main surface.
   * @param type - Meaning of the band under the common roof assembly.
   * @param rib - Add framing along rising edges. A continuous seam has one
   * identity per corner through multiple facets of a single tier. */
  function sweep(scale: number, high: number, finish: Finish, type: string, rib = false) {
    const next = homothetic(polygon, centre, scale);
    const id = parent + ".band" + String(step++);
    const flat = low === high;
    for (const [j, [[x, z], [u, v]]] of edges(outline).entries()) {
      const first: V = [x, low, z],
        last = next[j],
        other = next[(j + 1) % next.length];
      if (!last || !other) throw Error("Incomplete commercial roof profile");
      const end: V = [last[0], high, last[1]];
      const points: V[] = [first, [u, low, v]];
      // Two coincident summit vertices would make the final fan triangle
      // degenerate. Give a horizontal return the correct soffit direction.
      if (scale) points.push([other[0], high, other[1]]);
      points.push(end);
      const normal: V = flat ? [0, scale < current ? 1 : -1, 0] : [z - v, 0, u - x];
      d.face(id, type, finish, normal, points, { parent });
      // The lattice ends at the hips. Keep these seams at Mid while
      // omitting every other diagonal from the interior of each face.
      if (rib && (!d.level || (shape === "pyramid" && d.level === 1)))
        d.beam(
          id + ".rib" + String(j),
          "RoofSeam",
          shape === "spire" ? "accent" : "trim",
          first,
          end,
          0.07,
          0.08,
          { parent: id },
        );
    }
    current = scale;
    low = high;
    outline = next;
  }

  if (shape === "pavilion" || shape === "stepped") {
    const pagoda = shape === "pavilion",
      n = p.roofTiers;
    // Spread 68% of the footprint loss across the tiers. Each setback or
    // shadow line consumes the same fraction of its pitch. The pavilion
    // projects a soffit beyond the previous tier then curves up in two slopes.
    const stride = 0.68 / n;
    const rise = (height * (pagoda ? 0.65 : 0.9)) / Math.sqrt(n);
    for (let i = 0; i < n; i++) {
      const width = 1 - i * stride;
      const y = low;
      const final = i + 1 === n;
      const target = final ? (pagoda ? tip : 0.32) : width - stride;
      if (pagoda) {
        if (i) sweep(width, y, "beam", "RoofSoffit");
        rim(
          d,
          parent + ".band" + String(step),
          "RoofRidge",
          "accent",
          outline,
          y + 0.02,
          0.12,
          0.15,
        );
        const taper = final ? target : target - 0.35 * stride;
        sweep(width + (taper - width) * 0.58, y + 0.22 * rise, "roof", "RoofPlane", true);
        sweep(taper, y + rise, "roof", "RoofPlane", true);
      } else {
        const shoulder = width - 0.14 * stride;
        sweep(
          shoulder,
          y + 0.84 * rise,
          p.roofGlazing > 0.48 ? "glass" : "panel",
          "RoofStorey",
          true,
        );
        // A separate sill and reading light trace the setback even from below.
        sweep(shoulder, y + rise, "trim", "Cornice");
        if (d.level < 2 && p.lighting > 0)
          rim(
            d,
            parent + ".band" + String(step - 1),
            "CrownLight",
            "light",
            outline,
            y + 0.85 * rise,
            0.06,
            0.095,
          );
        sweep(target, y + rise, "roof", "RoofPlane");
      }
    }
  } else if (shape === "mansard") {
    // A steep slate lower course and shallow upper surface meet at a real hip.
    sweep(0.82, f.y + height * 0.78, "roof", "RoofPlane", true);
    if (d.level < 2) rim(d, parent, "RoofRidge", "metal", outline, low, 0.12, 0.14);
    sweep(0.48, f.y + height, "roof", "RoofPlane", true);
  } else {
    if (shape === "spire") {
      // A short stepped base transfers the needle into the broader outline.
      sweep(0.69, f.y + height * 0.17, "panel", "RoofPlane", true);
      sweep(0.62, f.y + height * 0.25, "trim", "Cornice");
    }
    // The glazed fraction controls the upper portion of the plane. A full
    // roof and a wholly metal one each omit the unused course altogether.
    // Quantize into 20 glazing courses to prevent arbitrarily thin
    // strips disappearing when a high-rise reaches Float32 precision.
    const clear = Math.round(p.roofGlazing * 20) / 20;
    const finish = clear > 0 ? "glass" : "roof";
    const heightTop = f.y + height;
    if (finish === "glass" && clear < 1) {
      const t = 1 - clear;
      sweep(current + (tip - current) * t, low + (heightTop - low) * t, "roof", "RoofPlane", true);
    }
    sweep(tip, heightTop, finish, "RoofPlane", true);
  }
  if (current) cap(d, parent, outline, low);
  return low;
}
