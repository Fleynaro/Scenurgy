import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import type { Horse } from "../horses";
import { fade } from "../anatomy/shape";

/** The public Horse recipe is the only control schema. The optional membership
 * bit follows the packet's connected switch, not every hind leg behind Z=0. */
export type Fit = (point: V, tail?: boolean) => V;

/** @param p - Authored Horse controls, including their full pony/draft ranges.
 * @returns A bind-space warp in metres for skin, skeleton and equipment.
 * The neutral CC0 specimen is 1.50 m at the withers. Work in its rest frame
 * first; scaling each zone about world zero would detach eyes, feet and gear.
 * Bone weights and face ownership still use original, unwarped coordinates. */
export function fit(p: Horse): Fit {
  const scale = p.height / 1.5;
  return ([x, y, z], tail = false) => {
    // Stretch between the shoulders and rump, then translate everything
    // beyond each station rigidly. Both feet stay on Y=0 and move under
    // their own hips, not under the geometric centre of the scaled box.
    const back = Math.max(-0.7, Math.min(0.32, z)) + 0.19;
    let X = x,
      Y = y,
      Z = z + (p.length - 1) * back;
    const rump = fade((-z - 0.46) / 0.5);
    const slope = -0.102 * (p.slope - 0.26) * rump;
    if (tail) {
      // Shorten the fall from the dock. Both extra locks and the 10 tail
      // links use this same branch; the top attachment does not fan out.
      const free = fade((1.35 - y) / 0.26);
      X *= 1 + free * 0.62 * (p.tailBrush - 0.56);
      Y += slope + free * (p.tailLength - 0.87) * (y - 1.26) * 0.5;
      return [X * scale, Y * scale, Z * scale];
    }
    const shoulder = fade((z + 0.14) / 0.39);
    const girth = (p.barrel - 0.54) * (1 - 0.75 * rump) * (1 - shoulder);
    const upper = fade((y - 0.63) / 0.45);
    const body = upper * (1 - fade((y - 1.33) / 0.3));
    X += x * body * (0.36 * girth + 0.38 * shoulder * (p.chest - 0.58));
    Y += slope * upper + (y - 1.34) * 0.28 * girth * body;
    if (y < 0.96) {
      // Thicken the cannon and hoof around *their own* centreline. Shifting
      // the pastern moves both the ankle skin and its support point.
      const hoof = 1 - fade((y - 0.09) / 0.11);
      const leg = (1 - upper) * fade((Math.abs(z + 0.18) - 0.26) / 0.16);
      const width = (p.bone - 0.46) * (1 - hoof) + (p.hoof - 0.55) * hoof;
      const side = Math.sign(x),
        front = z > 0;
      X += leg * (x - side * (front ? 0.168 : 0.171)) * width * 0.55;
      Z += leg * (1 - fade((y - 0.1) / 0.22)) * (p.pastern - 0.55) * 0.096;
      Z += leg * hoof * (z - (front ? 0.4 : -0.81)) * (p.hoof - 0.55) * 0.3;
    }
    // These overlapping C1 ramps keep the muzzle rigid while changing
    // neck reach. The head (including teeth, eyelids, bridle and jaw) then
    // scales about the poll. The bridge bulge vanishes before the lip seam.
    const head = fade((z - 0.55) / 0.2) * fade((y - 1.42) / 0.19);
    const rise = fade((y - 1.36) / 0.54) * fade((z - 0.08) / 0.28);
    const travel = rise + head * (1 - rise);
    const crest = (1 - head) * fade((y - 1.46) / 0.28) * fade((z - 0.06) / 0.19);
    const k = head * (p.headSize - 1);
    X += x * (k + 0.41 * crest * (p.throat - 0.4));
    Y +=
      0.235 * travel * (p.neckReach - 0.56) + 0.107 * crest * (p.neckArch - 0.57) + (y - 1.936) * k;
    Z +=
      0.158 * travel * (p.neckReach - 0.56) - 0.101 * crest * (p.neckArch - 0.57) + (z - 0.768) * k;
    const nasal =
      fade((z - 0.89) / 0.12) * (1 - fade((z - 1.02) / 0.1)) * fade((y - 1.725) / 0.085);
    Y += 0.045 * nasal * (p.bridge - 0.48);
    const ear = fade((Math.abs(x) - 0.033) / 0.036) * fade((z - 0.695) / 0.06);
    Y += ear * Math.max(0, y - 2.025) * (p.ear - 0.55) * 0.79;
    return [X * scale, Y * scale, Z * scale];
  };
}
