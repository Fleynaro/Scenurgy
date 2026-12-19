import type { Bounds, Instance, PageInput, ProjectedMesh, Reservation, XYZ, XZ } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, touches } from "../core/spatial";
import { LandSurface, noise } from "./fields";
import { offset } from "../urban/metric";
import { allocate } from "../urban/projection";
import type { RoadPiece } from "../urban/types";
import { snowCover } from "./season";
import { surveyBearing } from "./bearing";

type Kind = "plowed" | "wind";
export type SnowRoad = Readonly<{
  piece: RoadPiece;
  drives?: readonly NonNullable<RoadPiece["route"]["drives"]>[number][];
}>;
type Bank = Readonly<{
  kind: Kind;
  at: XZ;
  tangent: XZ;
  /** Both radii are metres measured from the crown. */
  length: number;
  width: number;
  height: number;
  salt: number;
  carrier?: string;
}>;
const margin = 0.36;
const aboveWater = 6.25; // One complete 4 m terrain diagonal plus a dry margin.
const mast = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const winterCover = (context: ReturnType<PageInput["contextAt"]>) =>
  context.region === "russia" && (!context.era || context.era === "modern") &&
  (context.urbanDetail ?? 1) > 0
    ? snowCover(context.snow ?? 0, 0.26) * Math.sqrt(context.urbanDetail ?? 1)
    : 0;

/** Stations follow the settled native side, not a district centre or raw
 * authored stroke. Avoid both ends, road crossings, absent walks and actual
 * court cuts. Short, separately rounded heaps leave gaps each block. */
function roadBanks(input: PageInput, roads: readonly SnowRoad[]): Bank[] {
  const candidates: Bank[] = [], box = expand(input.bounds, 12);
  for (const { piece, drives } of roads) {
    const { at, yaw, route, id } = piece;
    const link = route.links.length === 1 ? route.links[0] : undefined;
    if (piece.classId !== "road" || !link || link.deck || link.bend || link.use ||
        link.transitOnly || route.tram?.length || route.turnHeads?.length) continue;
    const pa = route.nodes[link.from], pb = route.nodes[link.to];
    if (!pa || !pb) continue;
    const a = offset(at, yaw, pa.x, pa.z), b = offset(at, yaw, pb.x, pb.z);
    const span = Math.hypot(b.x - a.x, b.z - a.z);
    if (span < 18 || Math.abs(pa.y - pb.y) > 0.085 * span ||
        !touches(box, expand(boundsOf([a, b]), link.width / 2 + 5))) continue;
    const t = { x: (b.x - a.x) / span, z: (b.z - a.z) / span };
    const ctx = (input.streetContextAt ?? input.contextAt)(at), section = allocate(link, ctx);
    const spanProj = [box.min.x, box.max.x].flatMap(x => [box.min.z, box.max.z]
      .map(z => (x - a.x) * t.x + (z - a.z) * t.z));
    for (const side of [-1, 1] as const) {
      const walk = side < 0 ? section.walkLeft : section.walkRight;
      if ((walk ?? 0) < 0.8) continue;
      const endSafety = link.crossing ? 6.2 : 4.4;
      const period = 16;
      const first = Math.max(0, Math.floor(Math.min(...spanProj) / period));
      const last = Math.min(Math.floor(span / period), Math.ceil(Math.max(...spanProj) / period));
      for (let i = first; i <= last; i++) {
        const sample = (topic: string) => dice(input.map.seed, JSON.stringify([id,side,i,topic]));
        const station = i * period + 2.5 + 9 * sample("station");
        const p = { x: a.x + t.x * station, z: a.z + t.z * station };
        const snow = winterCover(input.contextAt(p));
        if (snow <= 0.12 || sample("select") > (0.32 + 0.66 * snow)) continue;
        const length = (2.5 + 4.05 * sample("length")) * (0.72 + 0.28 * snow);
        if (station - length < endSafety || station + length > span - endSafety ||
            drives?.some(d => d.side === side && Math.abs(d.station - station) < length + 4.35)) continue;
        const width = (0.57 + 0.52 * sample("width")) * (0.72 + 0.28 * snow);
        const outer = link.width / 2 + width + 0.53 + 0.48 * sample("setback");
        candidates.push({
          kind: "plowed", at: { x: p.x + side * t.z * outer, z: p.z - side * t.x * outer },
          tangent: t, length, width, height: (0.36 + 0.54 * sample("height")) * snow,
          salt: .15 + .85 * sample("salt"), carrier: id,
        });
      }
    }
  }
  return candidates;
}

/** Exposed sediment/slope retain their native colour and shape. This second
 * kind depicts existing snow piling on dry shelter and slope transitions;
 * not a new cover on the pond or a pattern aligned to the editor polygon. */
function windBanks(input: PageInput, surface: LandSurface): Bank[] {
  const grid = 18, out: Bank[] = [], { min, max } = input.bounds, seed = input.map.seed;
  for (let z = Math.floor(min.z / grid); z <= Math.floor(max.z / grid); z++)
    for (let x = Math.floor(min.x / grid); x <= Math.floor(max.x / grid); x++) {
      const pick = (label: string) => dice(seed, JSON.stringify(["snowfield", x, z, label]));
      const at = { x: (x + .15 + .7 * pick("x")) * grid, z: (z + .15 + .7 * pick("z")) * grid };
      if (at.x < min.x || at.x >= max.x || at.z < min.z || at.z >= max.z) continue;
      const local = surface.landscape.survey(at), snow = winterCover(input.contextAt(at));
      const shelteredBank = local.fresh >= 10 && local.fresh < 42;
      // Use physical signed distance; don't blanket plazas or natural open grass.
      const parkEdge = Math.min(local.urban, local.settlement) < 30 && local.urbanity < .74;
      const exposure = noise(seed ^ 613, at.x, at.z, 43);
      if (snow <= .24 || local.road < 3 || (!shelteredBank && !parkEdge) ||
          pick("offer") > ((shelteredBank ? .53 : .27) + .29 * exposure) * snow) continue;
      const wind = noise(seed ^ 1719, at.x, at.z, 384) * .68 + .91;
      const direction = wind + .98 * exposure + .58 * (pick("direction") - .5);
      out.push({
        kind: "wind", at, tangent: { x: Math.cos(direction), z: Math.sin(direction) },
        length: 4.6 + 3.4 * pick("length"), width: 1.25 + 1.15 * pick("width"),
        height: (.28 + .51 * pick("height")) * snow, salt: .18 * pick("dirt"),
      });
    }
  return out;
}

type Buffers = {
  positions: number[]; normals: number[]; indices: number[]; colours: number[];
};
const buffers = (): Buffers => ({ positions: [], normals: [], indices: [], colours: [] });
const inside = (a: Bounds,b: Bounds) =>
  a.min.x >= b.min.x && a.min.z >= b.min.z && a.max.x <= b.max.x && a.max.z <= b.max.z;

/** Deposit tops follow sampled ground and their whole outside lip is buried
 * by ~4 cm. Actual normals, not a decal or baked lighting, reveal the relief. */
function emit(
  b: Bank, blocked: readonly Reservation[], claims: readonly Bounds[], input: PageInput,
  ground: LandSurface, q: Buffers,
): Bounds | undefined {
  const { tangent: t, at, width: w, length: l } = b;
  const ox = t.z, oz = -t.x, skin = b.kind === "plowed" ? .75 : 1;
  const surveyAlong = 4 * Math.round(mast(l / 2.76, 2, 3));
  const surveyCross = 8;
  const stride = input.lod === 0 ? 1 : 2;
  const along = surveyAlong / stride, cross = surveyCross / stride;
  const shape = (u: number,v: number) => {
    const swell = .25 + .75 * (1 - u * u) ** .68;
    const shift = .16 * Math.sin(u * 3.05 + b.salt * 8) * (1 - Math.abs(u));
    const across = w * ((v + shift) * swell * (1 + skin * v * u * .13));
    return { x: at.x + u * l * t.x + across * ox, z: at.z + u * l * t.z + across * oz };
  };
  const corners: XZ[] = [];
  for (let i=0;i<=surveyAlong;i++) corners.push(shape(2*i/surveyAlong-1,-1));
  for (let i=surveyAlong;i>=0;i--) corners.push(shape(2*i/surveyAlong-1,1));
  // Bearing accepts convex supports of at most 16 vertices. The serrated
  // snow lip is visual, not that polygon: survey its enclosing oriented
  // rectangle and retain the sampled lip only for the actual snow mesh.
  const swept = corners.map(p => (p.x-at.x)*ox + (p.z-at.z)*oz);
  const localMin = Math.min(...swept), localMax = Math.max(...swept);
  const framePoint = (u: number,v: number) => ({x:at.x+u*t.x+v*ox,z:at.z+u*t.z+v*oz});
  const envelope = [framePoint(-l,localMin),framePoint(l,localMin),framePoint(l,localMax),framePoint(-l,localMax)];
  const whole = boundsOf(corners), protection = expand(whole, margin);
  // No short edge emitted along a page boundary. An owner may refuse a
  // deposit; the much larger continuous seasonal blanket remains beneath it.
  if (!inside(protection, input.bounds) ||
    input.protectedLand?.(envelope) ||
    claims.some(c => touches(c, protection)) ||
    blocked.some(r => r.id !== b.carrier && touches(r.bounds, protection))) return;
  const grade = surveyBearing(ground,envelope);
  // The bounding survey tests the entire signed candidate, not just its spine.
  if (!grade || grade.max-grade.min > (b.kind === "wind" ? 1.52 : .72)) return;
  // Survey all stations at both LODs. A thin warm override or wet pocket
  // cannot accept a coarse snowbank that the fine view correctly rejects.
  const temp: XYZ[] = [], tint: number[] = [];
  for(let i=0;i<=surveyAlong;i++)for(let j=0;j<=surveyCross;j++){
    const u=2*i/surveyAlong-1,v=2*j/surveyCross-1,p=shape(u,v);
    const cover=winterCover(input.contextAt(p));
    if(cover<=.075 || ground.wetDistance(p)<aboveWater || ground.waterAt(p)!==undefined) return;
    if (i % stride || j % stride) continue;
    const bank = (1-u*u)**1.35 * ((1-v*v)**1.35);
    const lump = 1 + .21 * noise(input.map.seed ^ 439, p.x, p.z, 1.36);
    const rise = Math.min(1,cover/.33) * b.height * bank * lump - .045;
    temp.push({...p,y:ground.groundAt(p)+rise});
    // Crystals and dirty salt flecks only; lanterns/sun belong to the observer.
    const facet=.018*noise(input.map.seed ^ 2119,p.x,p.z,.47);
    const grit=.115*b.salt*(1-bank) + .086*(1-cover);
    tint.push(.80 + .057*bank - grit + facet, .823 + .055*bank - grit + facet, .845 + .051*bank - grit*.9 + facet,1);
  }
  const base=q.positions.length/3, step=cross+1;
  for(let i=0;i<=along;i++)for(let j=0;j<=cross;j++){
    const here=temp[i*step+j]!;
    const p=temp[Math.max(0,i-1)*step+j]!,n=temp[Math.min(along,i+1)*step+j]!;
    const k=temp[i*step+Math.max(0,j-1)]!,o=temp[i*step+Math.min(cross,j+1)]!;
    const u={x:n.x-p.x,y:n.y-p.y,z:n.z-p.z},v={x:o.x-k.x,y:o.y-k.y,z:o.z-k.z};
    const normal={x:u.y*v.z-u.z*v.y,y:u.z*v.x-u.x*v.z,z:u.x*v.y-u.y*v.x};
    const magnitude=Math.hypot(normal.x,normal.y,normal.z);
    const s=normal.y<0?-1:1;
    q.positions.push(here.x-input.bounds.min.x,here.y,here.z-input.bounds.min.z);
    q.normals.push(s*normal.x/magnitude,s*normal.y/magnitude,s*normal.z/magnitude);
    if(i<along&&j<cross){
      const f=base+i*step+j;
      q.indices.push(f,f+step,f+1,f+1,f+step,f+step+1);
    }
  }
  q.colours.push(...tint);
  return protection;
}

/** Once per Near/Mid page, after the road/plot ledger closes. This deliberately
 * carries no physical surface or collision; base soil and travel remain exact. */
export function snowDrifts(
  input: PageInput, surface: LandSurface, roads: readonly SnowRoad[], blocked: readonly Reservation[],
): Instance | undefined {
  if (input.lod === 2 || !surface.landscape.hasSeasonalSnow) return undefined;
  const keep=blocked.filter(r=>touches(r.bounds, input.bounds));
  const banks: readonly (readonly [Kind, readonly Bank[]])[] = [
    ["plowed", roadBanks(input,roads)], ["wind", windBanks(input,surface)],
  ];
  const meshes: ProjectedMesh[] = [], counts = {plowed:0,wind:0}, claimed: Bounds[]=[];
  for(const [kind,candidates] of banks){
    const q=buffers(), cap=kind==="plowed"?12:8;
    for(const b of candidates){
      input.signal?.throwIfAborted();
      const p=emit(b,keep,claimed,input,surface,q);
      if(p){claimed.push(p);counts[kind]++;}
      if(counts[kind]>=cap)break;
    }
    if(q.indices.length)meshes.push({
      part:"snowdrift."+kind,material:"deposited-snow",roughness:.89,color:[1,1,1],
      positions:new Float32Array(q.positions),normals:new Float32Array(q.normals),
      colors:new Float32Array(q.colours),indices:new Uint16Array(q.indices),
    });
  }
  if(!meshes.length)return undefined;
  return {id:JSON.stringify(["winter-deposition",input.page.x,input.page.z]),classId:"snowdrift",
    providerId:"generation:relief",at:{...input.bounds.min,y:0},yaw:0,params:counts,meshes};
}
