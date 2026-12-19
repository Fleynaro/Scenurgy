import type { Asset, Context, Instance, PageInput, Surface } from "../contracts";
import { boundsOf, dice, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import { assetResult } from "../resolver/assets";
import { estateGroundedVerge, estateLowFoliage } from "./estate-soft-edge";
import type { Parcel } from "./frontage";
import { longResidentialCourt } from "./long-residential-court";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

/** Authored child beds belong to an already accessible residential frontage,
 * never to an industrial loading yard or an explicitly cleared verge. */
function accepts(c:Context) {
  return c.region==="russia"&&(c.era===undefined||c.era==="modern")&&
    (c.landUse===undefined||c.landUse==="residential"||c.landUse==="mixed")&&
    (c.urbanDetail??1)>=.74&&(c.industry??0)<.42&&c.density!==0&&(c.plantCover??1)>.14&&
    (c.snow??0)<.62&&(c.winter??0)<.75;
}
type Range=Readonly<{lo:number;hi:number}>;
const family=":estate-door-bed:";
const bankMinimum=.94;
const approachClearance=.53;

/** @param lot - Surveyed source property, with its unchanged signed yaw.
 * @param slots - The full already admitted programme, including the genuine
 * stair connections and their unchanged geometrical footprint.
 * @param stock - Valid assets for all slots, obtained before view cropping.
 * @param input - Owner and complete spatial/authoring snapshot.
 * @param survey - Actual land levels under the bars and their footways.
 * @returns Optional short ground-rooted beds in the face-to-footway gap; does not
 * change circulation, building placement or reservations, or hide old paving.
 * Hard shapes are fixed before planting. Even a shallow, hand-tended niche
 * must keep both door approaches and their corner manoeuvre completely clear. */
export function estateDoorBeds(lot:Parcel,slots:readonly Slot[],stock:ReadonlyMap<string,Asset>,
  input:PageInput,survey:Surface):readonly Instance[] {
  if(input.signal?.aborted||!accepts(lot.context))return [];
  const key=lot.id+longResidentialCourt;
  const exact=(role:string)=>{
    const s=slots.find(row=>row.id===key+role),a=s&&stock.get(s.id);
    return s&&a?{s,a}:undefined;
  };
  if(exact("parking")?.a.params.layout!=="long-estate-parking")return [];
  const local=(slot:Slot)=>relative(lot.at,lot.yaw,slot.at);
  const at=(x:number,z:number)=>offset(lot.at,lot.yaw,x,z);
  const poses:Instance[]=[];
  for(const hand of [-1,1] as const){
    const sign=String(hand);
    const l=exact("path"+sign),b=exact("bar"+sign),foot=exact("base"+sign);
    if(!l||!b||!foot||!b.s.perpendicular||l.a.providerId!=="base.public-paving"||foot.a.providerId!=="base.public-paving"||
       (b.a.providerId!=="russia.khrushchyovka"&&b.a.providerId!=="russia.brezhnevka")||
       l.a.params.rise!==.23||foot.a.params.rise!==.23)continue;
    const p=local(l.s),f=local(foot.s),home=local(b.s);
    if(Math.hypot(f.x-home.x,f.z-home.z)>.002||p.x*hand<0||f.x*hand<0)continue;
    const outer=hand*p.x+l.s.width/2, wall=hand*f.x-foot.s.width/2;
    const inner=outer+.16, end=wall-.13,width=end-inner;
    if(width<bankMinimum)continue;
    const z0=Math.max(p.z-l.s.depth/2+.24,f.z-foot.s.depth/2+.50);
    const z1=Math.min(p.z+l.s.depth/2-.24,f.z+foot.s.depth/2-.50);
    const entries=slots.filter(s=>s.id.startsWith(key+"stair"+sign+".")&&s.entrySpur);
    if(entries.length<2||entries.some(s=>!stock.has(s.id)))continue;
    const cuts:Range[]=entries.map(s=>{
      const q=local(s),lo=q.z-s.depth/2,hi=q.z+s.depth/2;
      if(Math.abs(hand*q.x-s.width/2-outer)>.002||Math.abs(hand*q.x+s.width/2-wall)>.002)
        return {lo:Infinity,hi:Infinity}; // no inferred walkway beside an unauthenticated stair
      return {lo:lo-approachClearance,hi:hi+approachClearance};
    }).sort((u,v)=>u.lo-v.lo);
    if(cuts.some(c=>!Number.isFinite(c.lo)||c.hi<=c.lo))continue;
    const free:Range[]=[];let cursor=z0;
    for(const c of cuts){
      if(c.lo>cursor)free.push({lo:cursor,hi:Math.min(c.lo,z1)});
      cursor=Math.max(cursor,c.hi);
    }
    if(cursor<z1)free.push({lo:cursor,hi:z1});
    const others=slots.filter(s=>s!==b.s&&s!==foot.s&&s!==l.s&&
      (!s.perpendicular||Math.sign(local(s).x)===hand));
    const rated=free.map((r,n)=>({r,n,score:r.hi-r.lo+.4*dice(input.map.seed,lot.id+family+sign+":"+String(n))}));
    rated.sort((a,b)=>b.score-a.score);
    const homePage=owner(b.s.at);
    for(const {r,n} of rated.slice(0,2)){
      const id=lot.id+family+sign+":"+String(n),available=r.hi-r.lo;
      const pick=(k:string)=>dice(input.map.seed,id+":"+k);
      const depth=Math.min(available-.12,3.55+1.25*pick("reach"));
      if(depth<1.70)continue;
      const x=hand*(inner+end)/2,z=(r.lo+r.hi)/2+(available-depth)*.31*(2*pick("bias")-1);
      if(others.some(s=>{
        const q=local(s),w=s.perpendicular?s.depth:s.width,d=s.perpendicular?s.width:s.depth;
        return Math.abs(x-q.x)<(width+w)/2+.05&&Math.abs(z-q.z)<(depth+d)/2+.05;
      }))continue;
      const center=at(x,z),poly=corners(center,lot.yaw,width,depth),bounds=boundsOf(poly);
      if(input.crop&&!touches(bounds,input.crop)||input.protectedLand?.(poly)||
        input.landUseOverlap?.(poly,["industrial","service"])||input.reservations.some(q=>q.id!==lot.id&&touches(q.bounds,bounds)))continue;
      const originY=survey.groundAt(center);
      if(!Number.isFinite(originY))continue;
      const landOk=(q:ReturnType<typeof at>)=>{
        const page=owner(q);
        return page.x===homePage.x&&page.z===homePage.z&&accepts(input.contextAt(q))&&
          survey.waterAt(q)===undefined&&survey.wetDistance(q)>=2&&Math.abs(survey.groundAt(q)-originY)<=.025;
      };
      const length=Math.ceil(depth/.45);
      if(!poly.every(landOk)||!Array.from({length:length+1},(_,i)=>at(x,z-depth/2+i*depth/length)).every(landOk))continue;
      const slot:Slot={id,at:center,width,depth,options:[{classId:"grass"}]};
      const ground=estateGroundedVerge(slot,input,survey,lot.yaw,bankMinimum);
      const plants=estateLowFoliage(slot,input,survey,lot.yaw);
      if(!ground?.length||!plants?.length)continue;
      const ctx=input.contextAt(center);
      const built=assetResult({id,seed:input.map.seed,lod:input.lod,classId:"grass",maxWidth:width,maxDepth:depth},
        "generation:estate-door-bed",{width,depth,doorClearance:approachClearance},[...ground,...plants]);
      if(built.issue)continue;
      poses.push({id,source:lot.source,classId:"grass",providerId:built.asset.providerId,
        at:{...center,y:originY},yaw:lot.yaw,context:ctx,params:built.asset.params,meshes:built.asset.meshes});
    }
  }
  return poses;
}
