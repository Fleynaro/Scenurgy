import type { Bounds, Context, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { LandSurface } from "../terrain/fields";
import type { Parcel } from "./frontage";
import { address, corners, distance, occupies, offset, relative, sweep } from "./metric";
import { lowerWalkControls, type LowerWalkSection } from "./lower-river-paving";
import type { streets } from "./network";

const softGrade = .085; // Conservative texture-free walk profile; not a ramp certification.
const skirtLimit = .86;

function enabled(c: Context, fallback: number) {
  return c.region === "russia" && (!c.era || c.era === "modern") &&
    (c.riverfront ?? 0) >= .45 && (c.density ?? fallback) >= .4 &&
    (c.urbanDetail ?? 1) >= .45 && (c.industry ?? 0) < .45;
}

type Opening = { bank: Parcel; id: string; course: LowerWalkSection[]; cover: Bounds[]; bounds: Bounds };
type Section = Omit<LowerWalkSection, "y" | "base">;
const middle = (a: XZ, b: XZ): XZ => ({x: (a.x+b.x)/2, z: (a.z+b.z)/2});

/** Adjacent benches and courts own their actual oriented land, never the
 * round tip of a road sweep. A shared, zero-area join is not an intrusion. */
function overlap(a: readonly XZ[], b: readonly XZ[]) {
  for(const polygon of [a,b]) for(let i=0;i<polygon.length;i++) {
    const p=polygon[i], q=polygon[(i+1)%polygon.length];
    if(!p||!q)continue;
    const project=(v:XZ)=>(q.z-p.z)*(v.x-p.x)-(q.x-p.x)*(v.z-p.z);
    const x=a.map(project), y=b.map(project);
    if(Math.max(...x)<=Math.min(...y)+1e-8 || Math.max(...y)<=Math.min(...x)+1e-8)return false;
  }
  return true;
}

/** Fit a dry, turning descender to the receiving terrace, not the river's
 * centre line. The first transverse section is the existing walk's full
 * water-facing bevel at its middle; a guessed curb creates no access. */
function sections(bank: Parcel, side: number, along: number, depth: number, width: number) {
  const edge = bank.depth / 2;
  // Enough run-in before the turn that the inside edge can advance too.
  // Choosing a short handle here almost pinches the far side into a cusp.
  const a = {x: 0, z: edge}, b = {x: 0, z: edge+6.6};
  const c = {x: side*(along-9), z: depth}, d = {x: side*along, z: depth};
  const result: Section[] = [];
  for(let i=0;i<=24;i++) {
    const t=i/24, s=1-t;
    const p=(k:"x"|"z")=>a[k]*s**3 + 3*b[k]*t*s*s + 3*c[k]*t*t*s + d[k]*t**3;
    const v=(k:"x"|"z")=>(b[k]-a[k])*s*s + 2*(c[k]-b[k])*s*t + (d[k]-c[k])*t*t;
    const dx=v("x"), dz=v("z"), scale=Math.hypot(dx,dz);
    if(scale<.1) return [];
    const radius=width/2 + .29*t*t;
    result.push({
      left:offset(bank.at,bank.yaw,p("x")-dz/scale*radius,p("z")+dx/scale*radius),
      right:offset(bank.at,bank.yaw,p("x")+dz/scale*radius,p("z")-dx/scale*radius),
    });
  }
  // At the bottom the tangent is already along the bank, leaving a short
  // level viewing footway and a wider turning head instead of a dead stair.
  for(let i=1;i<=5;i++) {
    const x=side*(along+i*1.12), w=width/2 + .29 + .24*Math.sin(i*Math.PI/12);
    result.push({left:offset(bank.at,bank.yaw,x,depth+side*w),right:offset(bank.at,bank.yaw,x,depth-side*w)});
  }
  return result;
}

/** @returns One measured grade profile over every native land face. Fill
 * only what is needed to keep the steeper shoulder walkable. A profile
 * rising above the modest supported plinth or missing either joint fails. */
function finish(rings: Section[], bearing: NonNullable<Surface["bearing"]>, upperY: number) {
  const first=rings[0], last=rings.at(-1);
  if(!first || !last) return;
  const grounds: Array<{ min: number; max: number }> = [];
  const cover: Bounds[]=[];
  const lengths=[0];
  for(let i=1;i<rings.length;i++) {
    const p=rings[i-1], q=rings[i];
    if(!p||!q) return;
    const quad=[p.left,p.right,q.right,q.left];
    const g=bearing(quad);
    if(!g) return;
    const m=middle(p.left,p.right), n=middle(q.left,q.right);
    // Outer and inner edges must both advance, never fold into the cut.
    for(const edge of ["left","right"] as const) {
      const a=p[edge], b=q[edge];
      if((b.x-a.x)*(n.x-m.x)+(b.z-a.z)*(n.z-m.z)<.024)return;
    }
    const span=Math.min(distance(p.left,q.left),distance(p.right,q.right));
    if(span<.22 || span>2.7) return;
    lengths.push((lengths.at(-1) ?? 0)+span);
    grounds.push(g);
    cover.push(boundsOf(quad));
  }
  // Envelope over the actual intervening faces gives a single grade
  // constraint even when a short segment cuts an oblique 4 m diagonal.
  const floor=rings.map((_,i)=>Math.max(grounds[i-1]?.max ?? -Infinity,grounds[i]?.max ?? -Infinity)+(i ? .021 : 0));
  const tail=floor.at(-1);
  if(tail===undefined || upperY-tail<.62 || upperY-tail>2.2 || (floor[0] ?? Infinity)>upperY+.0003) return;
  const y=floor.map((h,i)=>{
    const x=lengths[i] ?? 0;
    return floor.reduce((q,v,j)=>Math.max(q,v-softGrade*Math.abs(x-(lengths[j]??0))),h);
  });
  if((y[0]??Infinity)>upperY+.0002 || (y.at(-1)??Infinity)>tail+.055) return;
  y[0]=upperY;
  const course:LowerWalkSection[]=[];
  for(const [i,s] of rings.entries()) {
    const h=y[i]??Infinity, lo=Math.min(grounds[i-1]?.min??Infinity,grounds[i]?.min??Infinity);
    if(h-lo>skirtLimit || (i>0 && Math.abs(h-(y[i-1]??Infinity))>softGrade*((lengths[i]??0)-(lengths[i-1]??0))+.0002)) return;
    course.push({...s,y:h,base:Math.min(lo-.015,h)});
  }
  return {course,cover};
}

/** @param exposed - Output of quayAccess, not provisional river parcels.
 * @param occupied - The same accepted prior parcels protected by that route.
 * @returns Reachable independent lower riverside footways. Existing roads
 * and upper gates are authoritative; no new entry into private or wet land. */
export function lowerRiverwalks(
  exposed: readonly Parcel[], occupied: readonly Parcel[], plan: ReturnType<typeof streets>,
  input: PageInput, surface: Surface,
): Parcel[] {
  const bearing=surface.bearing;
  if(!(surface instanceof LandSurface) || !bearing || input.lod===2) return [];
  const gated=exposed.filter(p=>p.roadWidth===0 && (p.promenade?.gateStart || p.promenade?.gateEnd));
  if(!gated.length) return [];
  const {min,max}=input.bounds;
  const demand=expand({min,max},8);
  const claims=spatialIndex([...occupied,...exposed].map(value=>({bounds:value.bounds,value})));
  const roads=spatialIndex(plan.paved.map(p=>({bounds:p.run.bounds,value:p.run})));
  const prior=spatialIndex(input.reservations.map(value=>({bounds:value.bounds,value})));
  const resets=spatialIndex(input.map.features.flatMap(f=>{
    if(f.kind!=="area"||!f.context|| !["region","era","riverfront","density","urbanDetail","industry"].some(k=>f.context?.[k]!==undefined))return [];
    return f.points.map((p,i)=>{
      const edge=sweep(f.points[(i+f.points.length-1)%f.points.length]??p,p,0);
      return {bounds:edge.bounds,value:edge};
    });
  }));
  const built:Opening[]=[];
  for(const bank of gated) {
    if(!touches(expand(bank.bounds,40),demand))continue;
    const toe=offset(bank.at,bank.yaw,0,bank.depth/2), upperY=surface.groundAt(toe);
    const initialDepth=bank.depth/2+surface.wetDistance(toe)-10.85;
    const detail=bank.context.urbanDetail??1, strength=bank.context.riverfront??1;
    const width=1.94+.28*detail+.32*strength;
    const preferred=dice(input.map.seed,bank.id+":riverwalk:side")<.5?-1:1;
    let selected:Opening|undefined;
    for(const side of [preferred,-preferred]) {
      for(const travel of [23,27,19]) {
        const atEnd=offset(bank.at,bank.yaw,side*(travel+3),initialDepth);
        const depth=initialDepth+surface.wetDistance(atEnd)-10.85;
        if(!Number.isFinite(depth) || depth<15.2 || depth>21.5) continue;
        const row=sections(bank,side,travel,depth,width);
        if(!row.length)continue;
        const footprint=row.flatMap(r=>[r.left,r.right]), bounds=boundsOf(footprint);
        if(!touches(bounds,demand)) continue;
        if(row.some((r,i)=>{
          const p=row[i-1];
          const points=p?[p.left,p.right,r.right,r.left]:[r.left,r.right];
          const box=boundsOf(points);
          if(points.some(q=>relative(bank.at,bank.yaw,q).z<bank.depth/2-1e-8 ||
            surface.wetDistance(q)<8.6 || surface.waterAt(q)!==undefined ||
            surface.riverfrontAt(q)<.42 || !enabled(input.contextAt(q),bank.density)))return true;
          if(!p) return false;
          if(input.protectedLand?.(points) || resets(box).some(edge=>occupies(points,edge)) ||
            prior(box).length || roads(box).some(run=>occupies(points,run)))return true;
          return claims(box).some(other=>{
            if(other.id===bank.id)return false;
            const rear=Math.max(0,other.verge+other.kerbReach);
            return overlap(points,corners(offset(other.at,other.yaw,0,rear/2),other.yaw,
              Math.max(other.width,other.pavingWidth),other.depth+rear));
          });
        }))continue;
        const lower=footprint.slice(-8);
        if(lower.some(p=>surface.wetDistance(p)>13.25))continue;
        const fitted=finish(row,bearing,upperY);
        if(!fitted)continue;
        selected={bank,id:address(bank.id,"lower-riverwalk"), ...fitted,bounds};
        break;
      }
      if(selected)break;
    }
    if(selected)built.push(selected);
  }
  const peers=spatialIndex(built.map(value=>({bounds:value.bounds,value})));
  const accepted=built.filter(p=>!peers(p.bounds).some(q=>q.id<p.id &&
    p.cover.some(a=>q.cover.some(b=>touches(a,b)))));
  return accepted.map(({bank,id,course,cover,bounds})=>{
    const at=middle(bounds.min,bounds.max), y=course[0]?.y??surface.groundAt(at);
    const width=bounds.max.x-bounds.min.x+.001, depth=bounds.max.z-bounds.min.z+.001;
    // Reuse signed public footprint slots, not the road-socket metadata.
    const {promenade:_upperOnly,...site}=bank;
    return {...site,id,at,yaw:0,width,depth,bounds,pavingWidth:width,
      parkWalk:{footprint:cover,slots:[{id,at,y,width,depth,
        options:[{classId:"public-paving",params:lowerWalkControls(at,y,course)}]}]},
    };
  });
}
