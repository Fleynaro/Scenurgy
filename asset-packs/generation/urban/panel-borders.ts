import type { Instance, PageInput } from "../contracts";
import { courtPlanting } from "./court-planting";
import type { Parcel } from "./frontage";
import type { Plot } from "./garden";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

/** @param lot - Signed modern estate. @param walk - Resolved common footway.
 * @param slots - Full local plan including neighbours on other pages.
 * @param input - Same land exclusions as the dwelling.
 * @returns One ground layer on leftover soil. The width comes from the
 * real wall-to-walk distance; stairs cut that strip into separate beds.
 * Never infer the gaps from a prototype or the current camera's crop. */
export function panelBorders(lot: Parcel, walk: Instance, slots: readonly Slot[], input: PageInput) {
  if (!lot.panelPairFront || input.lod === 2 ||
      (walk.id !== lot.id + ":panel-court:walk" && walk.id !== lot.id + ":corner-court:walk"))
    return;
  const edge = Number(walk.params?.width) / 2;
  const end = Number(walk.params?.depth) / 2;
  if (!(end > 0 && edge > 0)) return;
  const plots: Plot[] = [];
  const local = (s: Slot) => relative(walk.at, walk.yaw, s.at);
  function place(side: number, outer: number, from: number, to: number) {
    // The owner's conservative crop test is the walk's circumcircle.
    // Trim the ends before placing foliage rather than expanding that test.
    const clip = Math.sqrt(Math.max(0, end * end + edge * edge - outer * outer)) - 0.08;
    const a = Math.max(-clip, from), b = Math.min(clip, to);
    const depth = b - a, width = outer - edge - 0.16;
    if (depth < 2.65 || width < 1.21) return;
    const x = side * (edge + outer) / 2, z = (a + b) / 2;
    const at = offset(walk.at, walk.yaw, x, z);
    const box = corners(at, walk.yaw, width, depth);
    if (input.protectedLand?.(box)) return;
    for (const p of [at, ...box]) {
      const c = input.contextAt(p);
      if (c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
          c.density === 0 || c.urbanDetail === 0 || (c.snow ?? 0) >= 0.65 ||
          (c.winter ?? 0) >= 0.8) return;
    }
    plots.push({ x, z, width, depth, use: "lawn" });
  }
  for (const wing of slots) {
    if (!wing.perpendicular) continue;
    const foot = slots.find((s) => s.options[0]?.classId === "public-paving" &&
      Math.hypot(s.at.x - wing.at.x, s.at.z - wing.at.z) < 0.001);
    if (!foot) continue;
    const center = local(foot), side = Math.sign(center.x);
    const wall = Math.abs(center.x) - foot.width / 2;
    // The crossbar of an L has its own head entrance: only the perpendicular
    // wing returns to this side of the spine.
    const cuts = slots.filter((s) => s.entrySpur && Math.abs(local(s).x -
      side * (edge + wall) / 2) < 0.001).map((s) => ({ z: local(s).z, half: s.depth / 2 + 0.21 }));
    if (cuts.length !== 2) continue;
    let cursor = center.z - foot.depth / 2 + 0.14;
    for (const cut of cuts.sort((a, b) => a.z - b.z)) {
      place(side, wall, cursor, cut.z - cut.half);
      cursor = cut.z + cut.half;
    }
    place(side, wall, cursor, center.z + foot.depth / 2 - 0.14);
    // A broader spill of grasses at the street, short of the trunk and
    // beyond the projecting side wall. The apron and rest bulb remain clear.
    const tree = slots.find((s) => s.options[0]?.classId === "tree" && local(s).x * side > 0);
    const limit = tree ? Math.abs(local(tree).x) - 0.92 : Math.abs(center.x);
    place(side, Math.min(edge + 4.7, limit), center.z + wing.depth / 2 + 0.12, end - 0.26);
  }
  return plots.length ? courtPlanting(lot, walk, input.map.seed, input.lod, plots) : undefined;
}
