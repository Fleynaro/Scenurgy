import { mix, scaffold } from "./arbor";
import { walkTree } from "./build";
import { growth, type Growth } from "./controls";
import { TreeMesh } from "./mesh";
import { pigment } from "./sprays";

/** Continuous selection axes, deliberately not a species or climate enum.
 * The originating survey owns physical scale and the bark and leaf palette. */
export type CrownTraits = Pick<
  Growth,
  | "seed"
  | "crownBase"
  | "peak"
  | "leader"
  | "upper"
  | "droop"
  | "lift"
  | "needle"
  | "bark"
  | "foliage"
  | "flush"
  | "irregularity"
  | "depth"
>;

/** @param traits - Validated in the ordinary growth vector domain.
 * @param tier - Inspection, resident, distant.
 * @param clustered - Resolve close shoots as solid lobes or perforated plumes. @returns One unscaled,
 * local Y-up shoot graph with the regular tree's original surface names.
 * Only write the requested representation. Five paired whorls give ten
 * boughs; the distant cadence keeps one per height (137° successive yaw)
 * instead of chopping off the leader. A close look restores forked wood.
 * A neutral aspect keeps radial and vertical fitting independent of pitch. */
export function residentTree(
  traits: CrownTraits,
  tier: 0 | 1 | 2,
  clustered: boolean | "plumes" = false,
) {
  const p = growth({
    ...traits,
    height: 5,
    radius: 1.6,
    trunkRadius: 0.15,
    tiers: 5,
    whorl: 2,
    forks: 1,
    branchDensity: 1,
    leafDensity: 1,
    lean: 0,
    bend: 0.11,
    arch: 0.12,
    crooked: 0.22,
  });
  const mesh = new TreeMesh(clustered === "plumes" && tier !== 2);
  // Return explicit media from the same walk, never derive physical contact
  // or opacity by splitting a surface ID in the survey adapter.
  const media = new Map<string, string>();
  const branches = scaffold(p).filter((b) => tier !== 2 || b.index % 2 === 0);
  walkTree(
    p,
    tier === 0 ? 2 : 4,
    branches,
    (key, _role, _parent, finish) => {
      media.set(key, finish === "bark" ? "wood" : "foliage");
    },
    mesh,
    (out, shape, b, bud, path) => {
      // Compose on the *emitted* parent axis, not the undivided analytic
      // curve. Branch tips live inside their cluster, side shoots carry
      // smaller clusters. Long lower skirts shade the exposed trunk.
      const side = bud ? 0.44 : 1;
      const width = (tier === 2 ? 0.94 : 0.79) * b.length * side;
      const rise = side * shape.height * (0.24 - 0.12 * b.tier) * (1 - 0.36 * shape.needle);
      const a = path(0),
        tip = path(1);
      const rgb = pigment(shape, b, bud);
      if (!clustered || tier === 2) {
        out.fold(a, mix(a, tip, 1.23), width, rise, rgb);
        return;
      }
      // Stem and tip are two measurements of the same branch envelope.
      // A short high shoot gets a minimum radial depth; a rising broadleaf
      // gets enough vertical cover to join the next tier. The scale still
      // comes from the field's measured footprint, not a species constant.
      const span = Math.max(width, 0.82 * rise);
      const height = Math.max(rise * (0.95 + 0.25 * shape.needle), 0.76 * Math.abs(tip[1] - a[1]));
      out.cluster(
        path(0.57),
        span * (1.2 + 0.08 * shape.needle),
        height,
        shape.needle,
        rgb,
        shape.seed,
        2 * b.index + bud,
      );
    },
  );
  return { batch: mesh.finish(), media };
}
