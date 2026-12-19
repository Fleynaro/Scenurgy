import { frame, panel, smooth, type Side } from "../body/frame";
import { bottomCut, sleeveCut } from "../body/parameters";
import { opening, tailoring } from "../body/tailoring";
import type { Draft, Skin, V } from "../mesh";
import { anchored, anchorSkin } from "./attachment";
import type { Binding } from "./atlas";
import { outerwear } from "./outerwear";
import type { Sculpt } from "./sculpt";

/** @param f - Current body and garment controls.
 * @param v - Studio vertex, including its undressed classification.
 * @returns Dressed position. Keep the original source as the underlying
 * body, with one shared displacement per ID so the sleeve, collar and
 * waist cannot open a boundary as the skeleton moves. */
export function drape(f: Sculpt, v: Binding): V {
  const rest = f.position(v),
    { p } = f,
    [x, y, z] = v.male,
    u = Math.abs(x);
  if (y > 1480 || y < 95) return rest;
  const ease = (p.fit - 0.4) * 14;
  let dx = 0,
    dz = 0;
  if (v.region === "chest" || v.region === "waist" || v.region === "pelvis") {
    // Ease tapers to zero at the collar, hip and arm rings.
    // Leave the axilla at rest instead of pushing
    // the body through the sleeve along a shared axillary ring.
    // References with ordinary tees and default fit keep their exact coordinates.
    const extra =
      p.top === "bomber"
        ? 15
        : p.top === "jacket"
          ? 10
          : p.top === "suit"
            ? 6
            : p.top === "dressShirt"
              ? 4
              : 0;
    // A full-size bomber can otherwise turn the small mirrored faces
    // under the armhole inside-out at the very top of the ease slider.
    // Use tangent-continuous compression above 19.5 mm. Ease still acts
    // on the roomier sleeves, and reference cuts are unchanged.
    const thickness = extra + ease;
    const limited =
      thickness <= 19.5 ? thickness : 19.5 + 1.35 * (1 - Math.exp((19.5 - thickness) / 1.35));
    const gain = limited * smooth(925, 1040, y) * smooth(1468, 1375, y) * smooth(203, 118, u);
    dx = (x * gain) / 168;
    dz = ((z + 23) * gain) / 112;
    // Cloth spans the soft fold below the chest. Use the same stock
    // station chart as the front pattern, not the moved world position.
    // This local adjustment cannot inflate the shoulders or face.
    if (extra > 0) {
      const fold =
        smooth(986, 1132, y) * smooth(1340, 1240, y) * smooth(28, 110, z) * smooth(146, 73, u);
      dz += fold * Math.max(0, 149 - 0.0016 * x * x - z) * 0.55;
      dx += fold * x * 0.052;
    }
  } else if (v.region.endsWith("Thigh") || (bottomCut(p) === "long" && v.region.endsWith("Shin"))) {
    // Interpolate the authored crease line, not the entire width.
    // A cuff hangs much straighter than the calf; reserve more room
    // around its narrow ankle, never by moving the joint or boot.
    const below = y < 472;
    const axis = below ? 145 + (34 * (472 - y)) / 400 : 145 - (50 * (y - 472)) / 444;
    const sagittal = below ? -18 - (43 * (472 - y)) / 400 : -18 + (24 * (y - 472)) / 444;
    const side = u - axis;
    const end = p.bottom === "shorts" ? 536 : 96;
    const band = smooth(900, 730, y) * smooth(end, end + 37, y);
    const trouser = p.bottom === "slacks" || p.bottom === "jeans";
    const extension = trouser
      ? (p.bottom === "jeans" ? 0.11 : 0.15) + 0.62 * smooth(334, 117, y)
      : 0;
    const ridge =
      p.bottom === "slacks" ? 5 * Math.exp(-((side / 21) ** 2)) * smooth(3, 50, z - sagittal) : 0;
    dx = band * v.side * side * (extension + ease / 103);
    dz = band * ((z - sagittal) * (0.83 * extension + ease / 110) + ridge);
  } else if (v.region.endsWith("UpperArm") || v.region.endsWith("Forearm")) {
    const cut = sleeveCut(p);
    if (cut !== "long" && cut !== "short") return rest;
    const band =
      smooth(1430, 1280, y) *
      smooth(196, 259, u) *
      smooth(cut === "short" ? 1165 : 960, cut === "short" ? 1233 : 1065, y);
    const amount =
      band * (ease + (p.top === "bomber" ? 12 : p.top === "jacket" ? 7 : p.top === "suit" ? 5 : 0));
    const upper = y > 1141;
    const axis = upper ? 306 - ((y - 1141) * 116) / 239 : 306 + ((1141 - y) * 86) / 217;
    dx = (v.side * amount * (u - axis)) / 57;
    dz = (amount * (z + 13 - 64 * smooth(1165, 940, y))) / 65;
  }
  return dx === 0 && dz === 0 ? rest : [rest[0] + dx * f.scale, rest[1], rest[2] + dz * f.scale];
}

/** @param d - Shared assembly. @param fit - Edited Studio body.
 * @param weights - Cached Scenurgy skin. No preliminary remesh.
 * Dress shirts use the registered Studio surface. The three structured
 * cuts place the same trim patterns on the outside of their own panel,
 * not on the figure underneath. No search runs during animation. */
export function fashion(d: Draft, fit: Sculpt, weights: () => readonly Skin[]) {
  const { top } = fit.p,
    suit = top === "suit",
    zipped = top === "jacket" || top === "bomber";
  if (!suit && !zipped && top !== "dressShirt") return;
  const axis: V = [0, 0, 1];
  const cut = top === "dressShirt" ? undefined : outerwear(fit, drape);
  const at =
    cut?.front ??
    ((side: Side, u: number, t: number, lift: number): readonly [V, Skin] => {
      // 994–1435 mm on the canonical male base spans the trouser seam
      // to the standing collar. At the top taper just inside the deltoid.
      const hw = 140 + 25 * smooth(220, 455, t) - 63 * smooth(510, 661, t);
      const origin: V = [side * Math.sin(Math.PI * u) * hw, 994 + 0.667 * t, 0];
      const [x, y, z] = anchored(fit, origin, axis, undefined, drape);
      return [[x, y, z + lift * fit.scale], anchorSkin(weights(), origin, axis)];
    });
  d.group("top", top === "dressShirt" ? "Shirt" : "Jacket", "torso", at(1, 0, 356, 0)[0]);
  cut?.emit(d);
  if (suit) {
    d.part("top.shirt", "Shirt", "top", at(1, 0, 493, 3)[0], "dressShirt", 2, (m, l) => {
      // Stop below the knot. Both lapel edges lap over this modest
      // allowance; each strip follows the same breathing weights as the coat.
      m.grid(panel(l) * 2, 32, (u, v) => {
        const t = 311 + 350 * v;
        return m.vertex(
          ...at(u < 0.5 ? -1 : 1, Math.abs(2 * u - 1) * (opening(t) + 0.005), t, 3.8),
        );
      });
    });
  }
  if (zipped) {
    d.part("top.zip", "Zipper", "top", at(1, 0, 390, 4)[0], "zip", 2, (m, l) => {
      m.grid(2, 6 * panel(l), (u, v) =>
        m.vertex(
          ...at(u < 0.5 ? -1 : 1, Math.abs(2 * u - 1) * 0.009, 35 + 626 * v, u === 0.5 ? 6 : 4),
        ),
      );
    });
    const [point, skin] = at(1, 0, 625, 10);
    d.part("top.zip.pull", "PullTab", "top.zip", point, "zip", 1, (m) => {
      m.ellipsoid(point, fit.metres(5, 14, 5), 8, 5, skin);
    });
  }
  tailoring(d, frame(fit.p), 30, at);
}
