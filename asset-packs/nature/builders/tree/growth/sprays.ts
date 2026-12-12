import type { Vec3 } from "@scenurgy/contracts";
import { add, cross, mix, noise, radial, sat, unit, up } from "./arbor";
import type { Bough, Curve } from "./arbor";
import { linear } from "./mesh";
import type { TreeMesh } from "./mesh";
import type { Growth } from "./controls";

/** @param p - Controls. @param b - Parent. @param bud - Branch-relative
 * index. @returns True for an independently bound flower cluster. */
export function flowering(p: Growth, b: Bough, bud: number) {
  return noise(p.seed, b.index, 104 + bud) < p.blossom;
}

/** @param p - Pigments. @param b - Bough. @param bud - Terminal index.
 * @returns Linear pigments. Dieback thins buds and leaves ochre patches. */
function pigment(p: Growth, b: Bough, bud: number): Vec3 {
  const warm = noise(p.seed, b.index, 118 + bud);
  const young = 0.06 + 0.42 * b.tier + 0.41 * p.variegation * warm;
  const leaf = mix(linear(p.foliage), linear(p.flush), young);
  const late = mix(leaf, linear(p.fall), sat(p.autumn * (0.83 + 0.33 * warm)));
  const base = flowering(p, b, bud) ? mix(linear(p.flowers), [1, 0.95, 0.87], 0.34 * warm) : late;
  return mix(base, [0.4, 0.19, 0.045], p.infection * sat(2.4 * warm - 0.38));
}

/** @param mesh - Writer. @param p - Shape. @param b - Parent.
 * @param bud - Branch-relative slot. @param axis - Reduced parent line.
 * @param level - Detail. Independent planes give each shoot depth at
 * close range. At distance a larger fan represents the same leaf group. */
export function sprays(
  mesh: TreeMesh,
  p: Growth,
  b: Bough,
  bud: number,
  axis: Curve,
  level: number,
) {
  const rnd = (k: number) => noise(p.seed, 900 + b.index * 8 + bud, k);
  const rgb = pigment(p, b, bud),
    blade = Math.max(p.needle, p.pinnate);
  const count = Math.max(1, Math.round(([9, 5, 3, 4, 3][level] ?? 1) * p.leafDensity));
  const envelope = Math.min(p.radius, (1 - p.crownBase) * p.height * 1.3 + 0.28 * p.radius);
  const length = p.cluster * (0.23 * envelope + 0.105 * b.length) * (0.85 + 0.15 * p.leafDensity);
  const terminal = axis(1);
  for (let i = 0; i < count; i++) {
    const r = rnd(4 * i + 1),
      f = (i + 0.5) / count;
    const az = b.angle + 2.39996323 * i + r * 0.95 + bud * 0.79;
    const horizontal = radial(az);
    const overhang = p.pendant * (0.72 + 0.39 * rnd(4 * i + 2));
    // Radiate in the lit half of the crown, or descend in a loose veil.
    const lateral = (1 - overhang * 0.85) * (0.57 + 0.45 * r);
    const vertical = (1.05 - 1.47 * f) * (1 - overhang) - overhang * (0.48 + 1.14 * p.pendant);
    const distance = length * (0.74 + 0.52 * rnd(i * 4 + 3)) * (1 + 0.25 * level);
    let start = mix(axis(0.43 + 0.56 * r), terminal, 0.14);
    let end = add(add(start, horizontal, distance * lateral), up, distance * vertical);
    let width = distance * (0.46 + 0.13 * r);
    if (blade > 0) {
      // Pinnate fronds follow the curved rachis in overlapping segments.
      // Needle fans cover the supporting bough from heel to terminal.
      const station = sat(0.05 + 0.95 * f - 0.68 / count),
        tail = sat(station + (1.51 + 1.22 * p.needle) / count);
      const shoulder = axis(station),
        far = axis(tail);
      const fan = 0.68 + 0.32 * Math.sin(f * Math.PI);
      const reach =
        (0.31 + 0.25 * p.cluster) * Math.min(p.radius, 0.39 * b.length + 0.2 * p.radius);
      const side = (i % 2 === 0 ? 1 : -1) * (0.47 + 0.32 * r) * p.needle;
      const direction = radial(b.angle + side);
      start = mix(start, shoulder, blade);
      end = mix(
        end,
        add(
          add(far, direction, reach * (0.12 + 0.58 * p.needle)),
          up,
          -reach * (0.05 + 0.68 * overhang + 0.71 * p.needle * (0.22 + r)),
        ),
        blade,
      );
      width = width * (1 - blade) + blade * reach * fan * (1.04 + 0.32 * p.needle + 0.11 * level);
    }
    if (level >= 3 && !bud) {
      // At a distance preserve projected *area*, not just the primary
      // branch. Broader irregular silhouettes replace the missing lateral
      // fans. The tree never has to rotate to face a particular observer.
      const reach = length * (0.76 + 0.59 * r);
      const veil = p.pendant * (0.9 + r);
      const anchor = axis(0.22 + 0.43 * f);
      const spread = radial(az + 0.94 * i);
      const crown = add(
        add(terminal, spread, reach * (1.01 - 0.64 * p.pendant)),
        up,
        reach * (1.14 - 0.78 * f - 1.59 * veil),
      );
      const lower = add(
        add(terminal, radial(b.angle + (f - 0.5) * 3), 0.24 * b.length),
        up,
        -reach * (0.19 + 0.92 * r),
      );
      const spreadTip = add(axis(0), radial(b.angle + (f - 0.5) * 5.4), b.length * 1.15);
      const curtain = level === 4 ? ([spreadTip[0], lower[1], spreadTip[2]] as const) : lower;
      // Keep the bases of remote needle skirts touching the leader, and
      // make the retained whorl represent the selected-out sectors.
      const collar = add(axis(0.02), up, reach * (0.55 + 0.73 * r));
      start = mix(mix(anchor, collar, p.needle), start, p.pinnate);
      end = mix(mix(crown, curtain, p.needle), end, p.pinnate);
      width =
        (1 - p.pinnate) * (1.39 + 0.39 * r + 1.07 * p.needle) * (length + 0.076 * b.length) +
        p.pinnate * width;
    }
    const tip: Vec3 = [end[0], Math.max(end[1], p.height * (0.018 + 0.104 * p.pendant)), end[2]];
    const along = unit(add(tip, start, -1));
    const transverse = unit(cross(Math.abs(along[1]) > 0.93 ? radial(az + 0.46 * r) : up, along));
    const roll = (i % 2 === 0 ? 1 : -1) * (0.14 + r * 1.17) * (1 - 0.79 * p.pinnate);
    const side = add(
      add([0, 0, 0], transverse, width * Math.cos(roll)),
      cross(along, transverse),
      width * Math.sin(roll),
    );
    const tint = (0.83 + 0.26 * b.tier) * (1 + p.variegation * (0.99 * rnd(4 * i + 4) - 0.48));
    // Do not let one very wide diagonal substitute leaf plane bury the
    // whole lower stem or cut through soil at low detail.
    const verticalLimit = Math.max(
      0.01,
      Math.min(start[1], tip[1]) - p.height * (0.018 + 0.091 * p.pendant),
    );
    const delta: Vec3 = [
      side[0],
      Math.sign(side[1]) * Math.min(verticalLimit, Math.abs(side[1])),
      side[2],
    ];
    mesh.card(
      start,
      tip,
      delta,
      [tint * rgb[0], tint * rgb[1], tint * rgb[2]],
      1 + Math.floor(rnd(83 + i) * 3),
    );
  }
}

/** @param mesh - Writer. @param p - Shape. @param b - Parent.
 * @param bud - Branch number. @param axis - Parent interpolant.
 * @param level - Detail. Real twig ribbons keep winter crowns readable. */
export function twigFan(
  mesh: TreeMesh,
  p: Growth,
  b: Bough,
  bud: number,
  axis: Curve,
  level: number,
) {
  const count = Math.ceil((level === 0 ? 6 : 3) * p.twigs),
    bark = linear(p.bark);
  for (let i = 0; i < count; i++) {
    const rnd = (k: number) => noise(p.seed, 2200 + b.index * 8 + bud, i * 8 + k);
    const foot = axis(0.42 + (0.53 * i) / count);
    const angle = b.angle + (i % 2 === 0 ? 1 : -1) * (0.45 + 1.8 * rnd(1));
    const extent = (0.089 * p.radius + 0.081 * b.length) * (0.45 + rnd(2));
    const tip = add(add(foot, radial(angle), extent), up, extent * (1.21 * rnd(3) - p.pendant));
    const width = Math.min(0.045 * b.radius, extent * 0.088) + 0.003;
    mesh.tube(
      (t) => mix(foot, tip, t),
      [0, 1],
      (t) => width * (1 - 0.89 * t),
      2,
      bark,
    );
    if (level === 0 && p.twigs > 0.4) {
      const start = mix(foot, tip, 0.6);
      const end = add(add(start, radial(angle + 1.1), extent * 0.45), up, extent * (rnd(4) - 0.24));
      mesh.tube(
        (t) => mix(start, end, t),
        [0, 1],
        (t) => width * (0.55 - 0.47 * t),
        2,
        bark,
      );
    }
  }
}
