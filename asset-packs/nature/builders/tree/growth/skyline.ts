import type { Vec3 } from "@scenurgy/contracts";
import { add, mix, noise, radial, scaffold, stemAxis, tau, unit } from "./arbor";
import { walkTree } from "./build";
import type { Growth } from "./controls";
import { linear, TreeMesh } from "./mesh";
import { needleSnow, snowNeedles, treeSeason, winterBroadleaf, type TreeSeason } from "./season";
import { WinterOutline } from "./winter-outline";

// Share the native positional walk, but do not allocate UVs, normals,
// indices, surface IDs or transferable vertex buffers just to find a fit.
// Tier 2–4 stems have no cavities and never require an index read-back.
class Reach extends TreeMesh {
  width = 0;
  depth = 0;
  top = 0;
  override part(_key: string, emit: () => void) {
    emit();
  }
  protected override vertex(p: Vec3) {
    this.width = Math.max(this.width, Math.abs(Math.fround(p[0])));
    this.depth = Math.max(this.depth, Math.abs(Math.fround(p[2])));
    this.top = Math.max(this.top, Math.fround(p[1]));
    return 0;
  }
  protected override face() {
    /* Positions alone define the clearance. */
  }
  override card(a: Vec3, b: Vec3, side: Vec3) {
    // Four tips, no UV chart or normal needed for an extrema query.
    this.width = Math.max(
      this.width,
      Math.fround(Math.max(Math.abs(a[0]), Math.abs(b[0])) + Math.abs(side[0])),
    );
    this.depth = Math.max(
      this.depth,
      Math.fround(Math.max(Math.abs(a[2]), Math.abs(b[2])) + Math.abs(side[2])),
    );
    this.top = Math.max(this.top, Math.fround(Math.max(a[1], b[1]) + Math.abs(side[1])));
  }
}

/** @param p - The same cohort as the resident. @param reserved - Street
 * slots are admitted against the union of all three native tiers. A wide
 * middle spray can exclude a tree even when the far tips would fit.
 * @returns Half-width and half-depth about the *soil socket*, not halfway
 * between two asymmetric tips. Never build an alpha atlas for the survey.
 * Measured once per distinct nursery recipe, not per occurrence. */
function envelope(p: Growth, reserved: boolean) {
  const branches = scaffold(p);
  const sample = new Reach();
  walkTree(p, 4, branches, undefined, sample);
  const target = { x: sample.width, y: sample.top, z: sample.depth };
  if (reserved) {
    walkTree(p, 3, branches, undefined, sample);
    walkTree(p, 2, branches, undefined, sample);
  }
  return { width: sample.width, depth: sample.depth, target, branches };
}

/**
 * One opaque survey canopy. Five lower, four middle and four upper
 * branch tips share a continuous envelope. The changing azimuths and
 * notched rims break the silhouette without holes between separate sprays.
 */
class Whorls extends TreeMesh {
  /**
   * @param p - Native crown and wind controls, dimensions in metres.
   * @param tip - Highest native spray above the soil, in metres.
   * @param phase - Seeded initial rotation about vertical, radians.
   * @param tint - Seasonal mixture of intrinsic pigments, not lighting.
   * @returns Outward, consistently wound hull indices. Unlike the open
   * billows in the resident mesh, an inward crease must not be flipped
   * against its smooth foliage normal: that can expose a see-through seam.
   */
  crown(p: Growth, tip: number, phase: number, tint: (t: number) => Vec3) {
    const trunk = stemAxis(p);
    const base = p.crownBase * p.height;
    const height = tip - base;
    // A low widest tier is a second signal for a pointed profile. Use
    // the square root to retain that gesture in mixed nursery stock.
    const spire = Math.sqrt(p.needle * (1 - p.peak));
    const up: Vec3 = [0, 1, 0];
    const stem = trunk(p.crownBase);
    const root = this.vertex([stem[0], base, stem[2]], [0, -1, 0], tint(0.15), 1, 1, 0.5, 0);
    const leader = trunk(1);
    // Forking broadleaf shoots drift off the leader. Pointed conifers
    // keep their tips almost on the central axis, even in a side wind.
    const shift = p.radius * (0.25 - 0.21 * spire);
    // Preserve the existing ±21% leeward allowance along local +X.
    const swept = p.radius * p.windsweep * 0.21;
    const peak = add([leader[0] + swept, tip, leader[2]], radial(phase), shift);
    const head = this.vertex(peak, up, tint(0.31), 1, 1, 0.5, 1);
    // Art envelope, not botanical units: retain 48–61% radius at the
    // strongest notch. A thinner core looks like disjoint decorations.
    const waist = 0.75 + 0.25 * noise(p.seed, 0, 1451);
    for (let i = 0; i < 3; i++) {
      // Narrow leaders allocate more of their radius to a low skirt.
      // A spreading fork has a higher maximum and a broader shoulder.
      const count = i === 0 ? 5 : 4;
      // The belts sit at 24/52.5/81% of a dome, or 19.4/45.1/58%
      // of a spire. The latter has a close notch beneath a longer tip.
      const depth = 0.24 + 0.285 * i - spire * (i === 0 ? 0.046 : i === 1 ? 0.074 : 0.23);
      // Give the needles a second, modest skirt over an indented belt.
      // Keep a spread crown almost as wide at the shoulder as at its base.
      const radius =
        p.radius *
        (i === 0 ? 0.84 + 0.31 * spire : i === 1 ? 1 - 0.52 * spire * waist : 1.06 - 0.32 * spire);
      const y = base + height * depth;
      const v = trunk(Math.min(1, y / p.height));
      // Golden-angle offsets keep successive lobes from sharing a plane.
      const centre = add(
        [v[0] + swept * depth, y, v[2]],
        radial(phase + i * tau * 0.382),
        shift * 0.84,
      );
      for (let j = 0; j < count; j++) {
        // The middle ring is turned by about a third of a branch interval;
        // keep the jitter below one sixth so angular order is unchanged.
        const a =
          phase +
          tau * ((j + 0.16 * (noise(p.seed, i, 1471 + j) - 0.5)) / count + (i === 1 ? 0.084 : 0));
        const ray = radial(a);
        // Alternate deep and short shoots and let their tips hang. Their
        // ±11.4% dome and ±5.6% spire excursions each fit inside half the
        // tightest belt interval (28.5% and 12.9%); affine interpolation
        // then preserves cap and ring order for every crossbreed.
        const long = (i + j) % 2;
        const reach = radius * (0.7 + 0.32 * long + 0.3 * noise(p.seed, i, 1481 + j));
        const sag =
          (1 - 0.51 * spire) * (0.081 * (0.5 - long) + 0.147 * (noise(p.seed, i, 1491 + j) - 0.5));
        const point = add(add(centre, ray, reach), up, sag * height);
        // Gradually blend radial normals toward the top of each spray.
        // Pigment varies independently from height and light direction.
        const normal = unit(add(ray, up, 0.62 * (i - 0.8) + sag));
        const color = tint(0.07 + 0.4 * noise(p.seed, i, 1501 + j));
        this.vertex(
          point,
          normal,
          color,
          0.62 + 0.85 * noise(p.seed, i, 1511 + j),
          1,
          j / count,
          depth + sag,
        );
      }
    }
    const bottom = head + 1,
      middle = bottom + 5,
      top = middle + 4;
    const hull: number[] = [];
    // Zip the staggered rings in order of their next unwrapped azimuth.
    // Each step consumes one edge and contributes one triangle. Closing
    // both pole fans costs 5+9+8+4=26 faces, exactly the old head budget.
    for (let i = 0; i < 5; i++) hull.push(root, bottom + i, bottom + ((i + 1) % 5));
    for (let i = 0, j = 0; i < 5 || j < 4; ) {
      const a = bottom + (i % 5),
        b = middle + (j % 4);
      if (i < 5 && (j >= 4 || (i + 1) / 5 < (j + 1) / 4 + 0.084)) {
        i++;
        hull.push(a, b, bottom + (i % 5));
      } else {
        j++;
        hull.push(a, b, middle + (j % 4));
      }
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      hull.push(middle + i, top + i, top + j);
      hull.push(middle + i, top + j, middle + j);
      hull.push(head, top + j, top + i);
    }
    return hull;
  }
}

/** @param p - Resolved growth controls, independent of distance and view.
 * @param reserved - Also measure the urban planting pocket for native fit.
 * @param season - Optional seasonal silhouette; admission always uses ordinary stock.
 * @returns Worker-local atlas-free portrait. Reuse the ordinary trunk and
 * folded/clustered wood graph primitives, not a vertical billboard. This
 * lives one ring beyond the coarsest native tree; no semantic parts are
 * implied. Keep the silhouette within 33 shared vertices per planting. */
export function treePortrait(p: Growth, reserved: boolean, season?: TreeSeason) {
  const bounds = envelope(p, reserved);
  const state = treeSeason(season);
  const phase = tau * noise(p.seed, 0, 83);
  if (state && winterBroadleaf(p, state)) {
    const outline = new WinterOutline();
    outline.build(p, bounds.branches, state, phase);
    const { positions, normals, colors, indices } = outline.finish();
    if (!colors) throw Error("Missing seasonal tree pigment");
    // Preserve summer clearance and the actual woody height; do not
    // stretch a bare tip to where an old detached spray used to reach.
    let maxX = 0,
      maxY = 0,
      maxZ = 0;
    for (let i = 0; i < positions.length; i += 3) {
      maxX = Math.max(maxX, Math.abs(Number(positions[i])));
      maxY = Math.max(maxY, Number(positions[i + 1]));
      maxZ = Math.max(maxZ, Math.abs(Number(positions[i + 2])));
    }
    const sx = Math.min(1, bounds.target.x / maxX);
    const sy = Math.min(1, bounds.target.y / maxY);
    const sz = Math.min(1, bounds.target.z / maxZ);
    if (sx !== 1 || sy !== 1 || sz !== 1)
      for (let i = 0; i < positions.length; i += 3) {
        positions[i] = Number(positions[i]) * sx;
        positions[i + 1] = Number(positions[i + 1]) * sy;
        positions[i + 2] = Number(positions[i + 2]) * sz;
        normals.set(
          unit([
            Number(normals[i]) / sx,
            Number(normals[i + 1]) / sy,
            Number(normals[i + 2]) / sz,
          ]),
          i,
        );
      }
    return { positions, normals, colors, indices, width: bounds.width, depth: bounds.depth };
  }
  const trunk = stemAxis(p),
    mesh = new Whorls();
  const base = p.crownBase * p.height;
  const tip = bounds.target.y;
  const height = tip - base;
  const stemTop = Math.min(1, p.crownBase + (1 - p.crownBase) * 0.55);
  mesh.tube(trunk, [0, stemTop], (t) => p.trunkRadius * (t === 0 ? 1.25 : 0.63), 3, linear(p.bark));
  // Match the sRGB-attenuating stock atlas with intrinsic pigment, never
  // baked light. Each flush uses the same growth palette as native sprays.
  const mature = linear(p.foliage),
    young = linear(p.flush);
  const tint = (t: number) => mix([0, 0, 0], mix(mature, young, t), 0.62);
  let hull: number[] | undefined;
  if (p.pinnate > 0.5) {
    const hub = trunk(p.crownBase);
    for (let i = 0; i < 5; i++) {
      const reach = p.radius * (0.79 + 0.27 * noise(p.seed, i, 1));
      const end = add(hub, radial(phase + (i * tau) / 5), reach);
      const drop = reach * p.droop * (0.16 + 0.49 * noise(p.seed, i, 3));
      mesh.fold(
        hub,
        [end[0], Math.max(0.02, base - drop), end[2]],
        reach * 0.44,
        (height + drop * 0.5) * 0.84,
        tint(0.11 + 0.26 * noise(p.seed, i, 4)),
      );
    }
  } else {
    hull = mesh.crown(p, tip, phase, tint);
  }
  const { positions, normals, colors, indices: wood } = mesh.finish();
  // At most 33 vertices. Append already oriented crown indices only
  // for the survey mesh; native branching and frond winding stay intact.
  const indices = hull ? Uint16Array.from([...wood, ...hull]) : wood;
  if (!colors) throw Error("Missing skyline tree pigment");
  // Match the far cohort, not the possibly wider admission envelope.
  // One transform about the soil socket keeps the stem joined and clamps
  // any overhanging folds. A leaning palm can otherwise lose its apex.
  let width = 0,
    depth = 0,
    top = 0;
  for (let i = 0; i < positions.length; i += 3) {
    width = Math.max(width, Math.abs(Number(positions[i])));
    top = Math.max(top, Number(positions[i + 1]));
    depth = Math.max(depth, Math.abs(Number(positions[i + 2])));
  }
  const sx = Math.min(1, bounds.target.x / width);
  const sy = tip / top;
  const sz = Math.min(1, bounds.target.z / depth);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = Number(positions[i]) * sx;
    positions[i + 1] = Number(positions[i + 1]) * sy;
    positions[i + 2] = Number(positions[i + 2]) * sz;
    // Inverse transpose for the nonuniform envelope fit.
    const n = unit([
      Number(normals[i]) / sx,
      Number(normals[i + 1]) / sy,
      Number(normals[i + 2]) / sz,
    ]);
    normals.set(n, i);
  }
  if (state && needleSnow(p, state)) {
    // Two triangular trunk rings, including their repeated chart ends.
    // Outward and upper crown faces use the same diffuse dust as native.
    for (let v = 8; v < positions.length / 3; v++)
      snowNeedles(p, state.snow, positions, normals, colors, v);
  }
  return { positions, normals, colors, indices, width: bounds.width, depth: bounds.depth };
}
