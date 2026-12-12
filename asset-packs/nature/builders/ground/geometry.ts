import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { CanopyMesh } from "../tree/canopy-mesh";
import type { CrossSection } from "../tree/canopy-mesh";
import { coverParts } from "./parts";
import type { CoverForm, CoverLevel, CoverShell } from "./parts";

/** Unscaled footprint around a true surface anchor, in metres. Includes
 * every bent tip, not just the part of the stock buried in soil. */
export const coverRadius = 0.66;
const spiral = Math.PI * (3 - Math.sqrt(5)); // opposite gaps on successive turns

/** @param angle - Phase around +Y, from +X towards +Z.
 * @returns Local radial, height and tangential metres mapped to XYZ.
 * Unit Jacobian keeps CCW shell winding valid for every spiral turn. */
function frame(angle: number) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return (r: number, y: number, w: number): Vec3 => [r * c - w * s, y, r * s + w * c];
}

/** @param out - Indexed stock draw. @param part - One individual blade.
 * @param wet - Narrower, upright rushes at the waterline.
 * @param level - Coarse forms represent a clump by fewer, broader leaves.
 * The quadratic lean creates a fan. A shallow elliptical fold gives each
 * side a real surface, unlike an alpha-tested billboard. Lower sheaths
 * converge slightly below grade so the stock cannot hover on a slope. */
function blade(out: CanopyMesh, part: CoverShell, wet: boolean, level: CoverLevel) {
  const { ordinal: i, rays, rings, key } = part;
  const angle = i * spiral,
    rotate = frame(angle);
  // Alternating adult and new growth; keep the first three persistent
  // blades at different angles and heights, not three parallel fins.
  const reach = (wet ? 0.19 : 0.31) * (1 - 0.55 * Math.cos(2.8 * angle + 1.7));
  const top = (wet ? 0.62 : 0.42) * (1 + 0.28 * Math.sin(1.72 * angle + 1.4));
  const width = (wet ? 0.018 : 0.024) * (level === 0 ? 1 : level === 1 ? 1.44 : 2.1);
  const about = (t: number, c: number, s: number) => {
    // A diamond edge at the far tier must still read as a fold. Keep
    // thickness even when a blade is viewed end-on from over the bank.
    const taper = 0.45 + 0.55 * Math.sin(Math.PI * t);
    return rotate(
      reach * t * t + width * taper * c * 0.23,
      -0.047 + ((top + 0.047) * Math.sin(t * 1.47)) / Math.sin(1.47),
      0.052 * Math.sin(t * 2.8 + angle) * t + width * taper * s,
    );
  };
  const cuts = Array.from(
    { length: rings },
    (_, j): CrossSection =>
      (c, s) =>
        about((j + 1) / (rings + 1), c, s),
  );
  const green = 0.173 + 0.058 * Math.sin(angle * 1.4);
  out.shell(
    key,
    wet ? [green * 0.52, green * 1.03, 0.041] : [green * 0.78, green, 0.033],
    rays,
    about(0, 0, 0),
    about(1, 0, 0),
    cuts,
    true,
  );
}

/** @param out - Shared stock. @param part - Upright stalk or emergent
 * brown flower spike. The spike sleeve starts below the stalk tip so the
 * pair stays connected even in the direct three-sided silhouette. */
function stalk(out: CanopyMesh, part: CoverShell) {
  const spike = part.kind === "Spike";
  const at = (t: number, c: number, s: number): Vec3 => {
    const y = spike ? 0.81 + 0.29 * t : -0.065 + 1.0 * t;
    const radius = spike ? 0.026 : 0.013;
    return [y * 0.109 + c * radius, y, -y * 0.03 + s * radius];
  };
  out.shell(
    part.key,
    spike ? [0.201, 0.081, 0.024] : [0.081, 0.19, 0.023],
    part.rays,
    at(0, 0, 0),
    at(1, 0, 0),
    Array.from(
      { length: part.rings },
      (_, i): CrossSection =>
        (c, s) =>
          at((i + 1) / (part.rings + 1), c, s),
    ),
    true,
  );
}

/** @param out - Shared stock. @param part - One woody cane or its clump
 * of leaves, including new peripheral tips. @param level - Coarsening broadens the central sprig, not
 * the root disc. The first vertical leader survives every representation.
 * Other shoots diverge from the crown using the same golden-angle layout. */
function twig(out: CanopyMesh, part: CoverShell, level: CoverLevel) {
  const { key, rays, rings } = part,
    i = part.kind === "Shoot" ? Math.floor(part.ordinal / 3) : part.ordinal,
    angle = i * spiral;
  const rotate = frame(angle);
  const h = i ? 0.216 + 0.075 * Math.cos(angle * 1.57) : 0.376;
  const r = i ? 0.254 + 0.039 * Math.sin(angle * 1.3) : 0;
  if (part.kind === "Shoot") {
    // A second, nested whorl gives each older leafy sprig three new tips.
    // Keep the bottom pole inside that packet rather than simply aligning
    // the end points. Draw the new, brighter growth as closed, folded fans.
    const phase = part.ordinal * spiral;
    const start = rotate(r, h + 0.023, 0);
    const bud = frame(angle + ((part.ordinal % 3) - 1) * 1.28 + 0.43 * Math.sin(phase));
    const reach = 0.21 + 0.064 * Math.sin(phase * 1.43);
    const rise = 0.19 + 0.135 * Math.cos(phase * 1.28);
    const leaf = (t: number, c: number, s: number): Vec3 => {
      const d = bud(t * reach + 0.045 * c, t * rise, 0.069 * s);
      return [start[0] + d[0], start[1] + d[1], start[2] + d[2]];
    };
    out.shell(
      key,
      [0.087, 0.193 + 0.047 * Math.sin(phase), 0.033],
      rays,
      start,
      leaf(1, 0, 0),
      [(c, s) => leaf(0.53, c, s)],
      true,
    );
    return;
  }
  const leaves = part.kind === "Sprig";
  const at = (t: number, c: number, s: number, j: number) => {
    if (!leaves) {
      const radius = (i ? 0.018 : 0.045) * (1 - 0.48 * t);
      return rotate(r * t + c * radius, -0.075 + (h + 0.075) * t, s * radius);
    }
    // Foliage packets overlap their cane axis; the dry twig below the
    // packet remains separately pickable. A low-frequency whorl lights
    // individual upper tips without a second, z-fighting leaf decal.
    const span = i ? 0.21 : ([0.241, 0.284, 0.445][level] ?? 0.445);
    const radius =
      span * (0.52 + 0.48 * Math.sin(Math.PI * t)) * (1 + 0.18 * Math.cos(2.7 * j + angle));
    const root = level === 2 ? 0.038 : h - 0.118;
    return rotate(r + radius * c, root + (h + 0.192 - root) * t + 0.065 * s, radius * 0.88 * s);
  };
  const color: Vec3 = leaves
    ? [0.047 + 0.017 * Math.sin(angle), 0.129 + 0.035 * Math.cos(angle), 0.036]
    : [0.145, 0.069, 0.026];
  out.shell(
    key,
    color,
    rays,
    at(0, 0, 0, 0),
    at(1, 0, 0, 0),
    Array.from(
      { length: rings },
      (_, k): CrossSection =>
        (c, s, j) =>
          at((k + 1) / (rings + 1), c, s, j),
    ),
    true,
  );
}

/** @param out - Shared stock. @param part - Weathered rock body or one
 * of its overlapping spalls. The planar bedding tilt and joint facets
 * are intentional: these small stones are not smooth spheres. */
function rock(out: CanopyMesh, part: CoverShell) {
  const { key, rays, rings, ordinal: i } = part;
  const flake = part.kind === "Flake",
    rotate = frame(flake ? i * spiral + 0.42 : 0);
  const at = (t: number, c: number, s: number, j: number) => {
    const r =
      (flake ? 0.183 : 0.423) *
      (1.04 - 0.245 * t + 0.07 * Math.sin(2 * t * Math.PI)) *
      (1 + 0.175 * Math.sin(j * 2.19 + i));
    // Canted bedding and a steeper down-cut on one side of the exposed
    // slab break the bilateral silhouette of a smoothly rounded pebble.
    const tilt = 0.12 * c + 0.047 * s;
    return rotate(
      (flake ? 0.31 : -0.067 * t) + r * c,
      -0.147 + (flake ? 0.322 + 0.063 * i : 0.544) * t + (flake ? 0.6 : 1) * tilt,
      0.79 * r * s,
    );
  };
  out.shell(
    key,
    flake ? [0.225, 0.203, 0.163] : [0.186, 0.174, 0.151],
    rays,
    at(0, 0, 0, 0),
    at(1, 0, 0, 0),
    Array.from(
      { length: rings },
      (_, k): CrossSection =>
        (c, s, j) =>
          at((k + 1) / (rings + 1), c, s, j),
    ),
    true,
  );
}

/** @param form - One stock class. @param level - Requested direct LOD.
 * @returns One opaque indexed batch with positive-volume part ranges.
 * The shared ring kernel only appends this stock's declared shells. */
export function coverGeometry(form: CoverForm, level: CoverLevel): GeometryBatch {
  const out = new CanopyMesh();
  for (const part of coverParts(form, level)) {
    switch (part.kind) {
      case "Crown":
        // An embedded 16 cm crown joins every emerging blade or stem
        // below grade. Merely coincident vertices would leave a singular
        // attachment that falls apart under an optical section.
        out.shell(
          part.key,
          [0.138, 0.082, 0.023],
          part.rays,
          [0, -0.125, 0],
          [0, 0.035, 0],
          Array.from(
            { length: part.rings },
            (_, k): CrossSection =>
              (c, s) => [0.071 * c, -0.125 + (0.16 * (k + 1)) / (part.rings + 1), 0.071 * s],
          ),
          true,
        );
        break;
      case "Blade":
        blade(out, part, form === "sedge", level);
        break;
      case "Culm":
      case "Spike":
        stalk(out, part);
        break;
      case "Stem":
      case "Sprig":
      case "Shoot":
        twig(out, part, level);
        break;
      case "Flake":
      case "Boulder":
        rock(out, part);
        break;
    }
  }
  return { ...out.finish(), id: parseLocalId("ground-cover", "/id") };
}
