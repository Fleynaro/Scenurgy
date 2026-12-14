import type { Draft, V } from "../mesh";
import { border, cornea, lashLine } from "./apertures";
import { expressions, point } from "./expression";
import { type Face, type Side, bell, mix } from "./frame";
import { segments } from "./shell";

/**
 * @param d - Construction receiver.
 * @param f - Reference landmarks.
 * @param side - Anatomical eye sign.
 * @param parent - Eye owner.
 * Opaque corneal approximation. The limbal annulus darkens at its perimeter.
 * Angular pigment variation radiates from the pupil, so changing the iris
 * colour preserves both the radial pattern and its contrast.
 */
function iris(d: Draft, f: Face, side: Side, parent: string): void {
  // About 12 mm of iris sits behind a narrower lid aperture. The
  // upper rim is naturally occluded, preventing a constant startled gaze.
  // Keep the coloured disc slightly taller than the resting wet line.
  // Large eyes can hold a ~24 mm iris. Slit pupils also enlarge the
  // coloured surround on an otherwise narrow almond-shaped eye.
  const slit = f.traits?.slit ?? 0;
  const magnification = 1 + f.orbit + 0.35 * slit * (1 - f.orbit);
  const radius = (5.41 + 1.55 * f.p.irisSize) * magnification;
  const at = f.pos([side * f.eye, 110, cornea(f, f.eye, 110)]);
  for (const pupil of [false, true]) {
    const name = pupil ? "pupil" : "iris";
    d.part(parent + "." + name, name, parent, at, name, 2, (m, lod) => {
      const count = ([32, 18, 10] as const)[lod];
      m.grid(
        count,
        // Split long chords. A single fan would sink through the curved
        // white once the vertical pupil radius approaches a centimetre.
        pupil ? (magnification > 1 ? ([4, 3, 2] as const)[lod] : 1) : ([4, 3, 2] as const)[lod],
        (s, v) => {
          // Interpolate the two axes of the inner ring separately. A
          // 1.2% overlap keeps both rims together through quantization.
          // The outer iris remains circular regardless of slit strength.
          const angle = s * Math.PI * 2,
            round = (pupil ? 0.409 : 0.397) + 0.25 * f.orbit,
            horizontal = mix(round, pupil ? 0.137 : 0.125, slit),
            vertical = mix(round, pupil ? 0.886 : 0.874, slit);
          const rx = radius * (pupil ? horizontal * v : mix(horizontal, 1, v));
          const ry = radius * (pupil ? vertical * v : mix(vertical, 1, v));
          const u = side * f.eye + rx * Math.cos(angle);
          const y = 110.26 + ry * Math.sin(angle);
          const z = cornea(f, Math.abs(u), y) + (pupil ? 0.53 : 0.42);
          // A warm collarette and limbal ring are intrinsic pigments. The
          // lid and the actual light rig determine any superior shadow.
          // Incommensurate radial frequencies break up spoke-like repetition.
          const warm = pupil ? 0 : bell(v - 0.24, 0.22);
          const pigment = pupil
            ? 1
            : (0.49 + 0.16 * Math.sin(13 * angle + v) + 0.12 * Math.cos(23 * angle - 2 * v)) *
              (1.02 - 0.82 * v ** 6) *
              (f.retainedOptics ? 1 - 0.57 * Math.sin(angle) : 1) *
              (1 + 0.77 * slit) *
              (f.studio ? 1.2 : 1);
          const pos: V = [f.skin(u, 110)[0], y, z];
          return m.weld(f.pos(pos), "head", expressions(f, pos, u, { globe: true, gaze: true }), [
            pigment * (1 + 0.35 * warm),
            pigment * (1 + 0.09 * warm),
            pigment * (1 - 0.22 * warm),
          ]);
        },
        true,
        true,
      );
    });
  }
}

/**
 * @param d - Construction receiver.
 * @param f - Neutral landmarks.
 * @param side - Anatomical side.
 * @param id - Eye part key. Eyebrows and lashes remain separately addressable.
 * An arch following the actual skin keeps the outer tail in contact even on
 * flat, narrow or prominent foreheads.
 */
function brow(d: Draft, f: Face, side: Side, id: string): void {
  // Extend the tail and the medial end equally along the skin. The
  // original half-span is 21 mm. Four mm of travel either way keeps
  // at least 4 mm between the innermost point and the sagittal plane
  // even at the narrowest eye separation. Do not resize the eyelids.
  const halfSpan = 21 + 8 * (f.p.browSpan - 0.5);
  const u0 = side * f.eye;
  d.part(id + ".brow", "eyebrow", "head", f.pos(f.skin(u0, f.brow)), "brows", 2, (m, lod) => {
    m.grid(
      ([24, 14, 7] as const)[lod],
      ([4, 2, 1] as const)[lod],
      (s, v) => {
        const t = s * 2 - 1,
          u = side * (f.eye + halfSpan * t + 1);
        const width =
          (2.4 + 6 * f.p.browThickness) *
          (0.22 + 0.78 * Math.sin(Math.PI * s) ** 0.42) *
          (1.1 - 0.47 * s);
        // Broader medial head, a lifted arch two thirds along the curve
        // and a low tapered tail. Offset the comb direction from upright
        // near the bridge to almost horizontal by the temples.
        const arch = (1.27 + 4.3 * f.p.browArch) * bell(t - 0.34, 0.59);
        const y =
          f.brow +
          arch -
          1.89 * t * t +
          width * (v - 0.5) +
          0.73 * f.p.asymmetry * side +
          0.24 * Math.sin(56 * s + 2 * v);
        const [x, , z] = f.skin(u, y);
        // Let thinner edges borrow the skin tone, especially at the start
        // of the eyebrow. Multipliers are linear and applied before lighting.
        const edge = (2 * v - 1) ** 4 + bell(s, 0.113) + 0.35 * bell(s - 1, 0.065);
        // A lighter sparse edge follows the direction of the follicles.
        // Avoid an opaque ink border at the medial and temporal ends.
        const tone =
          (0.87 + 0.41 * v + 2.84 * edge) *
          (1 + 0.27 * Math.cos(69 * s - 3 * v)) *
          (f.studio ? 1.18 + 1.2 * edge : 1);
        return point(
          m,
          f,
          [x, y, z + (lod === 0 ? 0.75 : 1.36) + 0.38 * Math.sin(v * Math.PI)],
          u,
          {},
          [tone, tone, tone],
        );
      },
      false,
      side < 0,
    );
  });
}

/**
 * @param d - Construction receiver.
 * @param f - Neutral frame.
 * @param side - Anatomical side.
 * Model the exposed sclera as a cap under the mobile lids. The insert stays
 * behind the tear line. Its shape continues under a widened eye, independently
 * of where the iris looks.
 */
export function eye(d: Draft, f: Face, side: Side): void {
  const id = side > 0 ? "eye.left" : "eye.right",
    datum = f.pos(f.skin(side * f.eye, 110));
  d.part(id, "eye", "head", datum, "sclera", 2, (m, lod) => {
    m.grid(
      ([24, 14, 8] as const)[lod],
      ([8, 5, 3] as const)[lod],
      (s, v) => {
        const t = s * 2 - 1,
          u = side * (f.eye + f.eyeRadius * t);
        const y = mix(lashLine(f, t, -1) - 1, lashLine(f, t, 1) + 0.9, v);
        const z = cornea(f, Math.abs(u), y);
        // Rose pigment is confined to the medial canthus. The curved
        // sclera and the eyelid resolve real lighting in the renderer.
        // Reduce exposed white and red-duct colour together around
        // dark, enlarged eyes and pupils elongated into a vertical slit.
        const white = 1 - 0.91 * Math.max(f.orbit, f.traits?.slit ?? 0);
        const duct = bell(t + 0.93, 0.18) * bell(v - 0.5, 0.43) * white;
        const pigment = f.retainedOptics
          ? (0.53 - 0.426 * Math.abs(t) ** 3) * (1 - 0.78 * v ** 1.29) * white
          : // A warmer ivory reflector in the larger, recessed Studio socket.
            // No catchlight vertices or direction-dependent painted gradients.
            (f.studio ? 0.368 : 0.21) * white;
        return point(m, f, [f.skin(u, 110)[0], y, z], u, { globe: true, orbit: t, white: v }, [
          pigment + 0.051 * white + 0.13 * duct,
          pigment * (1 - 0.56 * duct),
          pigment * (1.04 - 0.52 * duct),
        ]);
      },
      false,
      side < 0,
    );
    // Decode only the old pre-motion eye surface for its exact save pin.
    if (f.retainedOptics && lod < 2)
      m.grid(
        8,
        1,
        (s, v) => {
          const angle = 2 * Math.PI * s;
          const shine = 1 + f.orbit;
          const u = side * f.eye - 1.7 * shine + 0.83 * Math.cos(angle) * v * shine,
            y = 111.67 + f.orbit * 2 + 0.61 * Math.sin(angle) * v * shine;
          const z = cornea(f, Math.abs(u), y) + 0.84;
          return m.weld(f.pos([f.skin(u, 110)[0], y, z]), "head", {}, [2.2, 2.2, 2.2]);
        },
        true,
        true,
      );
  });
  iris(d, f, side, id);
  for (const line of [-1, 1] as const) {
    const lid = id + (line > 0 ? ".upper" : ".lower");
    d.part(lid, "eyelid", id, datum, "skin", 2, (m, lod) => {
      m.grid(
        segments(f, lod, side),
        ([4, 2, 1] as const)[lod],
        (s, v) => {
          const a = border(f, side, line, -Math.cos(Math.PI * s), v);
          return m.weld(f.pos(a.at), "head", expressions(f, a.at, a.u, a.muscle), a.tint);
        },
        false,
        side * line < 0,
      );
    });
    d.part(lid + ".lashes", "eyelashes", lid, datum, "eyelashes", line > 0 ? 2 : 1, (m, lod) => {
      m.grid(
        segments(f, lod, side),
        1,
        (s, v) => {
          const t = -Math.cos(Math.PI * s),
            a = border(f, side, line, t, 0);
          const [x, y, z] = a.at;
          const width =
            // The real lids have enough curvature to catch a highlight;
            // keep the dark lash band on the wet margin only.
            (f.studio ? 0.64 : 1) *
            (line === 1 ? 1.19 + 0.91 * f.p.femininity : 0.26) *
            (1 + 0.4 * t) *
            (1.01 - t * t) ** 0.4;
          // The entire lash strip inherits the wet line displacement.
          // Evaluating blink closure at each offset instead would collapse
          // both margins onto the same line, erasing lashes in a full blink.
          return m.vertex(
            f.pos([x, y + line * width * (v - 0.22), z + 0.25 + 0.62 * (1 - v)]),
            "head",
            expressions(f, a.at, a.u, a.muscle),
            line === 1 ? (f.studio ? [2.1, 1.9, 1.75] : [1, 1, 1]) : [3.2, 2.5, 2.2],
          );
        },
        false,
        side * line < 0,
      );
      // A few tapered tips interrupt the continuous upper line in close
      // portrait views. One triangle per tip, sharing the root's blink
      // displacement across its three corners to preserve the curl.
      if (lod === 0 && line === 1) {
        const count = 24;
        for (let i = 0; i < count; i++) {
          const t = -0.81 + (1.77 * (i + 0.5)) / count;
          const a = border(f, side, line, t, 0);
          const [x, y, z] = a.at;
          const move = expressions(f, a.at, a.u, a.muscle);
          // Vary the free ends by half a millimetre. The longest visible
          // tips project outward near the lateral corner of the eye.
          const reach = (1.32 + 1.49 * f.p.femininity + 0.52 * Math.sin(7.52 * i)) * (1 + 0.28 * t);
          const root = (dx: number) => m.vertex(f.pos([x + dx, y + 0.31, z + 0.61]), "head", move);
          m.tri(
            root(-0.29),
            root(0.29),
            m.vertex(
              f.pos([
                x + side * (0.22 + t) * reach * 0.67,
                y + reach * (1 - 0.43 * t * t),
                z + 2.45,
              ]),
              "head",
              move,
            ),
          );
        }
      }
    });
  }
  brow(d, f, side, id);
}
