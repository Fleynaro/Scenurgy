import { section, trim, type Frame } from "./loft";

// All dimensions are in the same 1000 m drawing as the original loft.
// Nothing in the historic, signed exterior depends on this overlay.
const tail = -278,
  front = -81,
  well = 18,
  bow = 157;
const root = section(tail),
  waist = section(front),
  flight = section(well);
const run = (f: Frame) => f[2] - trim(f) - f[1];
// The inner edge of the rolled lip stands one metre above its outer edge.
// Continue the wing's cross-slope, rather than lowering it towards the bay.
const fall = (root[3] - root[4] - 1) / run(root);
const atWell = flight[3] - fall * run(flight) - 1 - flight[4];
// The upper sheet crosses the change in outline at z=-20 in a *single*
// plane. Its two hard constraints are the waist and the beginning of the
// main hangar. Both deck heights and both outboard contours stay authored.
const pitch = (waist[3] - flight[3] + (waist[1] - flight[1]) * fall) / (well - front);

/** @param f - Original drawing frame, including interpolated stations.
 * @returns Dorsal frame only. Solve the root where this plane intersects
 * the horizontal centre deck. If the old root were held at x=71 until
 * z=-20, the next 38 m would have to absorb the entire change of rake.
 * The flare instead begins at the bay. The keel and door tracks never move.
 */
export function dorsalFrame(f: Frame): Frame {
  const [z, x, r, h, e] = f;
  if (z <= tail || z >= bow) return f;
  if (z >= well) return [z, x, r, h, e + (atWell * (bow - z)) / (bow - well)];
  const inset = z <= front ? x : waist[1] + (waist[3] - h - pitch * (z - front)) / fall;
  return [z, inset, r, h, h - 1 - (r - trim(f) - inset) * fall];
}

/** @param z - Longitudinal rail address.
 * @returns Local lift of the top rail above the unchanged reference edge.
 * This same displacement drives the service band, opening and contacts.
 */
export function waistRise(z: number): number {
  const f = section(z);
  return dorsalFrame(f)[4] - f[4];
}
