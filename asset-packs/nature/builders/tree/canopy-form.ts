import type { Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { CanopyMesh } from "./canopy-mesh";
import type { CrossSection } from "./canopy-mesh";

/** Stock metres before the accepted instance's age/height and root scaling.
 * The 1.84 m radial ceiling includes every spray; no wind displacement. */
export const stockRadius = 0.42;
export const treeSpecies = ["spruce", "oak", "palm"] as const;
export type TreeSpecies = (typeof treeSpecies)[number];
export type TreeDetail = 0 | 1 | 2;
const bark: Vec3 = [0.151, 0.079, 0.035];
const golden = Math.PI * (3 - Math.sqrt(5));

/** @param species - The same grove always reuses one indexed prototype.
 * @returns Stable shoot count. All carry their primary leaf or needle mass
 * through distance changes. Secondary lobes may disappear, never renumber. */
export const shootCount = (species: TreeSpecies) =>
  species === "spruce" ? 18 : species === "oak" ? 9 : 12;

/** @param x - Depth along a limb. @param y - Height. @param z - Lateral.
 * @param angle - Phyllotactic phase. @returns Right-handed world point. */
function radial(x: number, y: number, z: number, angle: number): Vec3 {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return [x * c - z * s, y, z * c + x * s];
}

/** @param species - Stable botanical family. @returns Number of separately
 * attributable peripheral leaf bundles per shoot at the reference level. */
export const peripheralCount = (species: TreeSpecies) => (species === "spruce" ? 8 : 16);

/** @param out - Shared indexed stock. @param i - Shoot ordinal. @param j - Stable sprig.
 * @param root - Inside the parent foliage. @param a - Direction of the side shoot.
 * @param length - Horizontal span. @param lift - Signed droop.
 * @param width - Width of the diamond fold. @param color - Linear diffuse.
 * A closed four-sided cross section yields eight real front/back triangles.
 * Do not cut holes with an alpha mask that disagrees with CPU optical rays. */
function fringe(
  out: CanopyMesh,
  i: number,
  j: number,
  root: Vec3,
  a: number,
  length: number,
  lift: number,
  width: number,
  color: Vec3,
) {
  const at = (f: number, y: number, z: number): Vec3 => {
    const v = radial(length * f, lift * f + y, z, a);
    return [v[0] + root[0], v[1] + root[1], v[2] + root[2]];
  };
  out.shell(["tip", i, j].join("-"), color, 4, root, at(1, 0, 0), [
    (c, s) => at(0.5, s * width * 0.48, c * width),
  ]);
}

/** @param out - Single physical stock draw. @param species - Growth habit.
 * @param detail - Requested ring sampling only. Deepest bark is below zero
 * so a small local bank slope does not leave a floating horizontal disk. */
function trunk(out: CanopyMesh, species: TreeSpecies, detail: TreeDetail): void {
  const height = species === "oak" ? 4.78 : species === "palm" ? 4.96 : 5.958;
  const bend = species === "palm" ? 0.19 : species === "oak" ? 0.09 : 0.042;
  const thick = species === "palm" ? 0.49 : species === "oak" ? 0.82 : 0.74;
  const cuts =
    detail === 0
      ? [-0.04, 0, 0.09, 0.28, 0.55, 0.79, 0.995]
      : detail === 1
        ? [-0.04, 0.12, 0.58, 0.995]
        : [-0.04, 0.995];
  out.shell(
    "stem",
    species === "palm" ? [0.227, 0.146, 0.075] : bark,
    [9, 6, 4][detail] ?? 4,
    [0, -0.28, 0],
    [0, height, 0],
    cuts.map(
      (t): CrossSection =>
        (c, s, i) => {
          const grain = 0.958 + 0.042 * Math.cos(i * 4.8 + t * 1.75);
          const r =
            stockRadius *
            thick *
            grain *
            (t <= 0 ? 1 : 0.82 - (species === "palm" ? 0.34 : 0.69) * t);
          return [
            bend * Math.sin(t * Math.PI) + r * c,
            height * t,
            0.47 * bend * Math.sin(t * 2 * Math.PI) + r * s,
          ];
        },
    ),
    true,
  );
}

/** @param out - Target indexed batch. @param i - Stable branch ordinal.
 * @param a - Azimuth. @param h - Starting height. @param rise - Vertical gain.
 * @param reach - Horizontal extent of wood. @param r - Root radius.
 * @param detail - Requested structure. Endpoints penetrate their parent's
 * real surfaces: no detached floating bolt at a branch fork. */
function wood(
  out: CanopyMesh,
  i: number,
  a: number,
  h: number,
  rise: number,
  reach: number,
  r: number,
  detail: TreeDetail,
) {
  const at = (t: number, u: number, v: number) => radial(t * reach, h + rise * t + v, u, a);
  const ring =
    (t: number): CrossSection =>
    (c, s) => {
      const w = r * (1 - 0.72 * t);
      return at(t, c * w, s * w * Math.hypot(1, rise / reach));
    };
  out.shell(
    "limb-" + String(i),
    bark,
    detail === 0 ? 5 : 3,
    at(0, 0, 0),
    at(1, 0, 0),
    detail === 2 ? [ring(0.29)] : [ring(0.12), ring(0.93)],
  );
}

/** @param out - One instanced stock batch. @param i - Shoot order.
 * @param a - Azimuth. @param detail - Local LOD. Spruce whorls use
 * independent drooping sprays in a golden-angle spiral, never stacked cones. */
function spruce(out: CanopyMesh, i: number, a: number, detail: TreeDetail) {
  const t = i / 17;
  const h = 1.94 + 3.94 * t;
  const d = (1.58 - 1.07 * t * t) * (0.92 + 0.065 * Math.cos(i * 4.1));
  const slope = 0.55 - 0.73 * t;
  if (!detail) wood(out, i, a, h, -slope * 0.8, d * 0.88, 0.045, detail);
  const cuts = detail === 0 ? [0.09, 0.36, 0.64, 0.9] : detail === 1 ? [0.17, 0.69] : [0.42];
  const shade = 0.87 + 0.24 * t + 0.11 * Math.cos(i * 2.1);
  out.shell(
    "spray-" + String(i),
    [0.036 * shade, 0.128 * shade, 0.058 * shade],
    detail === 0 ? 6 : 4,
    radial(0, h, 0, a),
    radial(d, h - slope - 0.11, 0, a),
    cuts.map(
      (f): CrossSection =>
        (c, s, j) => {
          const w =
            (1 - 0.49 * t) * (1.03 - 0.74 * f) * (0.86 + 0.14 * Math.cos(i + j * 4.2 + f * 8));
          // An arched upper surface catches sky light; the outer edges dip
          // below the rachis. Narrower trailing tips leave real optical gaps.
          return radial(
            d * f,
            h - slope * f + 0.06 + (detail === 2 ? 1.06 : 0.68) * w * s - 0.19 * w * c * c,
            c * w,
            a,
          );
        },
    ),
  );
  if (!detail)
    for (let j = 0; j < peripheralCount("spruce"); j++) {
      const f = 0.22 + 0.177 * Math.floor(j / 2),
        sign = j % 2 ? 1 : -1;
      const spread = (1 - 0.46 * t) * (0.97 - 0.69 * f);
      const root = radial(d * f, h - slope * f + 0.017, sign * spread * 0.34, a);
      const tilt = 0.84 + 0.26 * Math.sin(j * 2.1 + i);
      fringe(
        out,
        i,
        j,
        root,
        a + sign * tilt,
        spread * 0.99,
        -spread * (0.21 + 0.23 * Math.cos(i + j * 3.6)),
        0.154 - 0.075 * t,
        [0.046 * shade, 0.159 * shade, 0.058 * shade],
      );
    }
}

/** @param out - One instanced stock batch. @param i - Shoot order.
 * @param a - Azimuth. @param detail - Local LOD. Oak stems fork into
 * different-sized primary crowns. Two additional small lateral leaf
 * clusters share each branch at close range, with separate surface IDs. */
function oak(out: CanopyMesh, i: number, a: number, detail: TreeDetail) {
  const t = i / 8;
  const y = 2.92 + 2.27 * t,
    d = 0.885 - 0.77 * t * t * t;
  const base = 1.09 + 2.91 * t;
  wood(out, i, a, base, y - base, d + 0.08, 0.098 - 0.056 * t, detail);
  const mass = (
    id: string,
    x: number,
    z: number,
    h: number,
    r: number,
    k: number,
    small: boolean,
  ) => {
    const cuts =
      small || detail === 1 ? [-0.45, 0.51] : detail === 2 ? [0] : [-0.79, -0.28, 0.29, 0.77];
    const color = 0.82 + 0.21 * t + 0.15 * Math.cos(i * 2.6 + z);
    const rgb: Vec3 = [0.089 * color, 0.196 * color, 0.034 * color];
    out.shell(
      id,
      rgb,
      small ? 4 : detail > 0 ? 5 : 7,
      radial(x, h - k, z, a),
      radial(x, h + k, z, a),
      cuts.map(
        (f): CrossSection =>
          (c, s, j) => {
            const radius =
              r * Math.sqrt(1 - f * f) * (0.85 + 0.15 * Math.sin(2 * i + 4.9 * j + 3 * f));
            return radial(x + radius * c, h + k * f, z + radius * s, a);
          },
      ),
      true,
    );
  };
  mass(
    "spray-" + String(i),
    d,
    0,
    y,
    detail === 0 ? 0.68 + 0.13 * t : 0.86 + 0.18 * t,
    (detail === 0 ? 0.91 : 1.05) + 0.08 * Math.sin(i * 1.8),
    false,
  );
  if (!detail)
    for (const sign of [-1, 1])
      mass(
        (sign < 0 ? "left-" : "right-") + String(i),
        d + 0.21,
        sign * 0.47,
        y - 0.13 + sign * 0.17,
        0.43,
        0.56,
        true,
      );
  if (!detail)
    for (let j = 0; j < peripheralCount("oak"); j++) {
      const az = a + golden * j + 0.14 * Math.cos(i * 6.51);
      // A crown is a cluster of leaf pads, not a ball with outward
      // spikes. Stagger their heights and lean the equatorial folds into
      // the core so every visible island contains a supported inner end.
      const root = radial(d, y, 0, a);
      const rise = 0.61 * Math.sin(j * 2.94 + i * 3.7);
      const reach = (0.51 + 0.12 * t) * (1 - 0.39 * rise * rise);
      const at = (x: number, h: number, z: number): Vec3 => {
        const v = radial(x + reach, rise + h, z, az);
        return [v[0] + root[0], v[1] + root[1], v[2] + root[2]];
      };
      const lit = 0.77 + 0.19 * Math.cos(i + j * 1.3) + 0.23 * t + 0.18 * rise;
      out.shell(
        ["tip", i, j].join("-"),
        [0.088 * lit, 0.189 * lit, 0.032 * lit],
        4,
        at(-0.11, -0.33, 0),
        at(0.07, 0.39, 0),
        [(c, s) => at(c * 0.312, 0.09 * s + 0.04 * c, 0.387 * s)],
        true,
      );
    }
}

/** @param out - Single instanced stock batch. @param i - Frond order.
 * @param a - Azimuth. @param detail - Requested folds only. Older leaves
 * drape down from the rosette, young central spears grow upward. Opaque
 * upper and lower faces are separated by a shallow but nonzero ridge. */
function palm(out: CanopyMesh, i: number, a: number, detail: TreeDetail) {
  const age = i / 11;
  const reach = 1.72 - 0.97 * age ** 3;
  const h = 4.81 + 0.108 * age;
  const tip = 3.61 + 2.69 * age;
  const arc = (f: number) => h + (tip - h) * f + (0.92 - 0.71 * age) * 4 * f * (1 - f);
  const cuts =
    detail === 0
      ? [0.09, 0.24, 0.38, 0.52, 0.66, 0.8, 0.93]
      : detail === 1
        ? [0.24, 0.53, 0.8]
        : [0.52];
  const v = 0.79 + 0.31 * age;
  out.shell(
    "spray-" + String(i),
    [0.074 * v, 0.213 * v, 0.042 * v],
    4,
    radial(0, h, 0, a),
    radial(reach, tip, 0, a),
    cuts.map(
      (f, j): CrossSection =>
        (c, s) => {
          const w =
            Math.sqrt(f * (1 - f)) *
            (detail === 0 ? 0.48 : 0.85 - 0.23 * age) *
            (0.94 + 0.06 * Math.cos(j * 3.1));
          return radial(reach * f, arc(f) + w * (0.27 * s - 0.11 * c * c), c * w, a);
        },
    ),
  );
  if (!detail)
    for (let j = 0; j < peripheralCount("palm"); j++) {
      const f = 0.13 + 0.101 * Math.floor(j / 2),
        sign = j % 2 ? 1 : -1;
      const spread = Math.sqrt(f * (1 - f)) * (0.96 - 0.26 * age);
      fringe(
        out,
        i,
        j,
        radial(reach * f, arc(f), 0, a),
        a + sign * 1.11,
        spread,
        -0.08 - spread * (0.22 + 0.29 * f),
        0.105 - 0.04 * age,
        [0.096 * v, 0.216 * v, 0.036 * v],
      );
    }
}

/** @param species - Trusted descriptor. @param detail - One requested
 * representation; do not build or decimate higher-detail intermediates.
 * @returns One indexed, pickable, opaque local stock batch. */
export function canopyGeometry(species: TreeSpecies, detail: TreeDetail): GeometryBatch {
  if (!treeSpecies.includes(species) || ![0, 1, 2].includes(detail))
    throw Error("Unknown tree stock");
  const out = new CanopyMesh();
  trunk(out, species, detail);
  for (let i = 0; i < shootCount(species); i++) {
    const a = golden * i + 0.125 * Math.sin(i * 1.7);
    if (species === "oak") oak(out, i, a, detail);
    else if (species === "spruce") spruce(out, i, a, detail);
    else palm(out, i, a, detail);
  }
  return out.finish();
}
