import type { Asset, Context, Instance, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import { villageWall } from "./garden-wall";
import { corners, distance, interpolate, occupies, offset, relative, sweep } from "./metric";
import type { streets } from "./network";
import type { Slot } from "./pockets";
import { withoutPosts } from "./private-boundary";
import { privateFenceRectangular } from "./private-fence-stock";
import { allocate } from "./projection";
import { halfDrive, halfPath } from "./yard";

type Foot = readonly [x: number, y: number, z: number];
type Course = Readonly<{ feet: readonly Foot[]; continuation: boolean }>;
export type HomeEnclosure = Readonly<{ id:string; ground:number; front:number; drive:number;
  shed?:true; flank?:number; courses:readonly Course[] }>;
type NativeBuilding = Readonly<{ item:Instance; asset:Asset }>;
const inset = 0.54, guard = 0.22, opening = halfPath + 0.24;
const stock = "streetscape.fence";

/** @param context - Effective local context. @returns Whether decorative
 * boundary stock can be inferred here without overriding the owner's use. */
function permitted(context: Context) {
  return context.region === "russia" && (context.era === undefined || context.era === "modern") &&
    (context.urbanDetail ?? 1) >= 0.45 && (context.density ?? 0.63) > 0 &&
    (context.urbanRelief ?? 0) === 0 && (context.industry ?? 0) < 0.55 &&
    context.landUse !== "industrial" && context.landUse !== "service";
}

/** @param lot - Original surveyed detached address; its public apron is not private land.
 * @param slots - Unchanged home program. @param plan - Native retained road network.
 * @param surface - Preexisting terrain and authored water. @param input - Active owner
 * and uncropped use/era. @returns A walking enclosure or two real gaps in
 * an ordinary private motor yard. Never move the house, existing paving or
 * the street kerb. Village thresholds, shared and graded stock are separate.
 */
export function homeEnclosurePlan(lot: Parcel, slots: readonly Slot[], plan: ReturnType<typeof streets>,
  surface: Surface, input: PageInput): HomeEnclosure | undefined {
  const {id, at, yaw, width, depth} = lot;
  const home = slots[0], pad = slots.find(s => s.id === id + ":paving");
  const recipe = pad?.options[0]?.params;
  const drive=recipe?.drive, annex=home?.options[0]?.params?.annex;
  const outbuilding=slots.find(s=>s.id===id+":garage");
  const shed=outbuilding?.options[0]?.classId==="garage-row"&&
    outbuilding.options[0].providerId==="russia.garages"&&outbuilding.options[0].params?.bays===1;
  const address = owner(at);
  if (address.x !== input.page.x || address.z !== input.page.z ||
      lot.village || lot.gateRise || lot.bench || lot.court || lot.exposed || lot.isolatedWalk || lot.recreation ||
      lot.returns.length || lot.courtLink || !lot.kerbReach || width < 18 || depth < 24 || width > 46 || depth > 43 ||
      (input.crop && !touches(boundsOf(corners(at,yaw,width,depth)),input.crop)) ||
      // Walk-only inferred addresses and split plots already brought their
      // own certified perimeter; do not make a parallel inner fence.
      home?.id !== id || home.options[0]?.classId !== "house" || recipe?.layout !== "garden-home" || recipe.isolatedWalk ||
      typeof drive!=="number"||!Number.isFinite(drive)||!permitted(lot.context)||
      (!drive&&outbuilding) || (drive&&outbuilding&&!shed) ||
      (drive&&!shed&&annex!=="garage"&&annex!=="carport")) return;
  const front=depth/2-inset,rear=-depth/2+inset;
  // A detached workshop leaves a narrower row along one side. Use it
  // only if the actual native envelope still clears and the posts stay
  // wholly inside the title parcel.
  const left=-width/2+(shed&&drive<0?.25:inset);
  const right=width/2-(shed&&drive>0?.25:inset);
  const hand=Math.sign(drive), flank=hand<0?left:right;
  const carHalf=halfDrive+guard+.02;
  if(drive && (Math.abs(drive)-carHalf-opening<1||
      hand*(flank-drive)<halfDrive+guard+.04))return;
  const reach = lot.verge + lot.kerbReach;
  const bankAt = offset(at, yaw, 0, depth / 2 + reach);
  const road = servicedBy(plan.pieces, plan.heritage, offset(bankAt, yaw, 0, lot.roadWidth / 2), yaw, lot.roadWidth);
  const section = road?.route.links[0];
  if (!road || !section) return;
  const reported = allocate(section, (input.streetContextAt ?? input.contextAt)(road.at));
  if (((Math.sin(road.yaw - yaw) < 0 ? reported.walkLeft : reported.walkRight) ?? 0) < 1.4) return;

  const ground = surface.groundAt(at);
  const traces: readonly XZ[] = [
    {x:-opening,z:front}, {x:left,z:front}, {x:left,z:rear},
    {x:right,z:rear}, {x:right,z:front}, {x:opening,z:front},
  ];
  const legs:[XZ,XZ][]=[];
  for(let k=1;k<traces.length;k++){
    const a=traces[k-1]!,b=traces[k]!;
    if(!drive||a.z!==front||b.z!==front||Math.sign(a.x)!==hand){legs.push([a,b]);continue;}
    const inner={x:drive-hand*carHalf,z:front},outer={x:drive+hand*carHalf,z:front};
    if(hand<0){
      legs.push([a,inner]);
      // The side's corner post is sufficient if the last front panel
      // would be a sliver. Leave the full measured drive clear.
      if(distance(outer,b)>=1)legs.push([outer,b]);
    }else{
      if(distance(a,outer)>=1)legs.push([a,outer]);
      legs.push([inner,b]);
    }
  }
  const courses: Course[] = [];
  // All five legs use the true plot coordinates; the wide sidewalk pad
  // is never a deed on the neighbouring verge. Split at every right-angle
  // corner as well as every five bays. An L-shaped draw would give Drive
  // an invisible bounding-box wall across the usable interior of the lot.
  for (const [a,b] of legs) {
    const length = distance(a,b), midpoint = interpolate(a,b,.5), across = a.z === b.z;
    const loop = corners(offset(at,yaw,midpoint.x,midpoint.z),yaw,
      across ? length + 2*guard : 2*guard, across ? 2*guard : length + 2*guard);
    const box = boundsOf(loop);
    if (input.protectedLand?.(loop) || input.landUseOverlap?.(loop,["industrial","service"]) ||
        input.reservations.some(r => touches(r.bounds,box)) ||
        plan.paved.some(r => touches(r.run.bounds,box) && occupies(loop,r.run))) return;
    // The flat-land version cannot infer support across a steep bank.
    const bearing=surface.bearing?.(loop);
    if(!bearing||Math.max(Math.abs(bearing.min-ground),Math.abs(bearing.max-ground))>.001 ||
       loop.some(p=>!permitted(input.contextAt(p))||surface.waterAt(p)!==undefined))return;
    // An authored adverse stripe can cross the railing between the four feet.
    for(const feature of input.map.features){
      if(feature.kind!=="area"||!feature.context||permitted({...lot.context,...feature.context})||
         !touches(box,boundsOf(feature.points)))continue;
      if(loop.some(p=>pointInPolygon(p,feature.points)))return;
      let previous=feature.points.at(-1);
      for(const p of feature.points){
        if(previous&&occupies(loop,sweep(previous,p,0)))return;
        previous=p;
      }
    }
    const count=Math.ceil(length/3.75);
    if(!count||length/count<1)return;
    const feet:Foot[]=[];
    for(let step=0;step<=count;step++){
      const p=interpolate(a,b,step/count);
      feet.push([p.x,0,p.z]);
    }
    for(let first=0;first+1<feet.length;first+=5){
      const before=courses.at(-1)?.feet.at(-1),next=feet[first]!;
      // A corner shares a post; starts beside a drive need their own.
      courses.push({feet:feet.slice(first,first+6),continuation:!!before&&
        Math.hypot(before[0]-next[0],before[2]-next[2])<1e-7});
    }
  }
  if(courses.length>(drive?15:13))return;
  return {id,ground,front,drive,...(drive&&{flank}),...(shed&&{shed:true}),courses};
}

/** @param house - Native house envelope. @param item - Its actual XZ origin.
 * @param lot - Signed original orientation. @param course - One straight,
 * drawn fence slab. @returns True if the actual fitted house clears the proposed barrier. */
function localBody(house:Asset,item:Instance,lot:Parcel){
  const where=relative(lot.at,lot.yaw,item.at),turn=item.yaw-lot.yaw;
  return boundsOf([house.min.x,house.max.x].flatMap(x=>
    [house.min.z,house.max.z].map(z=>offset(where,turn,x,z))));
}
function clears(house: Asset, item: Instance, lot: Parcel, course: Course) {
  const end=course.feet.at(-1), start=course.feet[0];
  if(!end||!start)return false;
  const mid={x:(end[0]+start[0])/2,z:(end[2]+start[2])/2};
  const loop=boundsOf(corners(mid,0,Math.abs(end[0]-start[0])+2*guard,Math.abs(end[2]-start[2])+2*guard));
  return !touches(loop,localBody(house,item,lot));
}

/** @returns A physical top-face receipt through both private gaps. The
 * older road builder may or may not have granted an independent kerb
 * cut; this enclosure never claims, modifies or fabricates that cut. */
function throughGap(apron:Instance,lot:Parcel,plan:HomeEnclosure){
  if(Math.abs(Math.sin((apron.yaw-lot.yaw)/2))>1e-7||Math.abs(apron.at.y-plan.ground)>.001)return false;
  const from=relative(lot.at,lot.yaw,apron.at);
  const survey=(label:RegExp,centred:number,halfWidth:number)=>{
    const loading=apron.meshes.filter(m=>label.test(m.part)&&m.material==="paving");
    const signed=(p:XZ,a:XZ,b:XZ)=>(p.x-b.x)*(a.z-b.z)-(a.x-b.x)*(p.z-b.z);
    for(const sx of [-halfWidth,0,halfWidth])for(const step of [-.2,0,.2]){
      const p={x:centred+sx-from.x,z:plan.front+step-from.z};
      const covers=loading.some(m=>{
        for(let j=0;j+2<m.indices.length;j+=3){
          const a=3*Number(m.indices[j]),b=3*Number(m.indices[j+1]),c=3*Number(m.indices[j+2]);
          if([a,b,c].some(k=>Math.abs(Number(m.positions[k+1])-.23)>.02))continue;
          const q=(k:number)=>({x:Number(m.positions[k]),z:Number(m.positions[k+2])});
          const u=q(a),v=q(b),w=q(c);
          if(Math.abs(signed(u,v,w))<1e-7)continue;
          const t=[signed(p,u,v),signed(p,v,w),signed(p,w,u)];
          if(t.every(n=>n>=-1e-5)||t.every(n=>n<=1e-5))return true;
        }
        return false;
      });
      if(!covers)return false;
    }
    return true;
  };
  return survey(/^drive\d+$/,plan.drive,1.48)&&survey(/^path\d+$/,0,1);
}

/** Reject actual indexed geometry in a gate, even if a provider offers
 * an otherwise valid set of native surfaces under the surveyed recipe. */
function containedMotorFence(meshes:Asset["meshes"],plan:HomeEnclosure,lot:Parcel) {
  const cuts=(lo:number,hi:number,at:number,r:number)=>lo<at+r-1e-5&&hi>at-r+1e-5;
  for(const m of meshes)for(let j=0;j+2<m.indices.length;j+=3){
    const a=3*Number(m.indices[j]),b=3*Number(m.indices[j+1]),c=3*Number(m.indices[j+2]);
    const x0=Number(m.positions[a]),x1=Number(m.positions[b]),x2=Number(m.positions[c]);
    const z0=Number(m.positions[a+2]),z1=Number(m.positions[b+2]),z2=Number(m.positions[c+2]);
    const lo=Math.min(x0,x1,x2),hi=Math.max(x0,x1,x2),back=Math.min(z0,z1,z2),front=Math.max(z0,z1,z2);
    if(Math.max(-lo,hi)>lot.width/2+.0001||Math.max(-back,front)>lot.depth/2+.0001)return false;
    if(back<=plan.front+.24&&front>=plan.front-.24&&
      (cuts(lo,hi,0,halfPath)||cuts(lo,hi,plan.drive,halfDrive)))return false;
  }
  return true;
}

/** @param fitted - Whole optional lease from this plot's own page.
 * @param lot - Original owned XZ frame. @param home - Native installed house.
 * @param silhouette - Native full asset envelope; no assumed eave.
 * @param apron - Existing untouched native walking path. @param input - The
 * shipping resolver and current LOD. @returns Every course with unique boundary
 * posts, or no changes. All courses keep a single home-page origin, even when
 * their real vertices extend across the already declared frontage seam.
 */
export async function buildHomeEnclosure(fitted:HomeEnclosure,lot:Parcel,home:Instance,
  silhouette:Asset,apron:Instance,input:PageInput,outbuilding?:NativeBuilding,
  onVerified?:()=>void):Promise<Instance[]>{
  if(home.id!==fitted.id||home.classId!=="house"||apron.id!==home.id+":paving"||
     apron.providerId!=="base.public-paving"||apron.params?.layout!=="garden-home"||
     apron.params.drive!==fitted.drive||apron.params.rise!==.23||
     !apron.meshes.some(m=>m.material==="paving"&&m.indices.length>0) ||
     fitted.courses.some(c=>!clears(silhouette,home,lot,c)))return [];
  if(fitted.drive){
    if(!throughGap(apron,lot,fitted))return [];
    if(fitted.shed){
      if(!outbuilding||outbuilding.item.id!==home.id+":garage"||
         outbuilding.item.providerId!=="russia.garages"||outbuilding.item.params?.bays!==1||
         !outbuilding.item.meshes.some(m=>m.surfaces?.some(s=>/GarageGate$/.test(s.partType??"")&&s.indexCount>0))||
         fitted.courses.some(c=>!clears(outbuilding.asset,outbuilding.item,lot,c)))return [];
    }else{
      if(home.params?.annex!=="garage"&&home.params?.annex!=="carport")return [];
      const body=localBody(silhouette,home,lot),hand=Math.sign(fitted.drive);
      const outer=hand<0?body.min.x:body.max.x;
      // Keep a service strip along an attached bay. A compact annex
      // that would be boxed in keeps its old partial front boundary.
      if(fitted.flank===undefined||hand*(fitted.flank-outer)<.70)return [];
    }
  }
  const seed=input.map.seed, wood=dice(seed,lot.id+":yard-fence-stock")<.58;
  const recipe=villageWall(3.2,wood,dice(seed,lot.corridor+":yard-fence-colour"));
  const result:Instance[]=[];
  for(const [k,course] of fitted.courses.entries()){
    input.signal?.throwIfAborted();
    const id=home.id+":yard-enclosure:"+String(k);
    const r=await input.resolve({
      id,seed,classId:"fence",providerId:stock,lod:input.lod,context:lot.context,
      ...(input.signal&&{signal:input.signal}),
      params:{...recipe.params,survey:JSON.stringify(course.feet),variation:0,pickets:wood?5:2},
    });
    if(r.issue)return [];
    const body=r.asset;
    if(body.providerId!==stock||(body.frontYaw??0)!==0||body.contact||
       (body.anchor&&(body.anchor.x||body.anchor.y||body.anchor.z))||
       !body.meshes.length||body.meshes.some(m=>!m.surfaces?.length||m.indices instanceof Uint32Array||m.skin||m.flow))return [];
    const unique=course.continuation?body.meshes.map(m=>withoutPosts(m,[0])).filter(m=>m!==undefined):body.meshes;
    if(!unique.length)return [];
    const meshes=input.lod===2?unique:unique.map(m=>privateFenceRectangular(m,input.lod===0));
    if(fitted.drive&&!containedMotorFence(meshes,fitted,lot))return [];
    const region=boundsOf(course.feet.map(p=>offset(lot.at,lot.yaw,p[0],p[2])));
    const crop=input.crop;
    if(crop&&!touches({min:{x:region.min.x-guard,z:region.min.z-guard},
      max:{x:region.max.x+guard,z:region.max.z+guard}},crop))continue;
    result.push({id,source:lot.source,classId:"fence",providerId:stock,at:{...lot.at,y:fitted.ground+.23},
      yaw:lot.yaw,meshes,params:body.params,context:lot.context});
  }
  onVerified?.();
  return result;
}
