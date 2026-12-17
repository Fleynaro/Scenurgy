import type { Bounds, ResolveRequest, Values } from "../../contracts";
import { dice } from "../../core/geometry";
import { footprint, measure, type Part, type Stock } from "./landscape";

const tolerance = 1e-4;
const padKey = "picnic-pad";
const border = 0.3;
const aisle = 1.65;

/** @param a - One measured world-plan rectangle, metres.
 * @param b - Another rectangle in the same frame.
 * @returns True if their interiors intersect, not merely their shared seam. */
function intersects(a: Bounds, b: Bounds): boolean {
  return a.min.x < b.max.x - tolerance && b.min.x < a.max.x - tolerance &&
    a.min.z < b.max.z - tolerance && b.min.z < a.max.z - tolerance;
}

/** @param table - A candidate furniture part with the exact named support.
 * @param pad - Its independent stock pavement, never the main approach.
 * @returns True only for certified intended stacking. The ordinary compound
 * keeps testing both parts against all other participants and reservations. */
export function tableOnPad(table: Part, pad: Part): boolean {
  if (table.on !== padKey || pad.key !== padKey || table.asset.classId !== "park-table" ||
      pad.asset.classId !== "public-paving" ||
      Math.abs(table.at.y + table.asset.min.y - pad.at.y - pad.asset.max.y) > tolerance) return false;
  const a = footprint(table), b = footprint(pad);
  return a.min.x >= b.min.x + border - tolerance && a.max.x <= b.max.x - border + tolerance &&
    a.min.z >= b.min.z + border - tolerance && a.max.z <= b.max.z - border + tolerance;
}

/** @param request - Exact park occurrence and independent climate/style context.
 * @param pier - A through-frontage (rather than a side alley with an endpoint).
 * @param preferred - Ticket side, tried first; the other verge still must clear the actual obstacles.
 * @param path - Original public approach.
 * @param existing - Every already signed park child.
 * @param stock - The real provider namespace, including hidden LOD checks.
 * @returns All independent native furnishings and paving or no credible fit.
 * Position search is bounded in court coordinates. The terrain survey still
 * owns the larger envelope, and no existing walk is modified. */
export async function picnicCourt(
  request: ResolveRequest, pier: boolean, preferred: number, path: Part, existing: readonly Part[], stock: Stock,
): Promise<readonly Part[] | undefined> {
  const draw = (role: string) => dice(request.seed, "court:picnic:" + role);
  const wintry = Math.max(request.context?.snow ?? 0, request.context?.winter ?? 0) > 0.55;
  const model = async (index: number) => {
    const controls: Values = pier
      ? { seats: 2 + Math.floor(draw("places-" + index) * 2), radius: index ? 0.50 : 0.46,
          seatGap: 0.34, back: true, shade: !wintry && index === 0, spread: 1.25,
          height: 2.16, crown: 0.29, paint: 0x705048 }
      : { seats: 4 + Math.floor(draw("family") * 3), radius: 0.61, seatGap: 0.42,
          back: false, shade: !wintry, spread: 1.45, height: 2.21, crown: 0.40, paint: 0x53624d };
    const key = "picnic-table-" + index;
    const asset = await measure(stock, request.lod, key, "park-table", "streetscape.park-table", controls);
    return asset && { key, asset };
  };
  const first = await model(0);
  if (!first) return;
  const models = [first];
  if (pier) {
    const second = await model(1);
    if (!second) return;
    models.push(second);
  }
  const walk = footprint(path);
  const widths = models.map(({ asset }) => asset.max.x - asset.min.x);
  const tableDepth = Math.max(...models.map(({ asset }) => asset.max.z - asset.min.z));
  const padWidth = pier ? Math.ceil(20 * (widths.reduce((a,b) => a+b, 0) + 2.05)) / 20
    : Math.ceil(20 * ((widths[0] ?? 0) + 2.2)) / 20;
  const padDepth = pier ? 4.9 : Math.ceil(20 * (tableDepth + 1.95)) / 20;
  const widthOfWalk = walk.max.z - walk.min.z;
  if (padDepth > widthOfWalk - 2 * tolerance) return;

  // Reserve the entire table/canopy, not just its pedestal. Seat, lamp
  // and landscaping extents can differ by detail: use their all-tier
  // footprints near the proposed recess rather than adjusting by live LOD.
  const obstacles: Bounds[] = [];
  for (const p of existing) {
    if (p === path) continue;
    let a = p.asset;
    if (p.key.startsWith("seat") || p.key.startsWith("light")) {
      const { lod: _representation, ...controls } = a.params;
      const all = await measure(stock, request.lod, p.key, a.classId, a.providerId, controls);
      if (!all) return;
      a = all;
    }
    obstacles.push(footprint({ ...p, asset: a }));
  }
  const placePaving = async (key: string, width: number, depth: number, x: number, z: number) => {
    const rise = path.asset.max.y;
    const pad = await stock(key, "public-paving", "base.public-paving", { width, depth, rise });
    if (!pad.asset || Math.abs(pad.asset.min.x + width / 2) > tolerance ||
        Math.abs(pad.asset.max.x - width / 2) > tolerance ||
        Math.abs(pad.asset.min.z + depth / 2) > tolerance ||
        Math.abs(pad.asset.max.z - depth / 2) > tolerance ||
        Math.abs(pad.asset.max.y - rise) > tolerance) return;
    return { key, asset: pad.asset, at: { x, z, y: path.at.y }, yaw: 0 };
  };
  const rectangle = (x: number, z: number, w: number, d: number): Bounds => ({
    min: { x: x - w / 2, z: z - d / 2 }, max: { x: x + w / 2, z: z + d / 2 },
  });
  const open = (b: Bounds) => obstacles.every(p => !intersects(p, b));
  const passage = 2.1;
  let site: { edge: number; side: number; run: number; centre: number } | undefined;
  // Prefer the ticket side. A mirrored residential verge may be shorter
  // or have a wider tree canopy; the other side is legal only if its same
  // physical probes clear the carousel and every older feature.
  for (const side of [preferred, -preferred]) {
    const edge = side > 0 ? walk.max.x : walk.min.x;
    const middle = (walk.min.z + walk.max.z) / 2;
    if (pier) {
      if (open(rectangle(edge + side * padWidth / 2, middle, padWidth, padDepth))) {
        site = { side, edge, run: 0, centre: middle };
        break;
      }
      continue;
    }
    // A garden destination needs a connection, not a row on the approach.
    // Probe coarse branch positions in the outer half of the long walk.
    // Only the narrow connector can cross the gap between existing seats
    // and trees; move the larger terrace outward rather than removing either.
    const lower = walk.min.z + widthOfWalk * 0.46;
    const upper = walk.max.z - padDepth / 2 - 0.16;
    const possible = Array.from({ length: Math.max(0, 1 + Math.floor((upper - lower) / 0.22)) },
      (_, i) => upper - i * 0.22);
    if (draw("garden-end") < 0.45) possible.reverse();
    for (const reach of [3.4, 4.6, 6, 7.4, 8.8]) {
      const centre = possible.find(z =>
        open(rectangle(edge + side * reach / 2, z, reach, passage)) &&
        open(rectangle(edge + side * (reach + padWidth / 2), z, padWidth, padDepth)));
      if (centre !== undefined) {
        site = { side, edge, run: reach, centre };
        break;
      }
    }
    if (site) break;
  }
  if (!site) return;
  const { edge, side, run, centre } = site;
  const pad = await placePaving(padKey, padWidth, padDepth, edge + side * (run + padWidth / 2), centre);
  if (!pad || !open(footprint(pad))) return;
  const parts: Part[] = [pad];
  if (run) {
    const branch = await placePaving("picnic-link", run, passage, edge + side * run / 2, centre);
    if (!branch || !open(footprint(branch))) return;
    parts.push(branch);
  }
  const b = footprint(pad);
  let cursor = b.min.x + (pier ? 0.65 : side > 0 ? 1.83 : 0.37);
  for (const [index, m] of models.entries()) {
    // A linear boardwalk puts both tables along the same edge with a
    // bypass behind them. A garden places one radial family table opposite
    // the entrance, allowing an uninterrupted apron before the seats.
    const z = pier ? b.min.z + border + 0.04 - m.asset.min.z : centre;
    const t: Part = { ...m, yaw: 0, on: padKey,
      at: { x: cursor - m.asset.min.x, z, y: pad.at.y + pad.asset.max.y - m.asset.min.y } };
    if (!tableOnPad(t,pad) || (pier && footprint(t).max.z > b.max.z - aisle)) return;
    cursor += (widths[index] ?? 0) + 0.75;
    parts.push(t);
  }
  return parts;
}
