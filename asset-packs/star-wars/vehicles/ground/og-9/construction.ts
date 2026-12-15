import type {
  AssetConstruction,
  AssetPart,
  ColliderRecipe,
  LocalPose,
  MotionVec as V,
} from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { legs, layout } from "./layout";
import { pieces, extents } from "./stock";
import type { Controls } from "./parameters";

const local = (id: string) => parseLocalId(id, "/og-9");
export const key = (id: string) => parseSymbol("star-wars:og9." + id, "/og-9");
const pose = (position: V): LocalPose => ({ position, rotation: [0, 0, 0, 1] });
const zero: V = [0, 0, 0];
const minus = ([a, b, c]: V, [x, y, z]: V): V => [a - x, b - y, c - z];

/** XYZ, normal, RGBA, UV0 and skin total 80 bytes/vertex. Reserve four
 * bytes per index and 256 KiB for the two phase clocks and 33 moving
 * tracks in each clip (384 intervals in Walk and 48 in Park). */
export const limits = [0, 1, 2].map((level) => {
  const rows = pieces.filter((r) => r[3] >= level);
  return {
    maxTriangles: rows.reduce((n, r) => n + r[5] / 3, 0),
    maxBytes: rows.reduce((n, r) => n + r[4] * 80 + r[5] * 4, 256 * 1024),
  };
});
/** @param p - Same admitted controls as the build.
 * @returns Per-joint parents, geometry-owned slots and neutral collision
 * proxies. No invisible platform is placed across the open foot span. */
export function construction(p: Controls): AssetConstruction {
  const { joints, at, x, y, z } = layout(p);
  function joint(i: number) {
    const j = joints[i];
    if (!j) throw Error("Invalid OG-9 bone");
    return j;
  }
  const parts: AssetPart[] = joints.map(({ id, parent, at: point }) => {
    const above = joints[parent];
    return {
      id: local(id),
      type: key("joint"),
      ...(above ? { parent: local(above.id) } : {}),
      pose: pose(minus(point, above?.at ?? zero)),
    };
  });
  for (const [id, bone, paint] of pieces)
    parts.push({
      id: local(id),
      parent: local(joint(bone).id),
      type: key(
        paint === "lens"
          ? "indicator"
          : paint === "tube"
            ? "strut"
            : id.endsWith(".sole")
              ? "pad"
              : "panel",
      ),
      pose: pose(zero),
    });
  const colliders: ColliderRecipe[] = [];
  /** @param k - Neutral owner. @param a - Start pivot. @param b - End pivot.
   * @param margin - Padding per side in metres. */
  function box(k: number, a: V, b: V, margin: V) {
    const { id, at: anchor } = joint(k);
    const center: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const size: V = [
      Math.abs(a[0] - b[0]) + margin[0] * 2,
      Math.abs(a[1] - b[1]) + margin[1] * 2,
      Math.abs(a[2] - b[2]) + margin[2] * 2,
    ];
    colliders.push({
      id: local(id + ".proxy"),
      part: local(id),
      pose: pose(minus(center, anchor)),
      response: "solid",
      shape: { kind: "box", size },
    });
  }
  const center = joint(50).at;
  box(50, center, center, [0.057 * x, 0.057 * y, 0.057 * z]);
  box(51, at([0, 0.041, -0.098]), at([0, 0.085, 0.014]), [0.025 * x, 0.002 * y, 0.002 * z]);
  box(53, at([0, 0.196, -0.071]), at([0, 0.238, 0.036]), [0.016 * x, 0.002 * y, 0.002 * z]);
  const supports = legs.map(({ root }) => {
    const hip = joint(root + 6).at,
      knee = joint(root + 7).at;
    const { id, at: ankle } = joint(root + 9);
    const sole: V = [ankle[0], 0, ankle[2]];
    box(root, joint(root).at, hip, [0.014 * x, 0.02 * y, 0.014 * z]);
    box(root + 6, hip, knee, [0.014 * x, 0.018 * y, 0.014 * z]);
    box(root + 8, knee, ankle, [0.009 * x, 0.009 * y, 0.009 * z]);
    box(
      root + 11,
      knee,
      [knee[0] * 0.88, p.height, knee[2] * 0.8],
      [0.015 * x, 0.008 * y, 0.015 * z],
    );
    box(
      root + 9,
      [ankle[0], 0.008 * y, ankle[2]],
      [ankle[0], 0.008 * y, ankle[2]],
      [0.025 * x, 0.008 * y, 0.025 * z],
    );
    // Nominal support budget, not a measured vehicle mass. Scale volume,
    // not only height, when allocating one quarter to each pad.
    return {
      id: local(id + ".ground"),
      part: local(id),
      contract: key("support"),
      version: 1,
      required: true,
      mode: "requiresSupport" as const,
      tolerance: 0.002,
      pose: pose(minus(sole, ankle)),
      loadNewtons: 9.81 * 1100 * (p.height / 7.32) ** 3 * p.width * p.length,
    };
  });
  const a = at(extents[0]),
    b = at(extents[1]);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    body: { kind: "kinematic" },
    bounds: { min: [b[0], a[1], b[2]], max: [a[0], b[1], a[2]] },
    parts,
    attachments: [],
    colliders,
    supports,
    fracture: { kind: "none", reason: key("skinned") },
    slots: pieces.map(([id, , paint]) => ({
      id: local(id),
      part: local(id),
      appearance: key(paint),
      substance: key(paint === "lens" ? "glass" : paint === "recess" ? "rubber" : "alloy"),
      optical: { kind: "opaque" },
    })),
    lods: limits.map((cap, level) => ({
      ...cap,
      level,
      ports: supports.map((s) => s.id),
      deviation: level === 0 ? 0 : p.height * (level === 1 ? 0.042 : 0.14),
      exactParts: pieces.filter((r) => r[3] >= level).map((r) => local(r[0])),
    })),
  };
}
