import { applyPose, composePoses, type LocalPose } from "@scenurgy/asset-sdk";
import { canonicalJson, type Vec3 } from "@scenurgy/contracts";
import type { NativeGroundBuild } from "@scenurgy/settlement-pack";

/** A conservative restriction on stock below headroom, plus the enclosure of
 * all visibly occupied and solid members (including overhead parts). */
interface Envelope {
  readonly min: Vec3;
  readonly max: Vec3;
}
const identity: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** @param tier - The installed supplier's checked SDK build.
 * @param headroom - Must remain clear along the public passage (m).
 * @returns Envelope and independent support identities, or a refusal for an
 * unsupported collider. No scale, grounding, or nominal parcel proxy is used. */
export function fixtureEnvelope(tier: NativeGroundBuild, headroom: number) {
  const { construction, geometry } = tier;
  const { supports, parts, colliders } = construction;
  if (construction.body.kind !== "static" || parts.length > 1024 || colliders.length > 1024) return;
  const [lower, whole] = [range(), range()] as const;
  const required = supports.filter(({ required }) => required);
  if (!required.length || required.length > 64) return;
  const component = new Map(parts.map((p) => [p.id, p]));
  const origin = new Map<string, LocalPose>();
  const resolve = (key: (typeof parts)[number]["id"], budget = 16): LocalPose | undefined => {
    const existing = origin.get(key),
      item = component.get(key);
    if (existing || !item || !budget) return existing;
    const parent = item.parent ? resolve(item.parent, budget - 1) : identity;
    if (!parent) return;
    const pose = composePoses(parent, item.pose);
    origin.set(key, pose);
    return pose;
  };
  for (const collider of colliders) {
    if (collider.response === "none") continue;
    if (collider.response !== "solid" || collider.shape.kind !== "box") return;
    const part = resolve(collider.part);
    if (!part) return;
    const local = composePoses(part, collider.pose);
    const [x, y, z] = collider.shape.size;
    const points: Vec3[] = [];
    for (const a of [-x / 2, x / 2])
      for (const b of [-y / 2, y / 2])
        for (const c of [-z / 2, z / 2]) points.push(applyPose([a, b, c], local));
    if (points.some((v) => !v.every(Number.isFinite))) return;
    whole.add(points);
    if (points.some((v) => v[1] < headroom)) lower.add(points);
  }
  let count = 0;
  for (const { positions, indices } of geometry) {
    count += indices.length / 3;
    if (count > 32768 || indices.length % 3) return;
    const pos = (i: number): Vec3 => {
      const k = 3 * Number(indices[i]);
      return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])];
    };
    for (let i = 0; i < indices.length; i += 3) {
      const points = [pos(i), pos(i + 1), pos(i + 2)];
      if (points.some((p) => !p.every(Number.isFinite))) return;
      whole.add(points);
      // A face crossing the required headroom conservatively charges all
      // three vertices. High overhanging lamps do not consume walk width.
      if (points.some((p) => p[1] < headroom)) lower.add(points);
    }
  }
  const foot = required.flatMap((p) => {
    const part = resolve(p.part);
    return part && p.mode === "requiresSupport"
      ? [{ id: p.id, local: applyPose(p.pose.position, part), tolerance: p.tolerance }]
      : [];
  });
  if (
    foot.length !== required.length ||
    !count ||
    !foot.every((p) => Math.abs(p.local[1]) <= 1e-6 && p.tolerance > 0 && p.tolerance <= 0.03)
  )
    return;
  lower.add(foot.map(({ local }) => local));
  return { low: lower.bounds, full: whole.bounds, feet: foot };
}

/** @returns A bounded accumulating envelope; callers supply validated vertices. */
function range() {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  return {
    bounds: { min, max } as Envelope,
    add(points: readonly Vec3[]) {
      for (const p of points)
        for (const axis of [0, 1, 2] as const) {
          min[axis] = Math.min(min[axis], p[axis]);
          max[axis] = Math.max(max[axis], p[axis]);
        }
    },
  };
}

/** @param near - First actual provider LOD. @param far - Separate distant mesh.
 * @param headroom - Required open walking tube (m).
 * @returns One conservative envelope for both, preserving every same named foot. */
export function fixtureProfile(near: NativeGroundBuild, far: NativeGroundBuild, headroom: number) {
  const a = fixtureEnvelope(near, headroom),
    b = fixtureEnvelope(far, headroom);
  if (!a || !b || canonicalJson(a.feet) !== canonicalJson(b.feet)) return;
  const union = (p: Envelope, q: Envelope) => {
    const r = range();
    r.add([p.min, p.max, q.min, q.max]);
    return r.bounds;
  };
  return { low: union(a.low, b.low), full: union(a.full, b.full), feet: a.feet };
}
