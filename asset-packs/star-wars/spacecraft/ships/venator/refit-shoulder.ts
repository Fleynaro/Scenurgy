import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, inside, out, up } from "../cruiser/mesh";
import { plate, section, trim } from "./loft";
import type { RefitSkin } from "./refit-skin";
import type { Paint } from "./skin";

// The shoulder starts at the last full-width station, reaches the back
// corner of the side bay, stays flat down the bay, then joins the bow.
// All coordinates are metres in the unscaled 1000 m ship drawing.
const tail = -278,
  back = -157,
  front = -81,
  nose = -20;
const root = section(tail),
  waist = section(back);
const run = (f: typeof root) => f[2] - trim(f) - f[1];
// The inner edge of the rolled lip is one metre ABOVE the outside. Keep
// the 32/157 fall of the wide fin over the remaining 35 metres of plating
// instead of requiring a 29/35 slope to meet the original low side wall.
const fall = (root[3] - root[4] - 1) / run(root);
const lift = waist[3] - fall * run(waist) - 1 - waist[4];

/** @param z - Drawing station along the ship (+Z towards the bow).
 * @returns Upper rail displacement. Each interval is affine because both
 * the old edge height and the available breadth vary linearly. Thus the
 * wing stays planar even across the change of sweep at the side hangar;
 * the opposite forward bevel eases back to the unchanged foredeck. */
export function waistRise(z: number): number {
  if (z <= tail || z >= nose) return 0;
  if (z < back) return lift * ((z - tail) / (back - tail));
  if (z > front) return lift * ((nose - z) / (nose - front));
  return lift;
}

/** @param x - Unsigned transverse position. @param z - Axial station.
 * @returns Dorsal armour height, before plate seams. Only the feet of
 * equipment may inherit this value: a warped drum is not a rigid object. */
function deck(x: number, z: number): number {
  const f = section(z);
  return x <= f[1] ? f[3] : plate([z, f[1], f[2], f[3], f[4] + waistRise(z)], x)[1];
}

// Place all eight decorative heads on one ship-local waterline. The top
// datum clears the command deck; this is a visual silhouette, not a moving
// mechanism. Mirror and independent beam stretch happen only in Facets.
const x = 83,
  y = 55;
const sides = [-1, 1] as const;

/** @param m - Single wing writer. @param z - Centre of the pedestal.
 * Join the footprint to a horizontal cap. A buried skirt allows for relief
 * and the triangulated forward transition. Never bend the cap to the rake. */
function pedestal(m: RefitSkin, z: number) {
  // Square shoes match the surrounding plates. Their bottom corners land
  // independently on the slope, while the stepped rim stays horizontal.
  const far = m.level === 2;
  const cap = far ? 50 : 44.5;
  const at = (dx: number, dz: number, height?: number): Vec3 => [
    x + dx,
    height ?? deck(x + dx, z + dz) - 1.25,
    z + dz,
  ];
  for (const s of sides) {
    const flank = s === 1 ? out : inside,
      end = s === 1 ? bow : aft;
    m.face(
      "slate",
      flank,
      at(8 * s, -8),
      at(8 * s, 8),
      at(7.5 * s, 7.5, cap),
      at(7.5 * s, -7.5, cap),
    );
    m.face(
      "steel",
      end,
      at(-8, 8 * s),
      at(8, 8 * s),
      at(7.5, 7.5 * s, cap),
      at(-7.5, 7.5 * s, cap),
    );
    if (m.level === 0) {
      m.face(
        "ash",
        flank,
        at(7.5 * s, -7.5, cap),
        at(7.5 * s, 7.5, cap),
        at(6.6 * s, 6.6, 45.5),
        at(6.6 * s, -6.6, 45.5),
      );
      m.face(
        "ash",
        end,
        at(-7.5, 7.5 * s, cap),
        at(7.5, 7.5 * s, cap),
        at(6.6, 6.6 * s, 45.5),
        at(-6.6, 6.6 * s, 45.5),
      );
      // Two embedded ribs either side of a flat tongue, tapering back
      // into the skin. Their feet are hidden; no extra back faces.
      const rib = (u: number, v: number, h: number): Vec3 => {
        const t = x + 7 + 12 * u,
          w = z + s * (6 + v * (3.5 - 1.8 * u));
        return [t, deck(t, w) + h, w];
      };
      const a = rib(0, -1, 3.25),
        b = rib(0, 1, 3.25),
        c = rib(1, 1, 0.68),
        d = rib(1, -1, 0.68);
      m.face("steel", up, a, b, c, d);
      m.face("trench", end, b, c, rib(1, 1, -1), rib(0, 1, -1));
      m.face("trench", s === 1 ? aft : bow, a, d, rib(1, -1, -1), rib(0, -1, -1));
      m.face("slate", out, d, c, rib(1, 1, -1), rib(1, -1, -1));
    }
  }
  const w = m.level === 0 ? 6.6 : 7.5;
  m.tile("steel", m.level === 0 ? 45.5 : cap, x - w, x + w, z - w, z + w, up);
  if (far) return;
  // Fleet distance merges this plinth and its neck into one short base.
  const ring = (i: number, r: number, h: number): Vec3 => {
    const angle = ((i % 8) + 0.5) * (Math.PI / 4);
    return [x + r * Math.cos(angle), h, z + r * Math.sin(angle)];
  };
  for (let i = 0; i < 8; i++) {
    const a = ring(i, 5.2, cap),
      b = ring(i + 1, 5.2, cap);
    const normal: Vec3 = [a[0] + b[0] - 2 * x, 0, a[2] + b[2] - 2 * z];
    m.face("trench", normal, a, b, ring(i + 1, 4.4, 50.8), ring(i, 4.4, 50.8));
  }
}

/** @param m - Reflected metal writer. @param z - Centre of the head.
 * The reference reads as a squat transverse drum, with a dark stepped
 * centre, pale outer rims and recessed end discs. Use one continuous loft
 * for both ends. Alternating flutes use sectors, not individual boxes. */
function drum(m: RefitSkin, z: number) {
  if (m.level === 2) {
    m.box("steel", [x - 6, y - 6, z - 11], [x + 6, y + 6, z + 11]);
    m.face(
      "window",
      out,
      [x + 6.1, y, z - 6],
      [x + 6.1, y, z + 6],
      [x + 6.1, y + 2, z + 6],
      [x + 6.1, y + 2, z - 6],
    );
    return;
  }
  const near = m.level === 0,
    n = near ? 12 : 8;
  const ring = (i: number, r: number, dz: number): Vec3 => {
    const angle = ((i % n) + 0.5) * ((2 * Math.PI) / n);
    return [x + r * Math.cos(angle), y + r * Math.sin(angle), z + dz];
  };
  for (let i = 0; i < n; i++) {
    const a = ring(i, 6.65, -9),
      b = ring(i + 1, 6.65, -9);
    const normal: Vec3 = [a[0] + b[0] - 2 * x, a[1] + b[1] - 2 * y, 0];
    m.face("steel", normal, a, b, ring(i + 1, 6.65, 9), ring(i, 6.65, 9));
    for (const s of sides) {
      const end = s < 0 ? aft : bow;
      const band = (paint: Paint, norm: Vec3, r: number, t: number, u: number, v: number) => {
        m.face(
          paint,
          norm,
          ring(i, r, s * t),
          ring(i + 1, r, s * t),
          ring(i + 1, u, s * v),
          ring(i, u, s * v),
        );
      };
      band("slate", normal, 6.65, 9, 7.1, 11.5);
      if (near) {
        band(i % 2 ? "slate" : "carbon", end, 7.1, 11.5, 4.15, 11.9);
        band("slate", normal, 4.15, 11.9, 3.65, 13.55);
      }
      const r = near ? 3.65 : 7.1,
        depth = near ? 13.55 : 11.5;
      m.face(near ? "ash" : "trench", end, ring(i, r, s * depth), ring(i + 1, r, s * depth), [
        x,
        y,
        z + s * depth,
      ]);
    }
  }
  if (near)
    for (const s of sides) {
      const v = z + 13.6 * s;
      m.face(
        "trench",
        s > 0 ? bow : aft,
        [x - 2.7, y - 1.05, v],
        [x + 2.7, y - 1.05, v],
        [x + 2.7, y + 1.05, v],
        [x - 2.7, y + 1.05, v],
      );
    }
  // Armour hood, dark recess, luminous strip. No light is painted
  // onto the adjacent metal; the two lenses inherit the navigation circuit.
  m.tile("slate", y + 7.4, x - 3.9, x + 3.9, z - 7.4, z + 7.4, up);
  for (const s of sides) {
    const edge = (u: number, v: number, h: number): Vec3 => [x + u, y + h, z + v];
    m.face(
      "steel",
      s === 1 ? out : inside,
      edge(s * 5.5, -8, 3.2),
      edge(s * 5.5, 8, 3.2),
      edge(s * 3.9, 7.4, 7.4),
      edge(s * 3.9, -7.4, 7.4),
    );
    m.face(
      "slate",
      s === 1 ? bow : aft,
      edge(-5.5, s * 8, 3.2),
      edge(5.5, s * 8, 3.2),
      edge(3.9, s * 7.4, 7.4),
      edge(-3.9, s * 7.4, 7.4),
    );
  }
  if (near) m.tile("trench", y + 7.48, x - 2.5, x + 2.5, z - 5, z + 5, up);
  const frontPanel = (paint: Paint, dx: number, dy: number, h: number, w: number) => {
    const u = x + dx;
    m.face(
      paint,
      out,
      [u, y + dy, z - w],
      [u, y + dy, z + w],
      [u, y + dy + h, z + w],
      [u, y + dy + h, z - w],
    );
  };
  m.box("carbon", [x + 4.8, y - 0.1, z - 8], [x + 6.73, y + 3.1, z + 8]);
  frontPanel("signal", 6.84, 0.85, 1.4, 5.9);
  if (near) frontPanel("ash", 6.84, 2.64, 0.32, 7.8);
  // Compact paired silhouettes. Concentric contour changes read at close
  // range; medium uses a single tapered stroke. Neither carries animation.
  for (const s of sides) {
    const v = z + s * 5.15,
      h = y - 2;
    const n = near ? 5 : 4;
    const at = (i: number, dx: number, r: number): Vec3 => {
      const angle = ((i % n) * 2 * Math.PI) / n;
      return [x + dx, h + r * Math.cos(angle), v + r * Math.sin(angle)];
    };
    for (let i = 0; i < n; i++) {
      const a = at(i, 4, 1.6),
        b = at(i + 1, 4, 1.6);
      const normal: Vec3 = [0, a[1] + b[1] - 2 * h, a[2] + b[2] - 2 * v];
      const band = (paint: Paint, dx: number, r: number, ex: number, t: number) => {
        m.face(paint, normal, at(i, dx, r), at(i + 1, dx, r), at(i + 1, ex, t), at(i, ex, t));
      };
      if (near) {
        band("slate", 4, 1.65, 10, 1.5);
        band("steel", 10, 1.5, 11, 1.05);
        band("ash", 11, 1.05, 18, 0.88);
        band("steel", 18, 0.88, 21, 1.1);
      } else band("steel", 4, 1.6, 21, 1.1);
      m.face("carbon", out, at(i, 21, 1.1), at(i + 1, 21, 1.1), [x + 21, h, v]);
    }
  }
}

/** @param m - Receiving wing. @param z - Centre between successive heads.
 * A raked lighting cowl rises out of the skin. Wider feet hide the attachment
 * line on the bevel, whilst the inlaid lens follows the cowl's actual plane. */
function cowl(m: RefitSkin, z: number) {
  // Sink the skirt through the bevel at the forward end of the row.
  // Extending the same plane downwards keeps the lens flush and the
  // bottom sealed, even across the break at the next station.
  const outer = (u: number, v: number, h = 0): Vec3 => [
    85 - 5 * u + h,
    40 + 9 * u,
    z + (17.3 - 2.3 * u) * v,
  ];
  const low = -1.65,
    a = outer(low, -1),
    b = outer(low, 1),
    c = outer(1, 1),
    d = outer(1, -1);
  const rear = (s: number): Vec3 => [64, 49, z + s * 15];
  // A distant proxy preserves the luminous stripe and the row's rhythm.
  if (m.level !== 2) {
    m.face("slate", out, a, b, c, d);
    m.face("dusk", up, d, c, rear(1), rear(-1));
    for (const s of sides) {
      const edge = outer(low, s),
        high = outer(1, s);
      m.face("steel", s > 0 ? bow : aft, edge, high, rear(s), [64, edge[1], edge[2]]);
    }
    m.face("ash", inside, [64, a[1], a[2]], [64, b[1], b[2]], rear(1), rear(-1));
    if (m.level === 0) {
      m.face(
        "carbon",
        out,
        outer(0.19, -0.81, 0.12),
        outer(0.19, 0.81, 0.12),
        outer(0.71, 0.81, 0.12),
        outer(0.71, -0.81, 0.12),
      );
      m.face("steel", up, outer(1, -0.85), outer(1, 0.85), [65, 49.1, z + 12], [65, 49.1, z - 12]);
    }
  } else m.face("slate", out, a, b, c, d);
  m.face(
    "signal",
    out,
    outer(0.34, -0.67, 0.21),
    outer(0.34, 0.67, 0.21),
    outer(0.56, 0.67, 0.21),
    outer(0.56, -0.67, 0.21),
  );
}

/** @param m - Mirrored skin. @param port - Select the proper ownership chain.
 * Stable stations are numbered from aft to bow. These are distinct picked
 * components, but share existing wing finishes and draw buffers. */
export function shoulderRow(m: RefitSkin, port: boolean) {
  const side = port ? "port" : "starboard";
  for (const [index, i] of (["1", "2", "3", "4"] as const).entries()) {
    const z = -237 + 64 * index;
    m.use(`${side}Turret${i}`);
    pedestal(m, z);
    drum(m, z);
    m.use(`${side}Light${i}`);
    cowl(m, z + 32);
  }
  m.use(port ? "portWing" : "starboardWing");
}
