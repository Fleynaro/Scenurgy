import type { Asset, Context, PageInput, ResolveRequest, Values, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import { inferredWardOffer } from "./civic";
import type { FuelSurvey } from "./fuel-access";
import type { Parcel } from "./frontage";
import { corners, occupies, offset, relative, sweep } from "./metric";
import type { Kind, Slot } from "./pockets";
import { allocate } from "./projection";

type Bank = Readonly<{ x0:number; x1:number; z0:number; z1:number }>;
type Request = (slot:Slot, option:Kind, context:Context)=>ResolveRequest;
type Campus = Readonly<{ slots:readonly Slot[]; stock:ReadonlyMap<string,Asset> }>;
const epsilon = .0001;
const edgeHeight = .23;

/** @param c - Effective local axes, including explicit zeros and
 * contemporary restrictions. @returns Authority for outdoor civic land. */
function publicGround(c:Context) {
  return (c.era===undefined||c.era==="modern") && c.density!==0 && c.urbanDetail!==0 &&
    c.landUse!=="industrial" && c.landUse!=="service" && (c.industry??0)<.45 && !(c.urbanRelief??0);
}

/** @param slot - A preallocated public surface or stock envelope.
 * @param asset - Confirmed native build at one actual tier, never nominal
 * dimensions. @returns Whether it bears at its floor and fits this envelope. */
function fitted(slot:Slot,asset:Asset) {
  const footprint=[asset.min.x,asset.max.x].flatMap(x=>[asset.min.z,asset.max.z].map(z=>
    offset({x:0,z:0},slot.turn??0,x,z)));
  return !asset.frontYaw && !asset.anchor?.x && !asset.anchor?.y && !asset.anchor?.z &&
    Math.abs(asset.min.y)<epsilon &&
    footprint.every(p=>Math.abs(p.x)<=slot.width/2+epsilon&&Math.abs(p.z)<=slot.depth/2+epsilon) &&
    asset.meshes.some(m=>m.indices.length>0);
}

/** @param lot - The already elected civic address, not a new lot.
 * @param input - Native generation request; the exact hidden-crop resolver
 * is also used when only the approach appears at the edge of a page.
 * @param survey - Authoritative physical streets, terrain and access.
 * @param slots - The existing primary stock and its complete default forecourt.
 * @param request - Normal resolver policy including local stock and LOD.
 * @returns A single transactional outdoor programme, or the original stays.
 * Local +Z points to the retained street. Draw over the same available ground,
 * but keep the load-bearing foundation and public footway physically separate
 * from two appropriate occupancies: quieter clinic waiting with ride-to-site
 * access, or an open community threshold for small gatherings. */
export async function institutionApproach(
  lot:Parcel,input:PageInput,survey:FuelSurvey,slots:readonly Slot[],request:Request,
):Promise<Campus|undefined> {
  const { at,yaw,id,context }=lot, main=slots[0], offer=main?.options[0];
  const role=offer?.params?.purpose;
  if (!main || main.id!==id || offer?.classId!=="commercial" || (role!=="community"&&role!=="clinic") ||
      !publicGround(context) || main.step!==edgeHeight || !lot.kerbReach ||
      lot.court || lot.bench || lot.exposed || lot.village || lot.ribbon || lot.courtLink ||
      lot.returns.length || slots.some(s=>s.gate)) return;
  const old=slots.find(s=>s.id===id+":paving"), built=old?.options[0]?.params;
  if(!old||built?.rise!==edgeHeight||built.layout!==undefined) return;
  // Leave the existing trimmed sidewalk and approach lip in exactly its
  // retained bank. A centreline alone never establishes a pedestrian link.
  const origin=relative(at,yaw,old.at), end=origin.z+old.depth/2, start=origin.z-old.depth/2;
  if(Math.abs(origin.x)>epsilon || Math.abs(end-lot.depth/2-lot.verge-lot.kerbReach)>epsilon) return;
  const street=servicedBy(survey.plan.pieces,survey.plan.heritage,
    offset(at,yaw,0,end+lot.roadWidth/2),yaw,lot.roadWidth,20);
  const link=street?.route.links[0];
  if(!street||!link) return;
  const foot=relative(street.at,street.yaw,offset(at,yaw,0,end));
  const section=allocate(link,(input.streetContextAt??input.contextAt)(street.at));
  const a=street.route.nodes[link.from], b=street.route.nodes[link.to];
  if(!a||!b||Math.abs(Math.abs(foot.x)-lot.roadWidth/2)>epsilon ||
      ((foot.x<0?section.walkLeft:section.walkRight)??0)<1.4 ||
      Math.abs(street.at.y+.15-survey.surface.groundAt(at)-edgeHeight)>epsilon ||
      Math.min(foot.z-a.z,b.z-foot.z)<3.35) return;
  const boundary=corners(old.at,yaw,old.width,old.depth);
  const ground=survey.surface.bearing?.(boundary);
  const grade=survey.surface.groundAt(at);
  if(!ground||Math.max(Math.abs(ground.min-grade),Math.abs(ground.max-grade))>.008 ||
    input.protectedLand?.(boundary)||input.landUseOverlap?.(boundary,["service","industrial"]) ||
    [at,...boundary].some(p=>!publicGround(input.contextAt(p))||
      survey.surface.waterAt(p)!==undefined||(survey.surface.urbanReliefAt?.(p)??0)>0))return;
  const worldBounds=boundsOf(boundary);
  // A narrow protected or disallowed band crossing the forecourt can miss
  // every corner. Check the authored polygon edge and not its bounding box.
  for(const f of input.map.features){
    if (f.kind!=="area"||!f.context||publicGround({...context,...f.context})||
       !touches(worldBounds,boundsOf(f.points)))continue;
    if(boundary.some(p=>pointInPolygon(p,f.points)))return;
    let a=f.points.at(-1);
    for(const b of f.points){if(a&&occupies(boundary,sweep(a,b,0)))return;a=b;}
  }

  const stock=new Map<string,Asset>();
  const mainRequest=request(main,offer,context), measured:Asset[]=[];
  for(const lod of [0,1,2] as const) {
    const hit=await input.resolve({...mainRequest,lod});
    if(hit.issue || hit.asset.providerId!=="buildings.commercial" ||
      hit.asset.params.purpose!==role || hit.asset.frontYaw ||
      hit.asset.anchor?.x || hit.asset.anchor?.y || hit.asset.anchor?.z) return;
    measured.push(hit.asset);
    if(lod===input.lod)stock.set(main.id,hit.asset);
  }
  const view=stock.get(main.id);
  if(!view)return;
  const reachX=Math.max(...measured.map(m=>Math.max(-m.min.x,m.max.x))),
    back=Math.min(...measured.map(m=>m.min.z)), front=Math.max(...measured.map(m=>m.max.z));
  const portal=Number(view.params.doorWidth);
  const quiet=role==="clinic";
  if(!Number.isFinite(portal)||portal<1.4||portal>3.2||reachX>old.width/2||
      front>lot.depth/2+.6||back<start-.001)return;

  const pick=(k:string)=>dice(input.map.seed,id+":ward-approach:"+k);
  const mm=(n:number)=>Math.round(n*1000)/1000;
  const cm=(n:number)=>Math.floor(n*100)/100;
  const inside=Math.min(old.width*.5-.18, reachX+.29);
  if(inside<reachX+.05)return;
  const footingBack=Math.max(start,mm(back-.25));
  // Round outward around the complete model, including in certain side
  // elevations a projecting porte-cochère. The walk meets this foundation
  // at the same finished elevation; no lip, hole, or stacked plane.
  const footingFront=mm(front+.12);
  const near=mm(end-Math.min(1.82,1.42+.21*pick("sidewalk-width")));
  const depth=near-footingFront;
  if(depth<2.45 || inside<11.5) return;

  const prefix=id+":institution:";
  const next:Slot[]=[main];
  const surfaces=new Set<string>();
  const floor=(suffix:string,bank:Bank) => {
    const width=bank.x1-bank.x0, depth=bank.z1-bank.z0;
    const root=offset(at,yaw,(bank.x0+bank.x1)/2,(bank.z0+bank.z1)/2);
    const name=prefix+suffix;
    surfaces.add(name);
    next.push({id:name,at:root,width,depth,tightCrop:true,
      options:[{classId:"public-paving",providerId:"base.public-paving",params:{width,depth,rise:edgeHeight,side:1,skew:0}}]});
  };
  const box=(x0:number,x1:number,z0:number,z1:number):Bank=>({x0:Math.min(x0,x1),x1:Math.max(x0,x1),z0,z1});
  floor("foundation",box(-inside,inside,footingBack,footingFront));
  // The narrow full-width street strip retains every point of the old outer
  // edge, including the contiguous native road return beyond this address.
  floor("sidewalk",box(-old.width/2,old.width/2,near,end));
  const pathHalf=Math.max(quiet?1.65:2.4,portal/2+.51);
  const step=(name:string,x:number,z:number,width:number,depth:number,kind:string,provider:string,
    params:Values,turn=0) => {
    next.push({id:prefix+name,at:offset(at,yaw,x,z),width,depth,turn,step:edgeHeight,tightCrop:true,
      streetside:"square",options:[{classId:kind,providerId:provider,params}]});
  };
  const z=(footingFront+near)/2, hand=pick("service-hand")>.47?1:-1;
  if(quiet) {
    // Two continuous off-axis rooms: a genuine roof and a bench at one
    // end, an independent cycle bay at the other. The centre and the
    // route under the roof always have a door-facing clear opening.
    const wait=Math.min(6.4,inside-pathHalf-1.5), cycle=Math.min(4.55,inside-pathHalf-1);
    floor("arrival-walk",box(-pathHalf,pathHalf,footingFront,near));
    floor("waiting-bay",box(hand*pathHalf,hand*(pathHalf+wait),footingFront,near));
    floor("cycle-bay",box(-hand*pathHalf,-hand*(pathHalf+cycle),footingFront,near));
    const x=hand*(pathHalf+wait/2);
    const canopy=Math.min(4.8,wait-.9);
    const awningDepth=Math.min(2.14,depth-.72);
    if(awningDepth<1.6||canopy<3.8)return;
    step("waiting-roof",x,z,wait-.2,depth-.14,"shelter","streetscape.shelter",{
      bays:3,pitch:cm(canopy/3),depth:cm(awningDepth),height:2.46,crown:pick("roof")>.55?.21:0,
      lean:.05,overhang:.14,frame:"metal",roof:"metal",back:true,left:false,right:false,
      leanRail:false,canopyLights:0,markers:2,mullions:1,glass:0xb7cacc,metal:0x465b59,
    });
    const seats=3+Math.floor(pick("places")*2);
    step("clinic-seat",x-hand*.58,z-.29,2.62,1.13,"bench","streetscape.waiting-seats",
      {places:seats,gap:0,width:.49,back:.42,slats:4,armStep:2,armEnds:true,shell:"wood",height:.47});
    step("cycle-rack",-hand*(pathHalf+cycle*.55),z+.06,cycle-.68,1.6,"cycle-rack","streetscape.cycle-rack",
      {hoops:3+Math.floor(pick("rack")*2),depth:.72,spacing:.73,tie:.38,reflective:false});
  } else {
    // A foyer spill-out should be open, not a roofed clinic waiting band.
    // Keep its central activity floor clear while patients/visitors on
    // the public sidewalk need not detour around seats or read a high ad.
    const half=Math.min(inside-1,pathHalf+5.2+1.3*pick("plaza-room"));
    floor("meeting-apron",box(-half,half,footingFront,near));
    const seats=(n:number,x:number,s:number,wide:boolean,turn=0)=>
      step("meeting-seat-"+n,x,s,2.92,1.16,"bench","streetscape.waiting-seats",
        {places:wide?4:3,gap:0,width:.49,back:.38,slats:4,armStep:0,armEnds:true,shell:"wood"},turn);
    const board=(x:number,s:number,turn=0)=>
      step("event-board",x,s,turn?1.02:2.56,turn?2.56:1.02,"advertising-board","streetscape.advertising-board",
        {width:2,height:1.5,clearance:.70,pair:true,lamps:false,artwork:"festival"},turn);
    const insidePage=owner(at), sameOwner=(x:number,d:number)=>{
      const p=owner(offset(at,yaw,x,d));return p.x===insidePage.x&&p.z===insidePage.z;
    };
    const wing=half-1.32;
    // A narrow hall on a world-page seam can have its full central
    // slab on the correct owner but its seats and noticeboard on the
    // other side. Keep the same doors, plaza and sidewalk. In a deep
    // pocket, fit two opposed rows and a transverse board on the one
    // retained bank instead of dropping half the institution at load.
    const symmetric=[-1,1].every(s=>sameOwner(s*(half-1.62),z-.43))&&sameOwner(hand*wing,z+.75);
    if(!symmetric&&inferredWardOffer(offer)){
      const seatX=pathHalf+1.59, boardX=half-.64, rear=footingFront+.63, fore=near-.63;
      if(depth<2.72||boardX-.52<seatX+1.47+.27||seatX-1.46<pathHalf+.12)return;
      const side=[hand,-hand].find(s=>sameOwner(s*seatX,rear)&&sameOwner(s*seatX,fore)&&sameOwner(s*boardX,z));
      if(side===undefined)return;
      seats(-1,side*seatX,rear,true);
      seats(1,side*seatX,fore,false,Math.PI);
      board(side*boardX,z,side*Math.PI/2);
    } else {
      for(const side of [-1,1])seats(side,side*(half-1.62),z-.43,side===hand);
      // A grounded public noticeboard sits outside the original door queue.
      board(hand*wing,z+.75);
    }
  }
  const address=owner(at);
  const installed=next.slice(1);
  if(installed.some(s=>{const p=owner(s.at);return p.x!==address.x||p.z!==address.z;}))return;
  for(const slot of installed) {
    const k=slot.options[0];
    if(!k)return;
    const found=await input.resolve(request(slot,k,input.contextAt(slot.at)));
    if(found.issue || found.asset.providerId!==k.providerId || !fitted(slot,found.asset))return;
    if(surfaces.has(slot.id) &&
       (Math.abs(found.asset.max.y-edgeHeight)>epsilon ||
        Math.abs(found.asset.min.x+slot.width/2)>epsilon || Math.abs(found.asset.max.x-slot.width/2)>epsilon ||
        Math.abs(found.asset.min.z+slot.depth/2)>epsilon || Math.abs(found.asset.max.z-slot.depth/2)>epsilon))return;
    stock.set(slot.id,found.asset);
  }
  return {slots:next,stock};
}
