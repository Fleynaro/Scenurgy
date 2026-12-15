import type {
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  LocalPose,
  MotionVec as V,
  RigJoint,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { walkerLegs } from "@scenurgy/animations-pack/animals";
import { directory } from "./stock";
import { furniture } from "./interior";
import { retained } from "./geometry";
import { jointAt, dimensions } from "./rig";
import type { Controls } from "./parameters";

const local = (name: string) => parseLocalId(name, "/at-at");
export const key = (name: string) => parseSymbol("star-wars:atat." + name, "/at-at");
const frame = (position: V): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
const zero: V = [0, 0, 0];

/** SDK leases include four-lane skin indices and weights, vertex pigment
 * and seekable clips, not just positions. Shared preview colour maps are
 * charged separately by the Gallery's unique backing-store budget. */
export const limits = ([0, 1, 2] as const).map((level) => {
  const active = directory.filter((row) => row[3] >= level);
  return {
    maxTriangles:
      active.reduce((n, row) => n + row[5] / 3, 0) +
      (level === 2 ? 960 : level === 1 ? 11700 : 19400),
    maxBytes:
      active.reduce((n, row) => n + row[4] * 72 + row[5] * 4, 0) +
      (level === 2 ? 2 : 4) * 1024 * 1024,
  };
});

/** @param p - Admitted shape. @param joints - Bind skeleton.
 * @returns Local, conservative proxies, not an animated collision engine.
 * Support ports locate individual pad centres; they are not a single
 * box spanning the empty space between four articulated legs. */
export function construction(p: Controls, joints: readonly RigJoint[]): AssetConstruction {
  const d = dimensions(p);
  const fittings = furniture(p).map((f) => f.entry);
  const entries = [...directory, ...fittings];
  const parts: AssetPart[] = joints.map(({ id, parent, at }) => {
    const previous = joints[parent],
      base = previous?.at ?? zero;
    return {
      id: local(id),
      type: key("joint"),
      ...(previous ? { parent: local(previous.id) } : {}),
      pose: frame([at[0] - base[0], at[1] - base[1], at[2] - base[2]]),
    };
  });
  for (const [id, bone] of entries)
    parts.push({ id: local(id), type: key("panel"), parent: local(bone), pose: frame(zero) });
  const colliders: ColliderRecipe[] = [];
  function box(id: string, position: V, size: V) {
    colliders.push({
      id: local(id + ".proxy"),
      part: local(id),
      response: "solid",
      pose: frame(position),
      shape: { kind: "box", size },
    });
  }
  box("torso", [0, 0.16 * p.height, 0], [50 * d.x, 48 * d.upper, 110 * d.z]);
  box("head", [0, 0, 19 * d.z], [36 * d.x, 27 * d.upper, 45 * d.z]);
  const supports = walkerLegs.map((id) => {
    const foot = id + "Foot",
      at = jointAt(joints, foot);
    for (const [joint, end, width] of [
      ["Hip", "Knee", 11],
      ["Knee", "Ankle", 8],
    ] as const) {
      const a = jointAt(joints, id + joint),
        b = jointAt(joints, id + end);
      box(
        id + joint,
        [0, (b[1] - a[1]) / 2, (b[2] - a[2]) / 2],
        [6 * d.x, a[1] - b[1], width * d.z + Math.abs(a[2] - b[2])],
      );
    }
    box(foot, [0, 10 * d.lower - at[1], 0], [25 * d.x, 20 * d.lower, 25 * d.z]);
    return {
      id: local(foot + ".sole"),
      part: local(foot),
      contract: key("ground"),
      version: 1,
      required: true,
      mode: "requiresSupport" as const,
      pose: frame([0, -at[1], 0]),
      tolerance: 0.002,
      loadNewtons: 9.81 * 25000 * (p.height / 22.5) ** 3,
    };
  });
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    body: { kind: "kinematic" },
    bounds: { min: [-50 * d.x, -0.01, -90 * d.z], max: [50 * d.x, p.height + 0.01, 130 * d.z] },
    parts,
    colliders,
    attachments: [],
    supports,
    fracture: { kind: "none", reason: key("articulated") },
    slots: entries.map(([id, , paint]) => ({
      id: local(id),
      part: local(id),
      appearance: key(paint),
      substance: key(paint === "lens" ? "glass" : "alloy"),
      optical: { kind: "opaque" },
    })),
    lods: limits.map((limit, level) => ({
      ...limit,
      level,
      ports: supports.map((port) => port.id),
      deviation: level === 0 ? 0 : (level === 1 ? 0.06 : 0.17) * p.height,
      exactParts: [
        ...directory.filter((row) => retained(p, row, level)),
        ...fittings.filter((row) => row[3] >= level),
      ].map((row) => local(row[0])),
    })),
  };
}
