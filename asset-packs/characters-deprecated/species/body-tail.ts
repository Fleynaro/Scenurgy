import { mix, pair, smooth, type Frame } from "../human/body/frame";
import { trunkPoint } from "../human/body/trunk";
import type { Draft, Skin, V } from "../human/mesh";
import { blade, normal, offset } from "./body-growth";
import type { Traits } from "./traits";

/** @param t - Axial station in [0,1]. @returns Smooth paired weights
 * shared by all meridians. Each quarter contains one joint with a
 * Hermite transition centred about its pivot. Seal the first 3%
 * to the pelvis and keep the last fifth rigid for the paired fin lobes. */
function tailSkin(t: number): Skin {
  if (t < 0.19) return pair("hips", "tail1", smooth(0.03, 0.15, t));
  if (t < 0.43) return pair("tail1", "tail2", smooth(0.2, 0.42, t));
  if (t < 0.66) return pair("tail2", "tail3", smooth(0.44, 0.65, t));
  return pair("tail3", "tail4", smooth(0.66, 0.82, t));
}

/** @param d - Inventory after the common skeleton, including the head.
 * @param r - Fitted body frame. @param traits - Resolved response channels.
 * @param base - Optional registered point on the sacrum in reference mm.
 * A tail is a continuous four-joint sweep. Its last quarter can carry a
 * caudal fin, which has no attachment on a body without a tail. The chain
 * is appended only here to keep existing joint indices and clips stable. */
export function tail(d: Draft, r: Frame, traits: Traits, base?: V) {
  const { feline, reptile, stripes, spots, fur, scales, tailFin } = traits;
  // All design distances are reference millimetres. Root the sweep 18 mm
  // inside the actual sacral profile at the waist seam. A 13% stub still
  // clears a quilted jacket. Blending the full displacement preserves its
  // lateral sweep, even when the articulated length is much shorter.
  const [x, y, z] = base ?? trunkPoint(r, 1, 128);
  const reach = 0.13 + 0.87 * traits.tail;
  const curl = Math.max(feline, 0.82 * fur);
  /** @param t - Travel fraction. @returns Centre in reference millimetres.
   * The first bend takes the tip past the legs before sweeping sideways
   * by 435–495 mm. A furred tail turns sharply upwards, a
   * heavy scaled tail continues aft. The last Hermite ramp cannot cancel
   * the rearward tangent, since 370 × 1.5 / 0.86 < 675 mm per unit t. */
  const centre = (t: number): V => [
    x + reach * (435 + 60 * curl) * smooth(0.12, 1, t),
    y + reach * ((110 + 430 * curl) * smooth(0.55, 1.25, t) - 480 * smooth(-0.1, 1, t)),
    z + 18 - reach * (675 * t - 370 * curl * smooth(0.42, 1.28, t)),
  ];
  /** @param t - Travel fraction. @returns Orthonormal transverse axes.
   * A centred 0.2% chord gives a stable tangent independent of mesh LOD.
   * Right × tangent is dorsal, the outside direction at zero azimuth. */
  function section(t: number) {
    const axis = offset(centre(t + 0.001), centre(t - 0.001), -1);
    const right = normal(axis, [0, 1, 0]);
    return { right, up: normal(right, axis) };
  }
  for (const [i, station] of [0.09, 0.31, 0.545, 0.74].entries())
    d.joint("tail" + String(i + 1), i ? "tail" + String(i) : "hips", r.point(centre(station)));

  d.part("tail", "Tail", "body", r.point(centre(0)), "skin", 2, (m, l) => {
    // Retain at least three samples per stripe cycle at distance. The near
    // level resolves individual scale flutes and the edge of each band.
    const rings = ([48, 32, 20] as const)[l];
    const sides = ([18, 12, 8] as const)[l];
    let at = centre(0);
    let frame = section(0);
    let skin = tailSkin(0);
    const buried = m.vertex(r.point(at), "hips", {}, [1, 1, 1]);
    // A rounded, thick brush for fur and a progressively tapering cone
    // for scales. sqrt(reach) keeps a stub wide but avoids a spherical base.
    const radius = (34 + 37 * reptile + 10 * tailFin) * Math.sqrt(reach);
    m.grid(
      sides,
      rings + 1,
      (u, v) => {
        if (v === 0) return buried;
        const t = (Math.round(v * (rings + 1)) - 1) / rings;
        if (u === 0) {
          at = centre(t);
          frame = section(t);
          skin = tailSkin(t);
        }
        const a = 2 * Math.PI * u;
        const band = Math.cos(2 * Math.PI * (6 * t + 0.08 * Math.sin(a)));
        const stripe = stripes * smooth(0, 0.78, band);
        const spot = spots * smooth(0.5, 0.9, Math.sin(4 * a + 16 * t) * band);
        const shade = (1.09 - 0.22 * Math.cos(a)) * (1 - 0.81 * Math.max(stripe, spot));
        const taper = mix(1 - 0.82 * t, 1 - 0.32 * t, fur);
        // Stop tiny ripples at distance before they alias into wide bands.
        const flute = l === 0 ? 1 + scales * 0.035 * Math.cos(6 * a + 38 * t) : 1;
        const width = radius * taper * Math.sqrt(1 - smooth(0.91, 1, t)) * flute;
        const point = offset(
          offset(at, frame.right, width * Math.sin(a)),
          frame.up,
          width * Math.cos(a),
        );
        return m.weld(r.point(point), skin, {}, [shade, shade, shade]);
      },
      true,
    );
  });
  if (tailFin < 0.005) return;
  // A swept pair of unequal lobes straddles the terminal section. Both
  // roots, the intervening tail skin and both tips use the terminal bone.
  const size = Math.sqrt(reach) * (0.12 + 0.88 * tailFin);
  const { up, right } = section(0.9);
  // Extend both lobes 68 mm past the end so the central notch remains
  // visible in profile, even when the terminal section has a thick brush.
  const axis = normal(up, right);
  const notch = offset(centre(1), axis, 68 * size);
  d.group("tail.fin", "CaudalFin", "tail", r.point(centre(0.87)));
  for (const sign of [1, -1]) {
    const root = r.point(centre(0.87 + sign * 0.02));
    const tip = r.point(offset(notch, up, size * (sign > 0 ? 155 : -117)));
    const bow = r.point(offset([0, 0, 0], axis, -31 * size));
    d.part(
      sign > 0 ? "tail.fin.upper" : "tail.fin.lower",
      "FinLobe",
      "tail.fin",
      root,
      "secondary",
      2,
      (m, l) => {
        const unit = r.p.height / 1760;
        blade(m, l, root, tip, right, [7 * size * unit, 37 * size * unit], bow, "tail4");
      },
    );
  }
}
