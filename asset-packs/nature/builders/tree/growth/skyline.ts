import type { Vec3 } from "@scenurgy/contracts";
import { add, mix, noise, radial, scaffold, stemAxis, tau, unit } from "./arbor";
import { walkTree } from "./build";
import type { Growth } from "./controls";
import { linear, TreeMesh } from "./mesh";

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
  return { width: sample.width, depth: sample.depth, target };
}

/** @param p - Resolved growth controls, independent of distance and view.
 * @param reserved - Also measure the urban planting pocket for native fit.
 * @returns Worker-local atlas-free portrait. Reuse the ordinary trunk and
 * folded/clustered wood graph primitives, not a vertical billboard. This
 * lives one ring beyond the coarsest native tree; no semantic parts are
 * implied. Keep the silhouette within 33 shared vertices per planting. */
export function treePortrait(p: Growth, reserved: boolean) {
  const bounds = envelope(p, reserved);
  const trunk = stemAxis(p),
    mesh = new TreeMesh();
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
  const phase = tau * noise(p.seed, 0, 83);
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
    // A closed head preserves coverage at street scale. One lower, offset
    // fold breaks the outline on a seeded side without repeating a second
    // closed shell. A wide crown and a pointed leader share the same graph.
    const spire = p.needle * (1 - p.peak);
    const rise = 0.53 - 0.1 * spire;
    const y = base + height * rise;
    const centre = trunk(y / p.height);
    const point: Vec3 = [centre[0] + p.radius * p.windsweep * 0.21, y, centre[2]];
    mesh.cluster(point, p.radius * (0.98 - 0.11 * spire), tip - y, spire, tint(0.254), p.seed, 1);
    const arm = add(
      trunk(p.crownBase + (0.21 + 0.07 * p.peak) * (1 - p.crownBase)),
      radial(phase),
      p.radius * 0.49,
    );
    mesh.fold(
      add(arm, radial(phase + 1.69), p.radius * 0.82),
      add(arm, radial(phase - 1.69), p.radius * 0.87),
      p.radius * 0.7,
      Math.min(height * 0.32, arm[1]),
      tint(0.165),
    );
  }
  const { positions, normals, colors, indices } = mesh.finish();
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
  return { positions, normals, colors, indices, width: bounds.width, depth: bounds.depth };
}
