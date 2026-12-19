import type { Draft, Shape } from "@scenurgy/buildings-pack/houses/draft";
import type { Block } from "./parameters";

const guardLimit = 2;
const chart = /^(front\.s\d+\.f(\d+)\.(?:left|right)\d+\.balcony)\.rail$/;
type Guard = { id: string; top: Shape; slab: Shape; left: Shape; right: Shape };

/** @param d - Complete, ordinary Far draft, including the original open-versus-
 * enclosed decisions. @param p - Exact same dimensional source controls.
 * @returns Only a visual trade: restore complete shallow steel guards on the
 * first two eligible front balcony rows when the whole provision fits.
 * The stock Far assembly already carries the concrete floor and the outer
 * rail on two posts. Without its small pickets that silhouette looks like a
 * bare beam suspended in front of an unprotected platform at street distance.
 * Reading the existing assembly avoids hashing the feature twice, replacing
 * an enclosure, or interpreting a neighbouring balcony's tenant choices. */
export function addLowOpenGuards(d: Draft, p: Block) {
  if (d.level !== 2) return;
  const by = new Map(d.shapes.map((s) => [s.id, s]));
  const guards: Guard[] = [];
  for (const top of d.shapes) {
    const key = chart.exec(top.id),
      id = key?.[1],
      floor = Number(key?.[2]);
    if (!id || floor > Math.min(3, p.startFloor + 1)) continue;
    const slab = by.get(id + ".slab"),
      left = by.get(id + ".leftPost"),
      right = by.get(id + ".rightPost");
    if (!slab || !left || !right || by.has(id + ".guard")) continue;
    guards.push({ id, top, slab, left, right });
    // Preserve all siblings on a longer facade; no section randomly loses
    // bars just because the renderer ran out of drawing budget mid-row.
    if (guards.length > guardLimit) return;
  }
  for (const g of guards) build(d, p, g);
}

/** @param d - Draft using +Z outwards from the front wall.
 * @param p - Native opening/balcony controls, not authored handrail offsets.
 * @param g - Existing cantilever, front rail and both measured posts. */
function build(d: Draft, p: Block, { id, top, slab, left, right }: Guard) {
  const parent = id,
    key = id + ".worldGuard";
  const z = top.center[2],
    along = z - p.depth / 2;
  const y = top.center[1],
    floor = slab.center[1] + slab.size[1] / 2;
  // Hide 8 mm of each steel foot in concrete; the other end crosses the
  // rail underside. This is actual welded overlap, not tolerance-based
  // stitching of two endpoints. New stock stays inside the original slab
  // XZ envelope and old rail Y bounds, and is excluded from colliders.
  const sink = 0.008,
    h = y - floor + sink,
    mid = y - h / 2;
  const a = left.center[0],
    b = right.center[0];
  const bar = (name: string, x: number, atZ: number) => {
    d.box(key + name, "Baluster", "rail", [x, mid, atZ], [0.026, h, 0.026], { parent });
  };
  for (let k = 1; k < p.railCount; k++)
    bar(".front" + String(k), a + (b - a) * (k / p.railCount), z);
  // Turn toward the wall without guessing where an edited balcony window
  // ends. A 75 mm stand-off clears the glass and outer casing. The new
  // return is secured by another slab-bearing post, never by the pane or
  // facade surrogate. Keep the end footprint inside the original slab.
  const clearance = 0.075,
    sideDepth = along - clearance,
    segments = Math.ceil(sideDepth / 0.3);
  for (const [label, x] of [
    ["left", a],
    ["right", b],
  ] as const) {
    d.box(
      key + "." + label + ".return",
      "Handrail",
      "rail",
      [x, y, z - sideDepth / 2],
      [0.045, 0.049, sideDepth],
      { parent },
    );
    bar("." + label + ".rearPost", x, z - sideDepth + 0.009);
    for (let k = 1; k < segments; k++)
      bar("." + label + ".picket" + String(k), x, z - (sideDepth * k) / segments);
  }
}
