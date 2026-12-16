import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Bounds, Context, Instance, PageInput, ResolveRequest, XZ } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, touches } from "../core/spatial";
import { assetResult, rejection } from "../resolver/assets";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { RoadPiece } from "./types";

export const gateLayout = "gate-path";
const root = 0.03;
const eligible = (c: Context) => c.region === "russia" &&
  (!c.era || c.era === "modern") && (c.urbanDetail ?? 1) > 0 && (c.urbanRelief ?? 0) === 0;

/** @param pieces - Physically surviving arms, not the parent district grid.
 * @param station - Orthogonal station on the unshifted street reservation.
 * @param yaw - Lot-to-road heading. Only ordinary, level compact streets
 * carrying a signed bank survey can receive a garden gate. Reserve 1.2 m
 * clear of each junction; a shoulder and a raised kerb have different Y. */
export function gateRise(pieces: readonly RoadPiece[], station: XZ, yaw: number, width: number,
  context: Context, heritage: ReadonlySet<string>): 0.08 | 0.23 | undefined {
  if (!eligible(context) || (width !== 4.8 && width !== 6.4)) return;
  for (const p of pieces) {
    if (p.classId !== "road" || p.route.links.length !== 1 || p.route.tram?.length) continue;
    const l = p.route.links[0];
    if (!l?.walks || l.width !== width || l.use || l.bend || l.deck || l.crossing ||
      l.transitOnly || Math.abs(Math.cos(p.yaw - yaw)) > 1e-5 || heritage.has(p.id)) continue;
    const a = p.route.nodes[l.from], b = p.route.nodes[l.to];
    if (!a || !b || a.y || b.y || a.x || b.x || Math.abs(p.at.y - 5.08) > 1e-6) continue;
    const q = relative(p.at, p.yaw, station);
    if (Math.abs(q.x) > 1e-5 || q.z < a.z + 1.2 || q.z > b.z - 1.2) continue;
    return l.walks[Math.sin(p.yaw - yaw) < 0 ? 0 : 1] ? 0.23 : 0.08;
  }
  return;
}

/** The walk projects in front of the nominal house, not behind it.
 * Check its own envelope in crop space rather than growing a circumcircle
 * around the whole building. Before resolving the home, 1 m and 1.9 m
 * are the hard near/width limits of the paving supplier below. */
export function gateVisible(lot: Parcel, crop: Bounds, start = 1, width = 1.9) {
  const end = lot.depth / 2 + lot.verge + 0.4;
  const center = offset(lot.at, lot.yaw, 0, (start + end) / 2);
  const outline = corners(center, lot.yaw, width + 0.42, end - start);
  return touches(crop, expand(boundsOf(outline), 0.001));
}

/** Use the admitted native front wall. Both stock families put the front
 * door on centre and the porch extends outwards from that threshold. Keep
 * this short spur on the house's owner page; no detached slabs after a
 * failed supplier, and no new pavement along the neighbour's garden.
 * @param home - Built threshold. @param lot - Original signed street frame.
 * @param input - Immutable owner request. @param certify - Resolve the same
 * physical path for its rear-fence dependency without sending cropped paving.
 * @returns The built spur and whether its own narrow crop admits it. */
export async function gatePath(home: Instance, lot: Parcel, input: PageInput, certify = false) {
  if (!lot.gateRise || !home.context || !eligible(home.context) || Math.abs(home.at.y - 5) > 0.001 ||
    home.yaw !== lot.yaw || (home.classId !== "house" && home.classId !== "tavern")) return;
  const p = home.params;
  if (!p || typeof p.depth !== "number") return;
  if (home.providerId === "russia.izba") {
    if (p.entrance !== "front" || p.front !== 3 || Math.round(Number(p.doorPosition) * 2) !== 1) return;
  } else if (home.providerId !== "buildings.houses") return;
  const at = relative(lot.at, lot.yaw, home.at);
  if (Math.abs(at.x) > 0.001) return;
  const start = at.z + p.depth / 2;
  const end = lot.depth / 2 + lot.verge + 0.4;
  if (start < 1 || start > end - 4.5) return;
  const id = lot.id + ":gate-path";
  const width = home.classId === "tavern" ? 1.86 : 1.18 + 0.38 * dice(input.map.seed, id);
  const visible = !input.crop || gateVisible(lot, input.crop, start, width);
  if (!visible && !certify) return;
  const req: ResolveRequest = {
    id, classId: "public-paving", providerId: "base.public-paving",
    context: home.context, lod: input.lod, seed: input.map.seed,
    params: { layout: gateLayout, width, start, end, rise: lot.gateRise },
    ...(input.signal && { signal: input.signal }),
  };
  const response = await input.resolve(req);
  if (response.issue) return { ...response, visible };
  const { meshes, providerId, params } = response.asset;
  const result: Instance = {
    id, source: lot.source, context: home.context, at: { ...lot.at, y: 5 }, yaw: lot.yaw,
    classId: req.classId, providerId, params, meshes,
  };
  return { result, visible };
}

/** One low ribbon on the actual soil. A small flared mouth at the public
 * edge and a narrow opening at the gate preserve the character of a
 * private footpath, rather than reproducing an urban square strip.
 * All LODs keep the very same top, normals and 30 mm porch landing. */
export function gatePaving(r: ResolveRequest) {
  const { width, start, end, rise } = r.params ?? {};
  if (!r.context || !eligible(r.context) || r.strictEra === "medieval" ||
    typeof width !== "number" || typeof start !== "number" || typeof end !== "number" ||
    !Number.isFinite(width + start + end) || width < 1.1 || width > 1.9 ||
    start < 1 || end > 24 || end - start < 4.5 || (rise !== 0.23 && rise !== 0.08) ||
    Object.keys(r.params ?? {}).some(k => !["width", "start", "end", "rise", "layout"].includes(k)))
    return rejection(r, "conflict", "Private gate requires surveyed flat Russian street access");
  const pos: number[] = [], normals: number[] = [], indices: number[] = [];
  const fall = (rise - root) / (end - start), n = Math.hypot(1, fall);
  const rows = [
    { z: end, x: width / 2 + 0.21 },
    { z: end - 0.76, x: width / 2 },
    { z: start, x: width / 2 },
  ].map(({ z, x }, i) => {
    const y = root + (z - start) * fall;
    pos.push(-x, y, z, x, y, z);
    normals.push(0, 1 / n, -fall / n, 0, 1 / n, -fall / n);
    if (i) indices.push(i*2 - 2, i*2 - 1, i*2, i*2 - 1, i*2 + 1, i*2);
    return { x, y, z };
  });
  // Side courses run below the soil. The open ends butt directly against
  // the street section and front wall; no coplanar caps at either joint.
  function side(a: number, y: number, b: number, x: number, h: number, z: number) {
    const k = pos.length / 3, len = Math.hypot(z - b, x - a);
    pos.push(a, y, b, x, h, z, a, -0.05, b, x, -0.05, z);
    for (let i = 0; i < 4; i++) normals.push((z-b)/len, 0, (a-x)/len);
    indices.push(k, k+1, k+2, k+1, k+3, k+2);
  }
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1]!, b = rows[i]!;
    side(-a.x, a.y, a.z, -b.x, b.y, b.z);
    side(b.x, b.y, b.z, a.x, a.y, a.z);
  }
  const part = parseLocalId("front-gate", "/paving");
  const wet = r.context.wetness ?? 0, snow = r.context.snow ?? 0;
  const muted = 0.49 + 0.26 * snow - 0.11 * wet;
  const mesh: GalleryMesh = {
    part, material: "garden-track", stock: "paving",
    color: [muted + 0.058, muted + 0.032, muted], roughness: 0.89 - 0.1 * wet, metallic: 0,
    positions: new Float32Array(pos), normals: new Float32Array(normals),
    indices: new Uint16Array(indices),
    surfaces: [{ part, slot: part, firstIndex: 0, indexCount: indices.length }],
  };
  return assetResult(r, "base.public-paving", { layout: gateLayout, width, start, end, rise },
    [mesh], 0, { x: 0, y: 0, z: 0 });
}
