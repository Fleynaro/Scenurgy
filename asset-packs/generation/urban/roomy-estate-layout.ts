import type { Context, PageInput, Surface } from "../contracts";
import { boundsOf, dice, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";

const privateUses=["industrial","service"] as const;
const fuzz=1e-5;
type Hand=-1|1;
type Rectangle=Readonly<{x0:number;x1:number;z0:number;z1:number}>;
export type RoomyEstate=Readonly<{
  /** House on this bank shifts toward the public street; its back garden
   * gains a sheltered, unopposed longitudinal clearing opposite play. */
  gardenHand:Hand;
  /** Required unpaved room before a house can occupy the remainder, metres. */
  reserve:Rectangle;
  /** Absolute maximum stagger allowed by the same parcel, in metres. */
  stagger:number;
}>;

const usable=(c:Context)=>c.region==="russia"&&(c.era===undefined||c.era==="modern")&&
  c.density!==0&&(c.urbanDetail??1)>=.79&&(c.industry??0)<.42&&
  (c.landUse===undefined||c.landUse==="mixed"||c.landUse==="residential");

/** @returns Positive overlap only. A margin applies when the potential
 * roof, path or equipment envelope is not part of this lawn. */
function overlaps(a:Rectangle,b:Rectangle,margin=.055){
  return a.x0<b.x1+margin-fuzz&&a.x1>b.x0-margin+fuzz&&
    a.z0<b.z1+margin-fuzz&&a.z1>b.z0-margin+fuzz;
}

/** @param lot - The original admitted signed cadastral frame. @param input
 * - Complete local land policies, never visibility or camera. @param ground
 * - Actual urban surface. @param rect - Proposed soft-use rectangle in lot
 * metres. @returns True only for retained, own-page, unpinned dry ground. */
function surveyed(lot:Parcel,input:PageInput,ground:Surface,rect:Rectangle){
  const {x0,x1,z0,z1}=rect;
  if(Math.max(Math.abs(x0),Math.abs(x1))>lot.width/2-.24||
    Math.max(Math.abs(z0),Math.abs(z1))>lot.depth/2-.24)return false;
  const w=x1-x0,d=z1-z0;
  if(w<=0||d<=0)return false;
  const at=(x:number,z:number)=>offset(lot.at,lot.yaw,x,z);
  const polygon=corners(at((x0+x1)/2,(z0+z1)/2),lot.yaw,w,d);
  const area=boundsOf(polygon), home=owner(lot.at), grade=ground.groundAt(lot.at);
  if(input.signal?.aborted||input.protectedLand?.(polygon)||input.landUseOverlap?.(polygon,privateUses)||
    input.reservations.some(x=>touches(x.bounds,area)))return false;
  const slope=ground.bearing?.(polygon);
  if(slope&&(slope.max-slope.min>.027||Math.abs(slope.min-grade)>.023))return false;
  const nx=Math.ceil(w/.70), nz=Math.ceil(d/.70);
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
    const p=at(x0+w*i/nx,z0+d*j/nz), page=owner(p);
    if(page.x!==home.x||page.z!==home.z||!usable(input.contextAt(p))||
      ground.waterAt(p)!==undefined||ground.wetDistance(p)<2||Math.abs(ground.groundAt(p)-grade)>.022||
      Math.abs(ground.urbanLiftAt?.(p)??0)>1e-4||Math.abs(ground.urbanReliefAt?.(p)??0)>1e-4)return false;
  }
  return true;
}

/** @param lot - Wide, already admitted modern residential land. @param
 * input - The same page-independent land constraints as the parent. @param
 * ground - Real bearing. @param pathEdge - Outer edge of the independent
 * pedestrian walks, in absolute lot-local lateral metres. @returns Zero,
 * one, or two genuinely owned sheltered family spaces. Their widths come
 * from available land; none push a parking deck, property or public walk. */
export function roomyEstateOptions(lot:Parcel,input:PageInput,ground:Surface,pathEdge:number):RoomyEstate[]{
  if(lot.width<37.95||lot.depth<36.95||!usable(lot.context))return [];
  const inside=pathEdge+.30,outside=lot.width/2-.61;
  if(outside-inside<9.5)return [];
  const from=-lot.depth/2+2.68,to=from+Math.min(11.1,lot.depth*.31);
  const head=dice(input.map.seed,lot.id+":roomy-axes")<.5?-1:1;
  return ([head,head===1?-1:1] as const).flatMap(hand=>{
    const reserve={x0:hand===1?inside:-outside,x1:hand===1?outside:-inside,z0:from,z1:to};
    // Space must exist *before* moving the houses. A pin next to the
    // former empty patch sends this compound back to the untouched bar.
    return surveyed(lot,input,ground,reserve)?[{gardenHand:hand,reserve,stagger:Math.min(7.5,lot.depth*.181)}]:[];
  });
}

/** @param roomy - Physically checked room. @param hand - Signed bank of
 * the building. @param length - Full longitudinal shell including roof.
 * @param lot - Transparent symmetric chart of the unchanged property.
 * @returns The staggered centre (signed metres), or no fit. Housing stock
 * is unchanged; the short side-to-side projection stays independent of
 * the larger longitudinal gap instead of reserving a fake empty square. */
export function roomyBarStation(roomy:RoomyEstate,hand:Hand,length:number,lot:Parcel){
  const sign=roomy.gardenHand===hand?1:-1;
  const reach=Math.min(roomy.stagger,lot.depth/2-length/2-1.54);
  if(reach<5.55||sign>0&&reach-length/2<roomy.reserve.z1+.38)return;
  return sign*reach;
}

/** @param lot - Containment. @param input - Signed land filters. @param
 * ground - Physical bearing. @param roomy - Reserved garden to the rear.
 * @param stock - Already fitted buildings, separate paths, motor and play.
 * @param yard - The full, legacy independent family programme, including
 * its anchored lawn. @returns An expanded real lawn on the same seat-side
 * course, or no variation. Keep all other play, entry, rest, fence and drive
 * reservations. This is live turf stock, not changing a whole rectangle's
 * color or stealing the other bank's unused path. */
export function enlargeRoomyLawn(lot:Parcel,input:PageInput,ground:Surface,roomy:RoomyEstate,
  stock:readonly Slot[],yard:readonly Slot[]):readonly Slot[]|undefined{
  const target=yard.find(s=>s.id.endsWith(":yard-lawn")),option=target?.options[0];
  if(!target||!option||option.params?.layout!=="verge")return;
  const local=(slot:Slot):Rectangle=>{
    const p=relative(lot.at,lot.yaw,slot.at);
    return {x0:p.x-slot.width/2,x1:p.x+slot.width/2,z0:p.z-slot.depth/2,z1:p.z+slot.depth/2};
  };
  const old=local(target);
  if(Math.sign(old.x0+old.x1)!==roomy.gardenHand)return;
  const occupied=[...stock,...yard.filter(s=>s!==target)].map(local);
  const needed=Math.max(1.70,3.8/(old.x1-old.x0));
  const max=Math.min(3.55,roomy.reserve.z1+.90-old.z1);
  for(let add=max;add>=needed;add-=.30){
    const next={...old,z1:old.z1+add};
    if(occupied.some(s=>overlaps(s,next,0))||!surveyed(lot,input,ground,next))continue;
    const at=offset(lot.at,lot.yaw,(next.x0+next.x1)/2,(next.z1+next.z0)/2);
    const an={...target,at,depth:target.depth+add,options:[{...option,params:{...option.params,depth:target.depth+add}}]};
    return yard.map(s=>s===target?an:s);
  }
  return undefined;
}
