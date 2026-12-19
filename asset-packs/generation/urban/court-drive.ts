import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { lawnMap } from "./sward";
import { clearWalk } from "./pockets";
import { parkingThroat } from "./yard-parking-paving";
import { rearCourtBand } from "./rear-court-paving";
import { estateAisle } from "./estate-parking-paving";

/** Shared native lane outline. Sample the same segment profile as the
 * service asset, not an imagined full-width paved rectangle. */
function serviceBand(half: number, side: number, t: number, first: boolean) {
  if (first) return [-half + 0.04, half - 0.04] as const;
  const bend = Math.sin(Math.PI * t), width = 1.9 - 0.19 * bend;
  const centre = side * 0.62 * bend ** 2;
  return [centre - width, centre + width] as const;
}

export function serviceAsphaltAt(x: number, z: number, depth: number, apron: number, side: number) {
  const back = -depth / 2, head = back + 6.4, end = depth / 2, limit = end - apron;
  if (z < back || z > end) return false;
  if (z <= head) return Math.abs(x) <= 2.8;
  if (z >= limit) return z >= limit + clearWalk && Math.abs(x) <= 1.9;
  const t = (z - head) / (limit - head);
  // Certify against both native polygon tessellations. This keeps a
  // decision fixed across streaming/LOD and uses the smaller hard strip.
  return [4,8].every(n => {
    const f = t * n, i = Math.floor(f), q = f - i;
    const [lo,hi] = serviceBand(2.8,side,i/n,!i);
    const [l,r] = serviceBand(2.8,side,(i+1)/n,false);
    return x >= lo + q*(l-lo)-1e-5 && x <= hi+q*(r-hi)+1e-5;
  });
}


/** @param r - Side strip partitioned out of a registered return.
 * @returns A 3.8 m entrance, traversable pedestrian table, gentle S-bend
 * around two verges and a full-depth 5.6 m × 6.4 m service head. The entire
 * profile meets adjacent door landings without a step in either direction.
 * This is a short reversing court, not a through road or a turning circle. */
export function serviceDrive(r: ResolveRequest, turf: readonly [number, number, number]) {
  const { width, depth, side, rise, apron, shortCourt, parkingOpening, rearCourt, estateMouth } = r.params ?? {};
  // The head of a three-house block is bounded by the rear walk. Reserve
  // a complete 6.4 m bay plus at least 7 m of approach before the apron;
  // an ordinary side wing retains its full-depth 26 m admission floor.
  if (r.strictEra === "medieval" || r.context?.era === "medieval" ||
    width !== 5.6 || rise !== 0.23 || typeof depth !== "number" || typeof apron !== "number" ||
    !Number.isFinite(depth + apron) || apron < 3 || apron > 7 ||
    (shortCourt === true
      ? depth < 18 || depth - apron < 13.4 || depth > 26 || r.context?.region !== "russia" ||
        (r.context.era !== undefined && r.context.era !== "modern")
      : shortCourt !== undefined || depth < 26 || depth > 45) ||
    (side !== 1 && side !== -1) ||
    Object.keys(r.params ?? {}).some((k) => !["layout", "width", "depth", "side", "rise", "apron", "shortCourt", "parkingOpening", "rearCourt", "estateMouth"].includes(k)))
    return rejection(r, "conflict", "Service court requires a surveyed vehicle crossing");
  if (parkingOpening !== undefined &&
      (typeof parkingOpening !== "number" || !Number.isFinite(parkingOpening) || shortCourt !== true ||
        parkingOpening - parkingThroat / 2 < -depth / 2 ||
        parkingOpening + parkingThroat / 2 > -depth / 2 + 6.4))
    return rejection(r, "conflict", "Parking requires a single genuinely signed interior crossing.");

  if (rearCourt !== undefined && (rearCourt !== true || shortCourt || parkingOpening !== undefined ||
      r.context?.region !== "russia" || (r.context.era && r.context.era !== "modern")))
    return rejection(r, "conflict", "A rear branch needs a full-depth Russian masonry service court.");

  if (estateMouth !== undefined && (typeof estateMouth !== "number" || !Number.isFinite(estateMouth) ||
      shortCourt || rearCourt || parkingOpening !== undefined || r.context?.region !== "russia" ||
      (r.context.era !== undefined && r.context.era !== "modern") ||
      estateMouth-estateAisle/2 < -depth/2+6.4-1e-5 || estateMouth+estateAisle/2 > depth/2-apron-.8))
    return rejection(r,"conflict","Estate aisle must open beyond the separate rear household walk.");

  const meshes: GalleryMesh[] = [];
  const h = width / 2, back = -depth / 2, end = -back, threshold = end - apron;
  const snow = r.context?.snow ?? 0;
  const deckRise = rise;
  type Batch = { p: number[]; i: number[] };
  const batch = (): Batch => ({ p: [], i: [] });
  const drive = batch(), walk = batch(), green = batch(), head = batch();
  function tile(b: Batch, a: number, z: number, l: number, u: number, left = l, right = u) {
    const i = b.p.length / 3;
    b.p.push(l, deckRise, a, left, deckRise, z, right, deckRise, z, u, deckRise, a);
    b.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  // The last 6.4 m sit directly alongside the footpath from the wing.
  // Widen the last 2 m as a funnel, not a perpendicular dead end line.
  tile(head, back, back + 6.4, -h, h);
  const rows = r.lod === 2 ? 4 : 8;
  const centre = back + 3.2;
  const mouth = typeof estateMouth === "number" ? [estateMouth-estateAisle/2,estateMouth+estateAisle/2] as const
    : [centre + rearCourtBand.low, centre + rearCourtBand.high] as const;
  function cutBand(a:number,b:number) {
    const cuts=rearCourt || estateMouth !== undefined ? mouth.filter(z=>a<z && z<b) : [];
    return [a,...cuts,b];
  }
  const servesCourt=(a:number,b:number)=>(rearCourt===true || estateMouth !== undefined) && a>=mouth[0]-1e-8 && b<=mouth[1]+1e-8;
  const neckSections: {a:number;b:number; opening:boolean}[] = [];
  for (let i = 0; i < rows; i++) {
    const z = (t: number) => back + 6.4 + (threshold - back - 6.4) * t;
    const t = i / rows, u = (i + 1) / rows;
    const a = z(t), b = z(u);
    const [l,v] = serviceBand(h,side,t,!i);
    const [rightLo,rightHi] = serviceBand(h,side,u,false);
    const cuts=cutBand(a,b);
    for(let k=1;k<cuts.length;k++){
      const lo=cuts[k-1]!,hi=cuts[k]!,f=(lo-a)/(b-a),g=(hi-a)/(b-a);
      const opening=servesCourt(lo,hi);
      const left=opening&&side===1?-h:l+(rightLo-l)*f;
      const right=opening&&side===-1?h:v+(rightHi-v)*f;
      const atLeft=opening&&side===1?-h:l+(rightLo-l)*g;
      const atRight=opening&&side===-1?h:v+(rightHi-v)*g;
      tile(drive,lo,hi,left,right,atLeft,atRight);
      if(!opening||side!==1)tile(green,lo,hi,-h,left,-h,atLeft);
      if(!opening||side!==-1)tile(green,lo,hi,right,h,atRight,h);
      neckSections.push({a:lo,b:hi,opening});
    }
  }
  tile(walk, threshold, threshold + clearWalk, -h, h);
  tile(drive, threshold + clearWalk, end, -1.9, 1.9);
  tile(walk, threshold + clearWalk, end, -h, -1.9);
  tile(walk, threshold + clearWalk, end, 1.9, h);
  // Bury the side of the raised court into the surveyed terrain, preserving the
  // existing upper support mesh and pedestrian opening toward the rear wing.
  const turfTop = green.p.length;
  const skirtNormals: number[] = [];
  const phase = (r.seed % 5987) / 953;
  const mottle = (x: number, z: number) =>
    0.61 * Math.sin(0.81 * z + 1.53 * x + phase) +
    0.39 * Math.sin(2.17 * z - 0.77 * x - phase);
  const toe = (x: number, z: number) => -0.125 + 0.014 * mottle(x, z);
  function rim(x0: number, z0: number, x1: number, z1: number) {
    const i = green.p.length / 3;
    const dx = x1 - x0, dz = z1 - z0, run = Math.hypot(dx, dz);
    green.p.push(x0, toe(x0, z0), z0, x0, deckRise, z0,
      x1, deckRise, z1, x1, toe(x1, z1), z1);
    green.i.push(i, i + 1, i + 2, i, i + 2, i + 3);
    for (let n = 0; n < 4; n++) skirtNormals.push(dz / run, 0, -dx / run);
  }
  function sides(a: number, b: number, passage = false) {
    if (!passage || side === -1) rim(-h, b, -h, a);
    if (!passage || side === 1) rim(h, a, h, b);
  }
  const connection = back + 3.2;
  if (typeof parkingOpening === "number") {
    // The old walking opening is never made narrower. Only the inside
    // retaining skirt changes, not the asphalt, turning head or street.
    const low = Math.min(connection - clearWalk / 2, parkingOpening - parkingThroat / 2);
    const high = Math.max(connection + clearWalk / 2, parkingOpening + parkingThroat / 2);
    sides(back, low);
    sides(low, high, true);
    sides(high, back + 6.4);
  } else if (rearCourt) {
    // The old household route and this new mouth are separate intervals.
    // The narrow planted verge stays wherever it is not needed to turn.
    const cuts=[back,connection-clearWalk/2,connection+clearWalk/2,
      ...mouth.filter(x=>x<back+6.4),back+6.4];
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1]!,b=cuts[i]!;
      sides(a,b,(i===2)||servesCourt(a,b));
    }
  } else {
    sides(back, connection - clearWalk / 2);
    sides(connection - clearWalk / 2, connection + clearWalk / 2, true);
    sides(connection + clearWalk / 2, back + 6.4);
  }
  rim(-h, back, h, back);
  for(const {a,b,opening} of neckSections) sides(a,b,opening);
  // Four materials total, independent of curve tessellation. No decals,
  // no grass alpha on the driving surface, no doubled triangles below it.
  function finish(b: Batch, name: string, paint: readonly [number, number, number]) {
    const part = parseLocalId(name, "/paving");
    const uv: number[] = [];
    const normals = new Float32Array(b.p.length);
    const colors: number[] = [];
    for (let i = 0; i < b.p.length; i += 3) {
      const x = Number(b.p[i]), y = Number(b.p[i + 1]), z = Number(b.p[i + 2]);
      const skirt = b === green && i >= turfTop;
      normals[i + 1] = 1;
      uv.push(skirt && Math.abs(Number(skirtNormals[i - turfTop + 2])) < 0.5 ? z / 3.2 : x / 3.2,
        skirt ? y / 1.2 : z / 3.2);
      if (b !== green) continue;
      const patch = mottle(x, z) * (1 - 0.76 * snow);
      const edge = Math.max(0, 1 - (h - Math.abs(x)) / 0.51);
      if (skirt) {
        const base = (y === deckRise ? 0.17 : 0) + 0.055 * patch;
        colors.push(0.62 + base, 0.39 + base, 0.53 + base, 1);
      } else {
        colors.push(0.94 + 0.04 * edge + 0.045 * patch,
          0.86 + 0.09 * edge + 0.045 * patch,
          0.89 + 0.06 * edge + 0.045 * patch, 1);
      }
    }
    if (b === green) normals.set(skirtNormals, turfTop);
    meshes.push({
      part, material: name,
      ...(b === green ? r.lod === 2 ? {} : { surfaceMap: lawnMap(uv) } :
        { stock: b === walk ? "paving" as const : "asphalt" as const }),
      color: paint, metallic: 0, roughness: 0.9, positions: new Float32Array(b.p), normals,
      indices: new Uint32Array(b.i),
      ...(b === green ? { colors: new Float32Array(colors) } : {}),
      surfaces: [{ part, slot: part, firstIndex: 0, indexCount: b.i.length }],
    });
  }
  const wet = r.context?.wetness ?? 0;
  const tone = 0.53 + snow * 0.18 - wet * 0.13;
  finish(drive, "service-lane", [tone, tone - 0.01, tone - 0.03]);
  finish(head, "service-bay", [tone - 0.04, tone - 0.05, tone - 0.06]);
  finish(walk, "service-table", [0.63, 0.62, 0.59]);
  finish(green, "service-verge", turf);
  return assetResult(r, "base.public-paving", {
    layout: "service-drive", width, depth, side, rise, apron, ...(shortCourt && { shortCourt }), ...(parkingOpening !== undefined && { parkingOpening }), ...(rearCourt && {rearCourt}), ...(estateMouth !== undefined && {estateMouth}),
  }, meshes, 0, { x: 0, y: 0, z: 0 });
}
