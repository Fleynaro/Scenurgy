import type { Context, Instance, PageInput } from "../contracts";
import { dice, owner } from "../core";
import { courtPlanting } from "./court-planting";
import type { Parcel } from "./frontage";
import { courtTrees, type Plot } from "./garden";
import { loopRings, readLoop, walkFrame } from "./grove-loop";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

// An avenue nursery, not a replacement vegetation biome. A hot, cold,
// sparse, cleared or historic enclave can keep the original selection.
function temperate(c: Context) {
  const warmth = c.warmth ?? 0.5;
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    warmth >= 0.25 && warmth <= 0.7 && c.density !== 0 && c.parkPaths !== 0 &&
    (c.urbanDetail ?? 1) >= 0.52 && (c.plantCover ?? 1) >= 0.32;
}

/** Change the habit and planting rhythm of an already admitted loop.
 * Shares two native compact stocks, not a bespoke atlas per tree. A
 * sidewalk, table bay or unplanted opening cannot gain an extra tree.
 * @param slots - Post-bow leases, prior to filtering by page or view.
 */
export function groveShade(lot: Parcel, input: PageInput, slots: Slot[]) {
  if (lot.bench || !temperate(lot.context)) return slots;
  const key = lot.id + ":canopy:";
  const pick = (tag: string) => dice(input.map.seed, key + tag);
  const phase = pick("phase") * 2 * Math.PI;
  const stock = [false,true].map(spreads =>
    courtTrees(spreads, 1.9, true).map(option => ({
      ...option, params: { ...option.params, barkBands: 0.36 },
    })));
  return slots.map(slot => {
    if (slot.options[0]?.classId !== "tree" || slot.width < 4.8 || slot.depth < 4.65 ||
        !temperate(input.contextAt(slot.at))) return slot;
    const q = relative(lot.at, lot.yaw, slot.at);
    const centre = Math.abs(q.x) < 0.01;
    // The median and flanking alleys weave independently. Reserve at
    // least 4.8 × 4.65 m even at the peak; never borrow from a neighbour.
    const wave = phase + q.z * 0.38 + Math.sign(q.x) * 2.1;
    const dx = Math.min(centre ? 1.66 : 1.28, (slot.width - 4.8) / 2) *
      (0.74 * Math.sin(wave) + 0.52 * (pick(slot.id + ":x") - 0.5));
    const dz = Math.min(0.39, (slot.depth - 4.65) / 2) * (2 * pick(slot.id + ":z") - 1);
    const at = offset(slot.at, lot.yaw, dx, dz);
    const before = owner(slot.at), after = owner(at);
    const width = slot.width - 2 * Math.abs(dx), depth = slot.depth - 2 * Math.abs(dz);
    if (before.x !== after.x || before.z !== after.z ||
        ![at, ...corners(at, lot.yaw, width, depth)].every(p => temperate(input.contextAt(p)))) return slot;
    // Keep ranks of related trees rather than a mechanical alternation.
    // The surrounding contract measures all LODs and keeps both the
    // smaller form and the ordinary site offer as fit fallbacks.
    const broad = Math.cos(wave * 0.67) + (centre ? 0.37 : 0.08) + 0.7 * (pick(slot.id) - 0.5) > 0;
    const nursery = stock[Number(broad)];
    if (!nursery) return slot;
    return { ...slot, at, width, depth, turn: pick(slot.id + ":turn") > 0.5 ? Math.PI : 0,
      options: [...nursery, ...slot.options] };
  });
}

/** Two offset drifts in the central lawn. Size each against the narrowest
 * of all the crossing sections, not the maximum bow. The interior strip
 * stays open around the roots (1.66 m sway plus 0.74 m clear radius).
 * @returns At most one independently labelled, non-colliding batch.
 */
export function loopPlanting(lot: Parcel, site: Instance, input: PageInput) {
  const p = site.params;
  if (!p || input.lod === 2 || lot.bench || !temperate(lot.context) ||
      !temperate(site.context ?? lot.context)) return;
  const width = Number(p.width), depth = Number(p.depth) - Number(p.apron);
  const loop = readLoop(p, width, depth, site.context);
  if (!loop) return;
  const { bed, run } = walkFrame(width, depth);
  // On very wide, short lawns the existing tree sockets run across X,
  // not down Z. Do not assume a clear strip beside those sockets.
  if (bed * 2 >= run) return;
  const sections = loopRings(loop, width, depth);
  const mirror = dice(input.map.seed, lot.id + ":borders") < 0.5 ? -1 : 1;
  const beds: Plot[] = [];
  for (const sign of [-1, 1]) {
    const start = sign === mirror ? 1 : 5;
    const slice = sections.slice(start, start + 7);
    const lo = slice[0], hi = slice.at(-1);
    if (!lo || !hi) continue;
    const edge = Math.min(...slice.map(r => Math.abs(r.edges[sign < 0 ? 2 : 3]))) - 0.28;
    const x = sign * (2.4 + edge) / 2, z = (lo.z + hi.z) / 2;
    const span = edge - 2.4, length = hi.z - lo.z - 0.6;
    const at = offset(lot.at, lot.yaw, x, z);
    if (![at, ...corners(at, lot.yaw, span, length)].every(point => {
      const c = input.contextAt(point);
      return temperate(c) && (c.winter ?? 0) < 0.8 && (c.snow ?? 0) < 0.65;
    })) continue;
    beds.push({ x, z, width: span, depth: length, use: "lawn" });
  }
  if (beds.length) return courtPlanting(lot, site, input.map.seed, input.lod, undefined, beds);
  return undefined;
}
