import { applyPose, composePoses, type LocalPose } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import {
  siteAssetPack,
  siteNativeGround,
  sitePalette,
  type NativeGroundBuild,
} from "@scenurgy/settlement-pack";
import fence from "./index";

const namespace = "fence-access";
export const fencePassage = "fence-access:PedestrianOpening";
const axes = [0, 1, 2] as const;
const clearance = { widthM: 0.84, headroomM: 2.1, endMarginM: 0.01 } as const;
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const hundredth = (n: number) => Math.round(n * 100) / 100;

/**
 * @param native - A single authored fence with three ground-level bays.
 * @returns A conservative full-clear aperture for that SDK tier. This proves
 * a local opening, not ownership, free space outside its band or gate motion.
 * The Site receiver must still independently prove the whole dry verge.
 */
export function inspectFenceOpening(native: NativeGroundBuild) {
  const { construction, geometry } = native,
    { parts, supports, bounds, colliders } = construction;
  const ground = supports.filter(({ required }) => required);
  if (
    construction.body.kind !== "static" ||
    parts.length > 512 ||
    colliders.length > 512 ||
    ground.length !== 4
  )
    return;
  const rows = new Map(parts.map((p) => [p.id, p]));
  const cache = new Map<string, LocalPose>();
  const pose = (id: (typeof parts)[number]["id"], remaining = 8): LocalPose | undefined => {
    const prior = cache.get(id);
    if (prior) return prior;
    const part = rows.get(id);
    if (!part || remaining <= 0) return;
    const parent = part.parent ? pose(part.parent, remaining - 1) : origin;
    if (!parent) return;
    const p = composePoses(parent, part.pose);
    cache.set(id, p);
    return p;
  };
  const feet = [0, 1, 2, 3].map((i) => {
    const port = ground.find((r) => r.id === "contact.pier." + String(i));
    if (port?.contract !== "streetscape:ground" || port.mode !== "requiresSupport") return;
    const p = pose(port.part);
    return p && applyPose(port.pose.position, p);
  });
  const [start, left, right, end] = feet;
  if (
    !start ||
    !left ||
    !right ||
    !end ||
    feet.some((p) => !p || !p.every(Number.isFinite) || p[1] !== 0 || p[2] !== 0) ||
    !(start[0] < left[0] && left[0] < right[0] && right[0] < end[0])
  )
    return;
  const x = (left[0] + right[0]) / 2,
    min: Vec3 = [x - clearance.widthM / 2, 0, bounds.min[2] - clearance.endMarginM],
    max: Vec3 = [
      x + clearance.widthM / 2,
      clearance.headroomM,
      bounds.max[2] + clearance.endMarginM,
    ];
  if (![...min, ...max].every(Number.isFinite) || max[2] <= min[2]) return;
  // A triangle's or turned box's complete AABB must be separated from the
  // protected prism on at least one axis. This intentionally refuses an
  // ambiguous near miss: no probe grid or reported opening width stands in.
  const blocks = (corners: readonly Vec3[]) =>
    corners.some((p) => !p.every(Number.isFinite)) ||
    axes.every(
      (axis) =>
        corners.some((p) => p[axis] > min[axis]) && corners.some((p) => p[axis] < max[axis]),
    );
  for (const collider of colliders) {
    if (collider.response !== "solid" || collider.shape.kind !== "box") return;
    const parent = pose(collider.part);
    if (!parent) return;
    const body = composePoses(parent, collider.pose),
      [w, h, d] = collider.shape.size;
    if (!(w > 0 && h > 0 && d > 0)) return;
    const corners = [-0.5, 0.5].flatMap((a) =>
      [-0.5, 0.5].flatMap((b) => [-0.5, 0.5].map((c) => applyPose([a * w, b * h, c * d], body))),
    );
    if (blocks(corners)) return;
  }

  let faces = 0;
  const members = new Set<string>();
  for (const { indices, positions, surfaces } of geometry) {
    faces += indices.length / 3;
    if (!Number.isInteger(faces) || faces > 16_384) return;
    const vertex = (i: number): Vec3 => {
      const k = 3 * Number(indices[i]);
      return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])];
    };
    let next = 0;
    for (const { firstIndex, indexCount, slot } of surfaces) {
      if (
        firstIndex !== next ||
        indexCount <= 0 ||
        indexCount % 3 ||
        firstIndex + indexCount > indices.length
      )
        return;
      next += indexCount;
      members.add(slot);
      for (let i = firstIndex; i < next; i += 3)
        if (blocks([vertex(i), vertex(i + 1), vertex(i + 2)])) return;
    }
    if (next !== indices.length) return;
  }
  if (
    !["panel.0.rail.0", "gate.1.rail.0", "panel.2.rail.0"].every((id) => members.has(id)) ||
    !feet.every((_, i) => members.has("pier." + String(i) + ".post.shaft"))
  )
    return;
  return { min, max, widthM: clearance.widthM, headroomM: clearance.headroomM };
}

const source = {
  namespace: fence.native.namespace,
  /** The same surveyed native assembly handles both levels. Neither the
   * optional Site recipe nor the passage check rewrites its source buffers. */
  buildNative: (edits: Parameters<typeof fence.native.buildNative>[0], level: 1 | 2) => {
    const built = fence.native.buildNative(edits, level);
    if (!inspectFenceOpening(built)) throw RangeError("Obstructed native fence opening");
    return built;
  },
};

/** One owner with shared posts, never permission to attach two otherwise
 * disjoint verge owners. Era labels are absent: style controls vary native
 * dimensions, materials, rail profile, opacity and weathering independently. */
export const gatedFenceSiteStock = siteAssetPack(
  namespace,
  "1.0.0",
  { PedestrianOpening: "Ground fence with a measured, already open pedestrian gap" },
  [
    siteNativeGround(source, {
      name: "GatedFence",
      label: "Open three-bay fence",
      services: [fencePassage],
      parcel: { widthM: 4.35, depthM: 1.55 },
      settings(style, seed) {
        const p = sitePalette(style, seed),
          timber = style.period < 0.38;
        return {
          // Two independently detailed end panels and a still-visible open
          // leaf. A shared native post owns each interface, not two colliders.
          bays: 3,
          pitch: hundredth(1.23 + 0.09 * style.richness),
          height: hundredth(1.14 + 0.41 * style.richness),
          post: hundredth(0.12 + 0.04 * style.richness),
          postStock: timber ? "wood" : style.richness > 0.66 ? "stone" : "metal",
          railStock: timber ? "wood" : "metal",
          picketStock: timber ? "wood" : "metal",
          rails: 2 + Math.round(style.richness * 2),
          fill: hundredth(0.21 + 0.15 * (1 - style.period)),
          plinth: timber ? 0 : hundredth(0.2 * style.richness),
          pickets: 7 + Math.round(7 * style.richness),
          trimRings: style.richness > 0.46,
          capRise: hundredth(0.08 + 0.15 * style.richness),
          wood: p.wood,
          stone: p.stone,
          metal: p.metal,
          trim: p.accent,
          wear: hundredth(0.52 - 0.44 * style.richness),
          polish: hundredth(0.36 + 0.43 * style.richness),
          gate: true,
          gateAt: 0.5,
          opening: 90,
          seed: seed & 65535,
        };
      },
    }),
  ],
);
