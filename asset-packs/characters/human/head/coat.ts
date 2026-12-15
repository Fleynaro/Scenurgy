import type { Draft, V } from "../mesh";
import { expressions, point } from "./expression";
import { type Face, type Side } from "./frame";

/** @param i - Authored follicle index on one side of the head.
 * @returns Coordinates in the supplied face chart and animation offsets in metres. */
type Follicle = (i: number) => { root: V; offsets: Readonly<Record<string, V>> };

/**
 * @param d - Shared inventory and deferred mesh writer.
 * @param f - Current cheek and temple profile.
 * @param side - Anatomical sign.
 * @param amount - Unit coat response. A swept fan of tapered guard
 * hairs turns from the cheekbone at 98 mm down to the jaw at 50 mm.
 * Each tuft rides the muscle field at its root, including cheek puff.
 * @param bind - Alternate registered surface and its actual facial motion.
 */
export function cheekFur(d: Draft, f: Face, side: Side, amount: number, bind?: Follicle): void {
  const prefix = side > 0 ? "ruff.left." : "ruff.right.";
  for (let i = 0; i < 9; i++) {
    // Stagger the roots and reach so the silhouette breaks into clumps.
    // Stay beyond the eye patch (u=52). The upper tufts kick out across
    // the cheek, while the lower ones hang beneath the jaw.
    const u = side * (59 + 4 * Math.sin(7.13 * i));
    const bound = bind?.(i);
    const root = bound?.root ?? f.skin(u, 98 - 6 * i);
    const length = (22 + 4.7 * Math.cos(2.37 * i)) * Math.sqrt(amount);
    const last = i % 4 === 0 ? 2 : i % 2 === 0 ? 1 : 0;
    d.part(prefix + String(i), "FurTuft", "head", f.pos(root), "fur", last, (m, lod) => {
      const offsets = bound?.offsets ?? expressions(f, root, u);
      /** @param angle - Angle in radians about the shaft, starting above.
       * @param v - Root to free end.
       * @param lift - Extra radial factor for individual raised fibres.
       * @param extension - Fractional length change for uneven tips.
       * @returns Vertex on the tuft, including root motion. */
      function hair(angle: number, v: number, lift: number, extension: number) {
        const bend = 4 * v * (1 - v);
        // Root and tip collapse to poles. Centre the widest section
        // one third along the tuft. The root starts 4 mm inside the
        // cheek and the arc curves back towards the ear in profile.
        const w = 2.6 * Math.sqrt(v) * (1 - v);
        const reach = length * v * extension;
        const radial = (4 + 5 * amount) * w * lift;
        const x = root[0] + side * (reach * (1 - 0.044 * i) + 5 * bend - 4 * (1 - v));
        const y = root[1] - reach * (0.44 + 0.087 * i) + radial * Math.cos(angle);
        const z = root[2] - reach * 1.4 - 3 * (1 - v) - 1.8 * radial * Math.sin(angle);
        // Adjacent fibres carry pigment variations, not fixed highlights.
        const pigment =
          (f.retainedOptics ? 1.18 + 0.57 * v : 1.33) *
          (1 + 0.33 * Math.cos(2.2 * i + 4 * angle) * w);
        return m.weld(f.pos([x, y, z]), "head", offsets, [pigment, pigment, pigment]);
      }
      m.grid(
        ([7, 5, 4] as const)[lod],
        ([6, 4, 3] as const)[lod],
        (s, v) => hair(s * 2 * Math.PI, v, 1, 1),
        true,
        side > 0,
      );
      // Shallow longitudinal strands break up the broad outside of
      // the clump. Drop the ribbons at distance, keeping the silhouette.
      const count = ([5, 2, 0] as const)[lod];
      for (let j = 0; j < count; j++) {
        const phase = 2.17 * i + 3.1 * j;
        const reach = 1.06 + 0.17 * Math.sin(phase);
        m.grid(
          1,
          lod ? 4 : 6,
          (s, v) => {
            const angle =
              -Math.PI * ((j + 0.18 + s * 0.44) / count) + 0.13 * Math.sin(5 * v + phase);
            return hair(angle, v, 1.13, reach);
          },
          false,
          side < 0,
        );
      }
    });
  }
}

/**
 * @param d - Shared construction draft.
 * @param f - Common facial chart.
 * @param side - Anatomical sign.
 * @param amount - Unit response of the tactile whiskers. A dark root and
 * warm tip run along each of five slender tapered ribbons on the muzzle.
 * They inherit the smile field at the follicle, without another joint.
 * @param bind - Alternate registered surface and its actual facial motion.
 */
export function whiskers(d: Draft, f: Face, side: Side, amount: number, bind?: Follicle): void {
  const prefix = side > 0 ? "whisker.left." : "whisker.right.";
  for (let i = 0; i < 5; i++) {
    const u = side * (14 + (i % 2) * 6);
    const bound = bind?.(i);
    const root = bound?.root ?? f.skin(u, f.mouth + 19 - i * 2.4);
    const span = (52 + 7 * Math.sin(i * 3.7)) * amount;
    d.part(prefix + String(i), "whisker", "head", f.pos(root), "fur", i % 2 ? 0 : 1, (m, lod) => {
      const offsets = bound?.offsets ?? expressions(f, root, u);
      m.grid(
        1,
        lod ? 4 : 8,
        (s, v) => {
          // Initially emerge 1 mm through the pad, then spread out under
          // gravity. The quadratic drop increases down the row. A half-mm
          // base tapers nearly to zero to avoid a blunt terminal edge.
          const x = root[0] + side * v * span;
          const y =
            root[1] +
            span * (0.15 - 0.082 * i - 0.23 * v) * v +
            (s - 0.5) * (1.06 - v) * Math.sqrt(amount);
          const z = root[2] - 1 + span * (0.67 - 0.82 * v) * v;
          const pigment = f.retainedOptics ? 0.39 + 3.8 * Math.sin(Math.PI * v) : 0.42 + 0.81 * v;
          return m.vertex(f.pos([x, y, z]), "head", offsets, [
            pigment,
            1.15 * pigment,
            1.3 * pigment,
          ]);
        },
        false,
        side > 0,
      );
    });
  }
}

/**
 * @param d - Shared construction draft.
 * @param f - Skin chart supplying positions and motion.
 * @param side - Anatomical sign.
 * @param amount - Unit relief response. The eyebrow arch, temple and
 * jaw each receive a staggered row of imbricated scutes. The visible
 * shield rises from a buried rim, with concentric scale pigment.
 */
export function plates(d: Draft, f: Face, side: Side, amount: number): void {
  const prefix = side > 0 ? "plate.left." : "plate.right.";
  const scale = Math.sqrt(amount);
  // Each row is first |u|, first y, pitch in u and y, number of scutes,
  // horizontal and vertical radii. Leave clear strips for lids and lips.
  const rows = [
    [6, 141, 10.4, 1.5, 6, 5.7, 8],
    [11, 154, 10.4, 1.5, 5, 5.8, 8],
    [58, 132, 0.36, -11, 6, 4, 7],
    [38, 34, 6.4, 6.4, 5, 4.7, 7],
    [22, 77, 9, 1.7, 4, 4.9, 6],
  ] as const;
  for (const [row, [a, b, dx, dy, count, rx, ry]] of rows.entries()) {
    for (let i = 0; i < count; i++) {
      const centre = a + i * dx,
        h = b + i * dy + Math.sin(i * 1.4);
      const root = f.skin(side * centre, h);
      const last = row % 2 === 0 ? 1 : 0;
      d.part(
        prefix + String(row) + "." + String(i),
        "Scute",
        "head",
        f.pos(root),
        "skin",
        last,
        (m, lod) => {
          m.grid(
            lod ? 6 : 10,
            lod ? 1 : 2,
            (s, v) => {
              const angle = s * 2 * Math.PI;
              const tilt = Math.sin(angle) * v;
              // Narrow the lower, free edge of the shield. The parabola
              // rises 2 mm at full response. Bury the edge 1.5 mm into the
              // skin, compensating for the longer chords at medium detail.
              const u = side * (centre + rx * scale * Math.cos(angle) * v * (1 + 0.31 * tilt));
              const y = h + ry * scale * tilt;
              const [x, , z] = f.skin(u, y);
              const at: V = [x, y, z + 2 * amount * (1 - v ** 3) - (1.5 + lod) * v ** 4];
              const shade =
                (f.retainedOptics ? 0.94 - 0.61 * v * v + 0.28 * tilt : 0.94 - 0.3 * v * v) *
                (0.86 + 0.19 * Math.sin(3.6 * i + row));
              return point(m, f, at, u, {}, [shade, shade, shade]);
            },
            true,
            side > 0,
          );
        },
      );
    }
  }
}
