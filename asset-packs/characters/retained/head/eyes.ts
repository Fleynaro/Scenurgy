import type { Draft, V } from "../../human/mesh";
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
  const radius = 5.0 + 1.55 * f.p.irisSize;
  const at = f.pos([side * f.eye, 110, cornea(f, f.eye, 110)]);
  for (const pupil of [false, true]) {
    const name = pupil ? "pupil" : "iris";
    d.part(parent + "." + name, name, parent, at, name, 2, (m, lod) => {
      const count = ([30, 18, 10] as const)[lod];
      m.grid(
        count,
        pupil ? 1 : ([4, 3, 2] as const)[lod],
        (s, v) => {
          const angle = s * Math.PI * 2,
            r = radius * (pupil ? 0.43 * v : mix(0.419, 1, v));
          const u = side * f.eye + r * Math.cos(angle);
          const y = 110.7 + r * Math.sin(angle);
          const z = cornea(f, Math.abs(u), y) + (pupil ? 0.53 : 0.42);
          const light = pupil
            ? 1
            : (0.76 + 0.24 * Math.sin(47 * angle) + 0.16 * Math.cos(23 * angle)) *
              (1.14 - 0.92 * v ** 6) *
              (1 - 0.25 * Math.sin(angle));
          const pos: V = [f.skin(u, 110)[0], y, z];
          return m.weld(f.pos(pos), "head", expressions(f, pos, u, { globe: true, gaze: true }), [
            light,
            light,
            light,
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
  const u0 = side * f.eye;
  d.part(id + ".brow", "eyebrow", "head", f.pos(f.skin(u0, f.brow)), "brows", 2, (m, lod) => {
    m.grid(
      ([24, 14, 7] as const)[lod],
      ([4, 2, 1] as const)[lod],
      (s, v) => {
        const t = s * 2 - 1,
          u = side * (f.eye + 21 * t + 1);
        const width =
          (2.4 + 6 * f.p.browThickness) *
          (0.22 + 0.78 * Math.sin(Math.PI * s) ** 0.42) *
          (1.1 - 0.47 * s);
        const y = f.brow + 2.1 * bell(t - 0.26, 0.59) - 1.3 * t * t + width * (v - 0.5);
        const [x, , z] = f.skin(u, y);
        const tone = (0.71 + 0.36 * v) * (1 + 0.15 * Math.cos(62 * s));
        return point(m, f, [x, y, z + 1.36 + 0.38 * Math.sin(v * Math.PI)], u, {}, [
          tone,
          tone,
          tone,
        ]);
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
        const dark = 1 - 0.37 * Math.abs(t) ** 3 - 0.51 * v ** 2;
        return point(m, f, [f.skin(u, 110)[0], y, z], u, { globe: true, orbit: t, white: v }, [
          dark + 0.055,
          dark,
          dark,
        ]);
      },
      false,
      side < 0,
    );
    // Corneal glint belongs to the eye surface. It stays on the cap as
    // the iris travels beneath and is occluded by the upper lid in a blink.
    if (lod < 2)
      m.grid(
        8,
        1,
        (s, v) => {
          const angle = 2 * Math.PI * s;
          const u = side * f.eye - 1.7 + 0.86 * Math.cos(angle) * v,
            y = 111.8 + 0.84 * Math.sin(angle) * v;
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
            (line === 1 ? 0.83 + 0.47 * f.p.femininity : 0.36) *
            (1 + 0.4 * t) *
            (1.01 - t * t) ** 0.4;
          // The entire lash strip inherits the wet line displacement.
          // Evaluating blink closure at each offset instead would collapse
          // both margins onto the same line, erasing lashes in a full blink.
          return m.vertex(
            f.pos([x, y + line * width * (v - 0.22), z + 0.25 + 0.62 * (1 - v)]),
            "head",
            expressions(f, a.at, a.u, a.muscle),
          );
        },
        false,
        side * line < 0,
      );
    });
  }
  brow(d, f, side, id);
}
