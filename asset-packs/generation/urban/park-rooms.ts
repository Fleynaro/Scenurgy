import type { Area, Asset, Bounds, Context, PageInput, ResolveRequest, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon, segmentDistance } from "../core";
import { cut, offset, relative, within } from "./metric";
import { ballRoomMarks, parkRoomMouth, roomWalkY, type LipPoint } from "./park-room-paving";
import type { parkSpineCourses } from "./park-walk-paving";
import type { Kind, Slot } from "./pockets";

export const parkRoom = ":park-room:";
export type ParkRoomPlan = Readonly<{ slots: readonly Offered[]; footprint: readonly Bounds[]; bounds: Bounds }>;
type Offered = Readonly<{ slot: Slot; extent: Box; role?: "play" | "ball" }>;
type Box = Readonly<{x0:number;x1:number;z0:number;z1:number}>;
type Request = (s:Slot,k:Kind,c:Context)=>ResolveRequest;
const eps = .00015;
const land = ["residential","industrial","service"] as const;

/** Positive, explicitly equipped park. A general landscaping mask or a
 * medium-intensity path does not request an activity compound. */
export function roomAllowed(c:Context){
  return c.region==="russia" && (c.era??"modern")==="modern" &&
    (c.parkPaths??0)>=.96 && (c.urbanDetail??1)>=.67 &&
    c.landUse!=="residential" && c.landUse!=="industrial" && c.landUse!=="service" && (c.industry??0)<.43 &&
    (c.cultivation??0)<.16 && !(c.urbanRelief??0);
}

/** A joined native lip may share vertices and edges. Count only
 * strict interiors or a crossing of two edges, never the common seam. */
function overlaps(a:readonly XZ[],b:readonly XZ[]){
  const inside=(p:XZ,q:readonly XZ[])=>pointInPolygon(p,q)&&
    q.every((v,i)=>segmentDistance(p,v,q[(i+1)%q.length]!)>eps);
  return a.some(p=>inside(p,b)) || b.some(p=>inside(p,a)) ||
    a.some((p,i)=>b.some((q,j)=>{
      const x=a[(i+1)%a.length]!,z=b[(j+1)%b.length]!, c=cut(p,x,q,z);
      return !!c&&c.t>eps&&c.t<1-eps&&c.u>eps&&c.u<1-eps;
    }));
}

/**
 * @param input - Signed contextual axes from the same park survey. @param area - Existing park land.
 * @param id - Unique native spine, after short paths received priority.
 * @param pivot - Signed owner of that spine. @param rows - Its *final* native edges, bays included.
 * @param allows - Complete normal street, vegetation, terrain and ownership survey for additional land.
 * @returns One two-part destination with a transverse walk and recovery/guardian seating.
 * The family form has two independent age pockets. The athletic form
 * leaves genuine ball run and seated recovery room instead of duplicating
 * the play kit with a different shade. Larger plots pay for the bigger form.
 */
export function planParkRoom(input:PageInput,area:Area,id:string,pivot:XZ,
  rows:ReturnType<typeof parkSpineCourses>,allows:(q:readonly XZ[])=>boolean): ParkRoomPlan|undefined {
  const context=input.contextAt(pivot);
  if(!roomAllowed(context)||input.signal?.aborted||rows.length!==25)return;
  const seed=input.map.seed, pick=(k:string)=>dice(seed,id+parkRoom+k);
  const page=owner(pivot), same=(p:XZ)=>{const q=owner(p);return q.x===page.x&&q.z===page.z;};
  const existing=rows.slice(1).map((a,i)=>[rows[i]!.left,rows[i]!.right,a.right,a.left]);
  const hand=pick("outward")<.5?1:-1;
  const preferSport=(context.centrality??.45)*.19+(context.density??.6)*.26+.27;
  const forms=pick("needs")<preferSport?["sport","family"] as const:["family","sport"] as const;
  const station=9+Math.floor(pick("station")*6);
  const choices=[...new Set([station,10,12,14,9,11,13])];
  for(const form of forms)for(const j of choices)for(const side of [hand,-hand]){
    const course=rows.slice(j,j+3);
    const edge=course.map(q=>({...(side<0?q.left:q.right),y:q.y}));
    const first=edge[0]!, last=edge.at(-1)!;
    const origin={x:(first.x+last.x)/2,z:(first.z+last.z)/2};
    const mid=course[1]!;
    const yaw=Math.atan2(side*mid.side.x,side*mid.side.z);
    const world=(x:number,z:number)=>offset(origin,yaw,x,z);
    const local:LipPoint[]=edge.map(q=>({...relative(origin,yaw,q),y:q.y})).sort((a,b)=>a.x-b.x);
    const run=4.3+.32*pick("apron"), width=2.24+.16*pick("entry");
    if(local.some((q,i)=>Math.abs(q.z)>.68||i>0&&q.x-local[i-1]!.x<.39) ||
      local.at(-1)!.x-local[0]!.x<2.03)continue;
    const mouth=[...local.map(q=>world(q.x,q.z)),world(width/2,run),world(-width/2,run)];
    if(mouth.length<5)continue;
    const inner=world(0,.35);
    if(existing.some((q,i)=>(i<j||i>=j+2)&&overlaps(q,mouth)) ||
      existing.some(q=>pointInPolygon(inner,q)))continue;

    // Allocate the run and turning front before reserving any equipment.
    // More room buys a structurally larger youth court, not a larger bench.
    const junior=6.35+.32*pick("junior"), older=form==="family"?5.40+.46*pick("play") : 8.95+.80*pick("runoff");
    const rest=form==="family"?2.58:3.90, front=run+rest;
    const depth=form==="family"?7.05+.46*pick("tracks"):9.12+.9*pick("court");
    const whole=junior+older, hab=whole/2;
    const ls=-hab, rs=hab, middle=ls+junior;
    const pad=(x0:number,x1:number,z0:number,z1:number):Box=>({x0,x1,z0,z1});
    const arrival=pad(ls,rs,run,front), small=pad(ls,middle,front,front+depth),
      large=pad(middle,rs,front,front+depth);
    const claims=[mouth,...[arrival,small,large].map(b=>[
      world(b.x0,b.z0),world(b.x1,b.z0),world(b.x1,b.z1),world(b.x0,b.z1),
    ])];
    if(claims.some((q,i)=>!q.every((p,n)=>same(p)&&roomAllowed(input.contextAt(p))&&pointInPolygon(p,area.points)&&
      within(area.points,p,q[(n+1)%q.length]!,0)) || input.protectedLand?.(q) ||
      input.landUseOverlap?.(q,land)|| !allows(q) || i>0 && existing.some(e=>overlaps(e,q))))continue;

    const result:Offered[]=[];
    function use(name:string,x:number,z:number,kind:Kind,w:number,d:number,turn=0,role?:Offered["role"]){
      const angle=yaw+turn, w2=Math.abs(Math.cos(angle))*w+Math.abs(Math.sin(angle))*d,
        d2=Math.abs(Math.sin(angle))*w+Math.abs(Math.cos(angle))*d;
      result.push({extent:pad(-w/2,w/2,-d/2,d/2),...(role&&{role}),
        slot:{id:id+parkRoom+name,at:world(x,z),turn:angle,width:w2,depth:d2,options:[kind],
          tightCrop:true,...(kind.classId==="public-paving"?{y:5}:{y:5+roomWalkY})}});
    }
    const pave=(label:string,r:Box,role?:Offered["role"])=>{
      const w=r.x1-r.x0,d=r.z1-r.z0;
      use(label,(r.x0+r.x1)/2,(r.z0+r.z1)/2,{classId:"public-paving",providerId:"base.public-paving",
        params:{width:w,depth:d,rise:roomWalkY,side:1,skew:0}},w,d,0,role);
    };
    // Mouth has an asymmetric Z envelope in its own local frame: use a
    // broad slot only here, while the fitted spur keeps its exact outline.
    use("entrance",0,0,{classId:"public-paving",providerId:"base.public-paving",params:{
      layout:parkRoomMouth,lip:JSON.stringify(local),width,run}},5.9,2*(run+.12));
    pave("cross-walk",arrival);
    const lx=(ls+middle)/2, rx=(middle+rs)/2;
    const seats=(label:string,x:number,z:number,places:number)=>
      use(label,x,z,{classId:"bench",providerId:"streetscape.waiting-seats",params:{
        places,gap:0,armEnds:false,armStep:0,width:.51,depth:.47,back:.41,shell:"wood",
      }},2.36,1.0);
    const bin=(label:string,x:number,z:number)=>
      use(label,x,z,{classId:"litter-bin",providerId:"streetscape.litter-bin",params:{
        units:1,hood:false,radius:.21,overhang:1.06,wallStock:"metal",
      }},.72,.72);
    const face=4+Math.floor(pick("stay")*2);
    for(const [i,x] of [ls+1.65,rs-1.67].entries()){
      seats("watch-"+i,x,run+.76,i===(hand<0?1:0)?face-1:3);
      bin("basket-"+i,x+(i? -1.66:1.64),run+.65);
    }
    if(form==="family"){
      pave("junior-floor",small,"play");pave("slide-floor",large,"play");
      use("sand",lx-.16,front+2.04,{classId:"sandpit",providerId:"public-space.sandpit",
        params:{width:2.38,depth:1.69,rim:.26,paired:true,planks:3,ledge:.21,fill:.62,wear:.40}},3,2.52);
      use("climb",lx+.18,front+5.18,{classId:"climbing-frame",providerId:"public-space.climbing-frame",params:{
        frame:"metal",radius:1.03,height:1.45,sides:7,tiers:2,alternate:true,metal:0x52686c,trim:0x908158,wear:.29,
      }},3.11,3.06);
      use("slide",rx,front+3.86,{classId:"play-slide",providerId:"public-space.play-slide",params:{
        width:.62,deck:1.08,run:2.29,ladder:.56,rungs:5,rail:.53,timberDeck:true,wear:.22,
      }},2.67,5.88);
    }else{
      pave("recovery-floor",small);pave("ball-floor",large,"ball");
      use("hoop",rx,front+depth-.91,{classId:"basketball-hoop",providerId:"public-space.basketball-hoop",params:{
        height:2.75,reach:1.17,width:1.68,mast:.105,round:true,brace:true,padding:1.23,glazing:"metal",
        target:true,trim:0x93573f,wear:.26,
      }},2.15,5.0,Math.PI);
      use("recovery-table",lx,front+3.9,{classId:"park-table",providerId:"streetscape.park-table",
        params:{seats:4,radius:.48,seatGap:.35,back:true,shade:false}},3.37,3.37);
      seats("recovery-seat",lx,front+depth-1.08,3);
      use("cycle-rack",lx,front+1.32,{classId:"cycle-rack",providerId:"streetscape.cycle-rack",
        params:{hoops:4,depth:.74,spacing:.66,tie:.36,reflective:false}},3,1.5);
    }
    if(result.some(o=>!same(o.slot.at)||!roomAllowed(input.contextAt(o.slot.at))))continue;
    return {slots:result,footprint:claims.map(boundsOf),bounds:boundsOf(claims.flat())};
  }
  return undefined;
}

/** @param plan - One preliminary annex on already signed park land.
 * @param input - Normal worker request. @param request - Project stock authority.
 * @returns Native stock for all children, only after proving every one across
 * three LODs. A refusal leaves the original park and terrain unchanged. */
export async function parkRoomStock(plan:ParkRoomPlan,input:PageInput,request:Request){
  const stock=new Map<string,Asset>();
  for(const o of plan.slots){
    const s=o.slot,kind=s.options[0];if(!kind)return;
    const requested=request(s,kind,input.contextAt(s.at));
    for(const lod of [0,1,2] as const){
      const hit=await input.resolve({...requested,lod});
      if(hit.issue || kind.providerId!==hit.asset.providerId)return;
      const a=hit.asset,b=o.extent,plate=kind.classId==="public-paving";
      if(a.frontYaw || a.anchor?.x || a.anchor?.y || a.anchor?.z ||
        a.min.x<b.x0-eps || a.max.x>b.x1+eps || a.min.z<b.z0-eps || a.max.z>b.z1+eps ||
        !a.meshes.some(m=>m.indices.length>0) ||
        (plate ? Math.abs(a.max.y-roomWalkY)>eps : a.min.y<-.026||a.min.y>eps))return;
      if(lod!==input.lod)continue;
      if(o.role){
        const ball=o.role==="ball";
        const meshes:Asset["meshes"][number][]=a.meshes.map(m=>({...m,
          color:ball?[.258,.344,.303]:[.355,.273,.223],roughness:.94,
        }));
        if(ball)meshes.push(ballRoomMarks(Number(a.params.width),Number(a.params.depth)));
        stock.set(s.id,{...a,meshes});
      }else stock.set(s.id,a);
    }
  }
  return { stock, slots:plan.slots.map(q=>q.slot) };
}
