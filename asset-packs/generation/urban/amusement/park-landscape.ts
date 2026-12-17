import type { Bounds, XZ } from "../../contracts";
import { boundsOf, dice, pointInPolygon } from "../../core/geometry";
import type { Bank } from "./greens";
import type { ParkGroundLandscape, ParkGroundLobe } from "./ground-pockets";

type Brief=Readonly<{
  body: Bank; play:Bank; food:Bank; quiet:Bank; court:Bank; entry:Bank;
  playSide: -1|1; pier:boolean;
}>;
type Use=ParkGroundLobe["use"];

const centre=(a:number,b:number)=>(a+b)*.5;
const inRange=(x:number,a:number,b:number)=>Math.min(Math.max(x,a),b);
const ordered=(a:number,b:number)=>[Math.min(a,b),Math.max(a,b)] as const;

/** Terrace footprints already have physical, millimetre-scale joints. A
 * native soft corridor is a continuous soil occupancy choice, not a new
 * mesh and not a claim to graze the arbitrary outer reservation rectangle. */
function silhouette(bank:Bank,pick:(side:string)=>number):readonly XZ[]{
  const {x0,x1,z0,z1}=bank, short=Math.min(x1-x0,z1-z0);
  const trim=(side:string)=>short*(.17+.16*pick(side));
  const a=trim("near-left"),b=trim("near-right"),c=trim("far-right"),d=trim("far-left");
  return [
    {x:x0+a,z:z0},{x:x1-b,z:z0},{x:x1,z:z0+b},{x:x1,z:z1-c},
    {x:x1-c,z:z1},{x:x0+d,z:z1},{x:x0,z:z1-d},{x:x0,z:z0+a},
  ];
}

/** @param seed - Stability across placements/LODs, not an authored city seed
 * special case. @param plan - Actual service rectangles from the measured
 * public programme. @param hard - True all-detail horizons of paving and
 * permanent structures, excluding planted/canopy stock. @returns Linked
 * independent soft uses around rather than through the designed attractions.
 * Relative arms reach different stations for closed garden vs open midway.
 * Density, water, collisions, grade and world transforms are not changed. */
export function parkLand(seed:number,plan:Brief,hard:readonly Bounds[]):ParkGroundLandscape|undefined{
  const {body,play,food,quiet,court,entry,playSide,pier}=plan;
  const w=body.x1-body.x0,d=body.z1-body.z0;
  if(w<54||d<43||hard.length>64)return;
  const lean=(key:string)=>dice(seed,"court:landscape-plan:"+key);
  const x0=body.x0+1.2,x1=body.x1-1.2,z0=body.z0+1.1,z1=body.z1-1.3;
  const flank=(hand:number,right:number,left:number)=>hand>0?right:left;
  const activeEnd=flank(playSide,x1,x0), quietEnd=flank(playSide,x0,x1);
  const cafeX=centre(food.x0,food.x1);
  const centreX=centre(court.x0,court.x1);
  const rearEnd=inRange(quiet.z1+d*(pier?.24:.25),z0+.36*d,z0+.53*d);
  const central=inRange(centre(play.z1,court.z1),z0+.34*d,z0+.61*d);
  const familyDepth=inRange(play.z0+d*.11,z0+.19*d,z0+.39*d);
  const foreEnd=Math.min(z1,entry.z1-(pier?1.4:.55));
  const field=quietEnd+(centreX-quietEnd)*(.29+lean("open-front")*.18);
  const spine=cafeX+(centreX-cafeX)*(.38+lean("shade-reach")*.24);
  const openBorder=playSide*(3.4+lean("opening")*5.5);
  const lobes:ParkGroundLobe[]=[];
  const lobe=(use:Use,from:number,to:number,back:number,front:number)=>{
    const [a,b]=ordered(from,to), [c,e]=ordered(back,front);
    const bank={x0:Math.max(x0,a),x1:Math.min(x1,b),z0:Math.max(z0,c),z1:Math.min(z1,e)};
    if(bank.x1-bank.x0<13||bank.z1-bank.z0<13)return;
    const strength=use==="grove"?.91:use==="meadow"?.80:.84;
    const feather=use==="grove"?5.35:use==="meadow"?5.8:4.85;
    const id="park-land-"+use;
    lobes.push({id,use,points:silhouette(bank,side=>lean(id+":"+side)),
      coverage:strength+.045*lean(id+":strength"),feather:feather+1.3*lean(id+":edge")});
  };
  if(pier){
    // A wider midway with lower, open grass around boarding; a denser
    // grove groups behind the quiet spur instead of hiding the whole queue.
    lobe("greenway",quietEnd+playSide*(3.6+3*lean("promenade-end")),activeEnd-playSide*(2.4+3.7*lean("family-end")),
      Math.min(central-d*.22,entry.z0-d*.16),foreEnd);
    lobe("grove",spine-playSide*1.8,activeEnd-playSide*(.7+2.8*lean("rear-end")),
      z0+.8,rearEnd+.7);
    lobe("meadow",Math.abs(centreX-openBorder-field)>w*.08?field:centreX-openBorder,
      activeEnd, familyDepth-d*.051,foreEnd-d*.075);
  }else{
    // Continuous back garden + café-side shade lead into an open family
    // meadow. The rear and lateral lobes overlap by a real corridor even
    // after the return path cuts their soil; no rigid tile seams appear.
    lobe("grove",activeEnd-playSide*(4.8+5*lean("rear-edge")),quietEnd+playSide*(.5+2*lean("bank")),
      z0, rearEnd);
    lobe("greenway",quietEnd,spine, z0+.14*d, foreEnd-.5);
    lobe("meadow",field,activeEnd, central-d*.12,foreEnd);
  }
  if(lobes.length<2)return;
  const cuts=hard.flatMap(({min,max})=>{
    // Trim to the existing surveyed perimeter because a hard wing can be
    // exactly at the maximum body edge. Every authored face inside a lobe
    // remains subtracted in full, including the long arrival and ride deck.
    const a=Math.max(body.x0+.015,min.x),b=Math.min(body.x1-.015,max.x),
      c=Math.max(body.z0+.015,min.z),e=Math.min(body.z1-.015,max.z);
    return b-a<.018||e-c<.018?[]:[[{x:a,z:c},{x:b,z:c},{x:b,z:e},{x:a,z:e}]];
  });
  return {lobes,cuts};
}

export type CrownStation=Readonly<{id:string;at:readonly XZ[];radius:number;habit:boolean;use:"grove"|"greenway"}>;
/** @param seed - Immutable planting campaign. @param ground - The actual
 * maintained contour. @param quiet - Occupied sitting terrace to shade.
 * @returns Measured-stock candidates; hold a tall grove to the back, a
 * much lighter pair along a route, and leave the children's lawn open.
 * Do not tessellate tree sprites across the claimed area or pick on LOD. */
export function crownStations(seed:number,ground:ParkGroundLandscape,quiet:Bank):readonly CrownStation[]{
  const result:CrownStation[]=[];
  const pick=(key:string)=>dice(seed,"court:landscape-crown:"+key);
  const obstructions=ground.cuts.map(boundsOf);
  const clear=(p:XZ)=>Math.min(...obstructions.map(({min,max})=>
    Math.hypot(Math.max(min.x-p.x,0,p.x-max.x),Math.max(min.z-p.z,0,p.z-max.z))));
  for(const lobe of ground.lobes.slice().sort((a,b)=>Number(b.use==="grove")-Number(a.use==="grove"))){
    if(lobe.use==="meadow")continue;
    const grove=lobe.use==="grove", {min,max}=boundsOf(lobe.points);
    const width=max.x-min.x, depth=max.z-min.z;
    const horizontal=width>=depth, length=Math.max(width,depth), cross=Math.min(width,depth);
    // Keep groups as groups. Two short rear arcs along a broad garden,
    // or one narrower band on the way to the quieter midway terminus.
    const count=grove?Math.min(5,Math.floor(length/12)):Math.min(3,Math.floor(length/18));
    const tx=centre(quiet.x0,quiet.x1),tz=centre(quiet.z0,quiet.z1);
    const seek=(horizontal?tz:tx), low=horizontal?min.z:min.x, centreLine=low+cross*.5;
    const line=inRange(centreLine+(seek-centreLine)*(grove?.19:.35),low+cross*.28,low+cross*.69);
    for(let i=0;i<count;i++){
      const id="park-cover-crown-"+lobe.use+"-"+i;
      const u=(i+.5)/count+(pick(id+":station")-.5)*(.28/count);
      const hand=(i%2===0?1:-1)*(pick(lobe.id+":hand")<.5?-1:1);
      const broad=grove?2.95:2.18;
      const radius=broad+.85*pick(id+":crown")-(i%2)*.15;
      const candidates:{q:XZ;rank:number}[]=[];
      const seen=new Set<string>();
      // A station belongs to a locally measured crown cohort. Reserved
      // queues and the real cafe can consume its first bearing, so survey
      // several nearby along/across choices at metre scale rather than
      // suppressing the grove after four blindly chosen candidate points.
      for(const t of [0,-.041,.041,-.082,.082,-.127,.127,-.17,.17]){
        for(const n of [.16,-.13,0,.29,-.29,.39,-.39,.072,-.072]){
          const along=inRange(u+t,.075,.925);
          const a=(horizontal?min.x:min.z)+length*along;
          const b=inRange(line+hand*cross*n,low+cross*.11,low+cross*.89);
          const q=horizontal?{x:a,z:b}:{x:b,z:a};
          const key=q.x.toFixed(3)+":"+q.z.toFixed(3);
          if(seen.has(key)||!pointInPolygon(q,lobe.points))continue;
          seen.add(key);
          const gap=clear(q), needed=radius*.77;
          if(gap<needed*.63)continue;
          // Small, directional motion from the group's own window first;
          // then reward enough room for the actual trunk/branches. An
          // existing neighbor is still checked by real bounds in place().
          const rank=length*Math.abs(t)+cross*Math.abs(n-.08)*.68+
            Math.max(0,needed-gap)*2-Math.min(needed*1.6,gap)*.37;
          candidates.push({q,rank});
        }
      }
      const at=candidates.sort((a,b)=>a.rank-b.rank).slice(0,32).map(p=>p.q);
      if(at.length)result.push({id,at,radius,habit:grove?i%3!==1:i%2!==1,use:lobe.use});
    }
  }
  return result;
}
