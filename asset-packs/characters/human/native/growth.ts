import { speciesBody, type BodyRegistration } from "../../species/body";
import { claw, offset } from "../../species/body-growth";
import type { Traits } from "../../species/traits";
import { along, prefix } from "../body/frame";
import type { Draft, Skin, V } from "../mesh";
import { atlas, finger, type Binding } from "./atlas";
import { anchored, anchorSkin } from "./attachment";
import type { Sculpt } from "./sculpt";

/** @returns Distal digit references. Nail face sets encode fingertips,
 * not nail length. For toes the two source sides label their rings
 * differently, so select by shared semantic owner and most distal point. */
function tips() {
  const grouped = new Map<string, Binding[]>();
  for (const v of atlas().bindings) {
    const nail = v.groups.map(finger).find((entry) => entry?.nail);
    const region = nail ? prefix(v.side) + nail.name : v.region;
    if (!nail && (!region.includes("Foot.") || region.endsWith(".pad"))) continue;
    const refs = grouped.get(region) ?? [];
    refs.push(v);
    grouped.set(region, refs);
  }
  if (grouped.size !== 20) throw Error("Incomplete digit references");
  return grouped;
}
let pads: ReturnType<typeof tips> | undefined;

/** @param d - Common assembly. @param fit - Edited Studio binding.
 * @param gain - Resolved claw response. @param at - Rig datum lookup in metres.
 * Terminate near the centroid of the nail cap and grow from the final
 * phalanx, not a hard-coded vector in the procedural hand's bind pose. */
function claws(d: Draft, fit: Sculpt, gain: number, at: (id: string) => V) {
  const s = fit.scale;
  for (const [part, refs] of (pads ??= tips())) {
    const side = part.startsWith("left") ? 1 : -1;
    const toe = part.includes("Foot.");
    if (toe ? fit.p.shoes !== "none" : fit.p.gloves === "full") continue;
    const bone = toe ? prefix(side) + "Toes" : part + "3";
    const points = refs.map((v) => fit.position(v));
    let end: V = [0, 0, 0];
    if (toe) {
      const far = points.reduce((a, b) => (a[2] > b[2] ? a : b));
      end = [far[0], Math.max(8 * s, far[1]), far[2]];
    } else for (const [i, v] of points.entries()) end = along(end, v, 1 / (i + 1));
    const ray = offset(end, at(bone), -1);
    const dir: V = toe ? [0, -0.13, 1] : offset([0, 0, 0], ray, 1 / Math.hypot(...ray));
    const reach = s * (2 + (toe ? 13 : 20) * gain);
    const size = s * (1 + gain * (part.endsWith(".hallux") || part.endsWith("Thumb") ? 6 : 4));
    claw(d, part, bone, offset(end, dir, -6 * s), offset(end, dir, reach), size, side, toe);
  }
}

/** @param d - Shared assembly. @param fit - Native anthropometry.
 * @param t - Resolved shape responses. @param at - Rig datum lookup.
 * @param weights - Lazy skin solve, shared with the original mesh.
 * Embedding the same Species assets in the Studio cage does not add a
 * proxy body, and retains the four existing tail links and clip tracks. */
export function growth(
  d: Draft,
  fit: Sculpt,
  t: Traits,
  at: (id: string) => V,
  weights: () => readonly Skin[],
) {
  if (t.claws >= 0.005) claws(d, fit, t.claws, at);
  if (Math.max(t.tail, t.dorsal, t.fur, t.scales) < 0.005) return;
  const rear: V = [0, 0, -1];
  const mm = ([x, y, z]: V): V => [x / fit.scale, y / fit.scale, z / fit.scale];
  const cache = new Map<number, readonly [V, Skin]>();
  const surface: BodyRegistration = {
    ...(t.tail >= 0.005 ? { sacrum: mm(anchored(fit, [0, 917, 0], rear)) } : {}),
    back(v) {
      const cached = cache.get(v);
      if (cached) return cached;
      const station: V = [0, 1005 + 396 * v, 0];
      const sample = [
        mm(anchored(fit, station, rear)),
        anchorSkin(weights(), station, rear),
      ] as const;
      cache.set(v, sample);
      return sample;
    },
    limb(side, arm, u, v) {
      // Sample the fixed reference joint segment, not the instance's final
      // axis. Fitting its triangle afterwards includes reach, girth and pose.
      const p = arm
        ? along([306 * side, 1141, 0], [392 * side, 924, 66], v - 1)
        : along([145 * side, 472, -18], [179 * side, 72, -61], v - 1);
      const a = 2 * Math.PI * u,
        ray: V = [side * Math.sin(a), 0, Math.cos(a)];
      const region = prefix(side) + (arm ? "Forearm" : "Shin");
      return [anchored(fit, p, ray, region), anchorSkin(weights(), p, ray, region)];
    },
  };
  speciesBody(d, fit.p, t, surface);
}
