import { fixtures } from "@scenurgy/public-space-pack";
import type { Asset, XYZ } from "../../contracts";

type Vec = readonly [number, number, number];
const xyz = (v: Vec): XYZ => ({ x: v[0], y: v[1], z: v[2] });

/** @param a - Already resolved public stock, with the *effective* settings.
 * Native support, port and all-tier bounds are separate from the visible
 * LOD. Never infer a boarding height from the lowest displayed triangle. */
function survey(a: Asset, signal?: AbortSignal) {
  const item = fixtures.find((f) => f.id === a.classId);
  if (!item || a.providerId !== "public-space." + a.classId) return;
  const { lod: _level, ...settings } = a.params;
  const plan = item.native.buildNative(settings, 2, signal).construction;
  const port = (key: string) => plan.attachments.find((t) => t.id === "datum." + key)?.pose.position;
  if (!plan.supports.length || plan.supports.some((s) => Math.abs(s.pose.position[1]) > 1e-6)) return;
  const { min, max } = plan.bounds;
  return { asset: { ...a, min: xyz(min), max: xyz(max) }, port };
}

/** @param a - One real rendered item. @param see - Visitor for each signed
 * member's indexed coordinates. Untagged or partially surveyed stock fails
 * closed: the open space under a wheel is not a blanket collision waiver. */
function vertices(a: Asset, see: (key: string, x: number, y: number, z: number) => boolean) {
  for (const m of a.meshes) {
    let next = 0;
    for (const range of m.surfaces ?? []) {
      if (range.firstIndex !== next || !range.indexCount) return false;
      next += range.indexCount;
      for (let i = range.firstIndex; i < next; ++i) {
        const k = Number(m.indices[i]) * 3;
        if (!see(range.part, Number(m.positions[k]), Number(m.positions[k+1]), Number(m.positions[k+2])))
          return false;
      }
    }
    if (next !== m.indices.length) return false;
  }
  return true;
}

/** @param wheel - Native frame and moving stock. @param entry - Docked
 * landing, canopy, gate and approach. @param hub - Real rotation axis.
 * @param dz - Signed offset of the slab from the wheel's local origin.
 *
 * A dropped cabin always keeps its local Z extent. For rotor parts the
 * largest radius of each triangle occurs at a vertex (convex norm), so
 * hubY − maxRadius bounds the bottom of EVERY angular pose. The tall
 * kiosk lies beyond the rotor; the rails below it. For the four diagonal
 * trestles prove that their entire inside faces lie outside a slanted
 * half-space containing the complete queue up to the canopy. */
function separated(wheel: Asset, entry: Asset, hub: Vec, dz: number) {
  const slope = Number(wheel.params.spread) * Number(wheel.params.radius) / hub[1];
  const side = Math.max(-entry.min.x, entry.max.x) + slope * entry.max.y + 0.06;
  let cabin = -Infinity, rotor = -Infinity, ceiling = Infinity, legs = 0;
  if (!vertices(wheel, (key, x, y, z) => {
    if (key.startsWith("rotor.")) {
      rotor = Math.max(rotor, z);
      ceiling = Math.min(ceiling, hub[1] - Math.hypot(x - hub[0], y - hub[1]));
      return true;
    }
    if (key.startsWith("car")) {
      cabin = Math.max(cabin, z);
      return true;
    }
    if (!key.startsWith("frame.")) return false;
    if (!key.includes(".side.")) return y > entry.max.y + 0.06;
    ++legs;
    const sign = key.includes(".side.-1.") ? -1 : 1;
    return sign * x + slope * y > side;
  })) return false;
  if (!legs || !Number.isFinite(rotor + ceiling + cabin) ||
      cabin + 0.02 > dz + entry.min.z) return false;
  let kiosk = Infinity, rail = -Infinity;
  if (!vertices(entry, (key, _x, y, z) => {
    if (key.startsWith("booth.")) kiosk = Math.min(kiosk, dz + z);
    else rail = Math.max(rail, y);
    return true;
  })) return false;
  // The arm swings towards the wheel. During this quarter-turn even its
  // most distant corner must stay on the slab side of the boarding datum.
  return Number.isFinite(rail + kiosk) && kiosk > rotor + 0.04 && rail < ceiling - 0.08 &&
    Math.hypot(Number(entry.params.lane) - 0.19, 0.068) < 1.18;
}

/** @param wheel - Observation-wheel provider. @param entry - Separate
 * admission provider. @param signal - Optional worker cancellation.
 * @returns One certified dock and the actual stair foot, or no court.
 * The signed separation test applies to this pair only, never to the
 * public walk, furniture or any unrelated occupied land. */
export function dock(wheel: Asset, entry: Asset, signal?: AbortSignal) {
  if (wheel.classId !== "observation-wheel" || entry.classId !== "ride-entry") return;
  const w = survey(wheel, signal), e = survey(entry, signal);
  if (!w || !e) return;
  const axis = w.port("hub"), door = w.port("boarding"), stop = e.port("boarding"), foot = e.port("entry");
  if (!axis || !door || !stop || !foot ||
      Math.abs(door[1] - stop[1]) > 1e-6 || door[0] !== stop[0] ||
      Math.abs(foot[1]) > 1e-6 || Math.abs(foot[2] - entry.max.z) > 1e-4) return;
  const dz = door[2] - stop[2];
  if (!separated(wheel, entry, axis, dz)) return;
  return {
    wheel: w.asset, entry: e.asset, dz,
    arrival: { x: foot[0], z: foot[2] + dz },
  };
}
