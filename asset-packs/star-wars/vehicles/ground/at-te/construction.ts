import type {
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  LocalPose,
  MotionVec as V,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { shell } from "./shell";
import { palette } from "./rig";
import type { Controls } from "./parameters";

const local = (id: string) => parseLocalId(id, "/at-te");
export const key = (id: string) => parseSymbol("star-wars:atte." + id, "/at-te");
const pose = (position: V): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
const zero: V = [0, 0, 0];
const minus = ([x, y, z]: V, [a, b, c]: V): V => [x - a, y - b, z - c];

/** Positions and normals (24 B), RGBA (16 B), UVs (8 B), skin (32 B),
 * conservative U32 indices and 2.2 MiB for time vectors and native keys.
 * More distant tiers still play the complete animation. */
export const limits = [0, 1, 2].map((level) => {
  const parts = shell.filter((r) => r[3] >= level);
  return {
    maxTriangles: parts.reduce((n, r) => n + r[5] / 3, 0),
    maxBytes: parts.reduce((n, r) => n + r[4] * 80 + r[5] * 4, 0) + 2306868,
  };
});

/** @param p - Physical uniform size and optical parameters.
 * @returns The stable survey tree. Every kinematic shape and port is
 * relative to its owning part, never an axis-aligned box across all feet. */
export function construction(p: Controls): AssetConstruction {
  const joints = palette(p.scale);
  const at = (id: string) => {
    const joint = joints.find((j) => j.id === id);
    if (!joint) throw Error("AT-TE reference joint missing: " + id);
    return joint.at;
  };
  const scale = ([x, y, z]: V): V => [x * p.scale, y * p.scale, z * p.scale];
  const parts: AssetPart[] = joints.map(({ id, parent, at: point }) => {
    const owner = joints[parent];
    return {
      id: local(id),
      type: key("joint"),
      ...(owner ? { parent: local(owner.id) } : {}),
      pose: pose(minus(point, owner?.at ?? zero)),
    };
  });
  for (const [id, bone, , , , , role] of shell) {
    const owner = joints[bone];
    if (!owner) throw Error("AT-TE island outside palette");
    parts.push({ id: local(id), type: key(role), parent: local(owner.id), pose: pose(zero) });
  }
  const colliders: ColliderRecipe[] = [];
  /** @param id - Semantic owner. @param center - Absolute bind-space metres.
   * @param size - Unscaled proxy extent. */
  function box(id: string, center: V, size: V) {
    colliders.push({
      id: local(id + ".proxy"),
      part: local(id),
      pose: pose(minus(center, at(id))),
      response: "solid",
      shape: { kind: "box", size: scale(size) },
    });
  }
  // Surveyed front/rear compartments have separate centres of rotation.
  box("Head", scale([0, 4.85, 4.34]), [6.44, 4.66, 7.8]);
  box("Rear", scale([0, 4.92, -3.75]), [6.2, 3.84, 7.2]);
  box("HipsOffset", scale([0, 4.6, 0]), [2.74, 4, 4.24]);
  // Front and rear pads share the measured 1.79 × 2.05 m footprint.
  // Their wider middle counterparts carry twice the nominal support.
  // Volume scales as s³; this is a budget, not a bridge-load estimate.
  const supports = ["Left", "Right"].flatMap((side) =>
    ["Front", "Middle", "Back"].map((station) => {
      const foot = side + station + "FootBottom",
        [x, , z] = at(foot);
      const big = station === "Middle";
      const sole: V = [x, 0, z];
      box(
        foot,
        [x, (big ? 0.62 : 0.51) * p.scale, z],
        big ? [2.18, 1.24, 2.51] : [1.79, 1.02, 2.05],
      );
      const leg = side + station + "LowLeg",
        upper = at(leg),
        ankle = at(side + station + "Ankle");
      // Approximate the leg as the bind-space interval from knee to ankle
      // padded by half a metre per side on the middle pair, 30 cm outside.
      const margin = big ? 1 : 0.6;
      box(
        leg,
        [(upper[0] + ankle[0]) / 2, (upper[1] + ankle[1]) / 2, (upper[2] + ankle[2]) / 2],
        [
          Math.abs(upper[0] - ankle[0]) / p.scale + margin,
          Math.abs(upper[1] - ankle[1]) / p.scale + margin,
          Math.abs(upper[2] - ankle[2]) / p.scale + margin,
        ],
      );
      // Nominal kinematic support allocation, not a measurement of mass.
      return {
        id: local(foot + ".ground"),
        part: local(foot),
        contract: key("ground"),
        mode: "requiresSupport" as const,
        version: 1,
        required: true,
        tolerance: 0.002,
        loadNewtons: 9.81 * (big ? 9000 : 4500) * p.scale ** 3,
        pose: pose(minus(sole, at(foot))),
      };
    }),
  );
  // The +Z nose sets the 11.15 m longitudinal limit. The -1 mm floor
  // tolerance contains the tiny negative sole values in the authored mesh.
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    body: { kind: "kinematic" },
    bounds: { min: scale([-6.09, -0.001, -8.04]), max: scale([6.09, 8.68, 11.15]) },
    parts,
    colliders,
    supports,
    attachments: [],
    fracture: { kind: "none", reason: key("skinned") },
    slots: shell.map(([id, , paint]) => ({
      id: local(id),
      part: local(id),
      appearance: key(paint),
      substance: key(paint === "glass" || paint === "marker" ? "glass" : "alloy"),
      optical: { kind: "opaque" },
    })),
    lods: limits.map((cap, level) => ({
      ...cap,
      level,
      ports: supports.map((s) => s.id),
      deviation: level === 0 ? 0 : (level === 1 ? 0.68 : 1.3) * p.scale,
      exactParts: shell.filter((row) => row[3] >= level).map((row) => local(row[0])),
    })),
  };
}
