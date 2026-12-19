import type { Asset, PageInput, Surface, XZ } from "../contracts";
import { dice, owner, pointInPolygon } from "../core";
import { serviceAsphaltAt } from "./court-drive";
import { residentialGate } from "./court-access";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import type { Slot } from "./pockets";
import {
  bayLength, bayWidth, parkingBounds, parkingLayout, parkingOutline, parkingRise,
  parkingSpan, parkingStockFits, parkingThroat, parkingTop, parkingTurn, throatBackset,
} from "./yard-parking-paving";

export const parkingSuffix = ":inward-block:parking";
const depthOfHead = 6.4;
const halfDeck = 2.8;
// Padded compact-wheel envelope. The rear axle is the trajectory pivot;
// the body centre and the front axle do not follow the same turning arc.
const rear = -1.227, front = 3.258, halfBody = 0.98, axle = 2.424, track = 0.68742;
const bodyCentre = (rear + front) / 2;
const radius = 4.29;
type Quad = readonly XZ[];
type Side = -1 | 1;

export interface SharedYardAccess {
  readonly kind: "multi-entry-residential";
  readonly drive: Slot;
  readonly residentWalk: Slot;
  readonly side: Side;
  readonly depth: number;
  readonly apron: number;
  readonly occupied: readonly Slot[];
  readonly stock: readonly Slot[];
}

function walkJoin(a: Slot,b: Slot,yaw: number,minimum=1.58) {
  const p=relative(a.at,yaw,b.at);
  const x=(a.width+b.width)/2-Math.abs(p.x), z=(a.depth+b.depth)/2-Math.abs(p.z);
  return (x>=-1e-4&&z>=minimum)||(z>=-1e-4&&x>=minimum);
}

/** A second consumer must check connectivity, not trust the names in a
 * receipt. Check exits, their welded pavement, and registered dwellings
 * with their own non-shared door spurs. Larger or smaller households may
 * assemble the same graph without being a particular kit or stair count. */
export function sharedCourtWalks(slots:readonly Slot[], drive:Slot,yaw:number) {
  const graph=drive.sharedCourt;
  if(!graph||graph.kind!=="closed-residential"||graph.homes.length<2||graph.exits.length<1) return;
  const lookup=new Map(slots.map(s=>[s.id,s]));
  const foot=(id:string)=>{
    const s=lookup.get(id);
    return s?.options[0]?.classId==="public-paving" &&
      s.options[0].params?.rise===parkingRise ? s:undefined;
  };
  const cross=foot(graph.crossing), walk=foot(graph.parkingSideWalk);
  if(!cross||!walk||cross===walk) return;
  const connected=new Set([cross.id]);
  for(const out of graph.exits){
    const inside=foot(out.walk),front=foot(out.frontage);
    if(!inside||!front||inside===front||inside===cross||front===cross||
      connected.has(inside.id)||!walkJoin(cross,inside,yaw)||!walkJoin(inside,front,yaw)) return;
    connected.add(inside.id);
  }
  if(!connected.has(walk.id)) return;
  const buildings=new Set<string>(), entrances=new Set<string>();
  for(const home of graph.homes){
    const resident=lookup.get(home.stock), aisle=foot(home.walk);
    if(resident?.options[0]?.classId!=="apartment"||buildings.has(home.stock)||
      !aisle||!connected.has(aisle.id)||!home.doorPaths.length) return;
    buildings.add(home.stock);
    for(const id of home.doorPaths){
      const entry=foot(id);
      if(!entry?.entrySpur||entrances.has(id)||!walkJoin(entry,aisle,yaw)) return;
      entrances.add(id);
    }
  }
  if (slots.some(s=>s.options[0]?.classId==="apartment"&&!buildings.has(s.id))) return;
  return walk;
}


/** District and access roles precede shape. A free patch next to a park,
 * a private house, a public through walk or an unsigned street is not a
 * residential parking site. Obtain the existing shared yard graph first. */
export function sharedYardAccess(lot: Parcel, input: PageInput, slots: readonly Slot[]): SharedYardAccess | undefined {
  const { region, era, landUse, urbanDetail } = lot.context;
  const drive = slots.find(s => s.sharedCourt?.kind === "closed-residential");
  if (region !== "russia" || (era !== undefined && era !== "modern") ||
      (landUse !== undefined && landUse !== "residential" && landUse !== "mixed") ||
      (urbanDetail ?? 1) < 0.70 || lot.width < 37 || lot.depth < 30 ||
      lot.court || lot.recreation || lot.green || lot.village || lot.ribbon ||
      input.signal?.aborted) return;
  const graph=drive?.sharedCourt;
  const p = drive?.options[0]?.params;
  if (!drive?.gate || !graph || p?.layout !== "service-drive" || p.width !== 2 * halfDeck ||
      p.rise !== parkingRise || p.shortCourt !== true || (p.side !== 1 && p.side !== -1) ||
      typeof p.depth !== "number" || typeof p.apron !== "number" || p.depth < 22) return;
  const side=p.side;
  const mouth=offset(drive.at,lot.yaw,0,p.depth/2);
  const receiver=residentialGate(lot,input,lot.at,drive.at,mouth,side);
  // Read back the actual signed native street: road identity alone would
  // accept a lost curb receiver or the wrong side of that street.
  if (!receiver || [graph.receiving,drive.gate].some(g=>
      g.road!==receiver.road||g.side!==receiver.side||g.cut.side!==receiver.cut.side||
      Math.abs(g.cut.station-receiver.cut.station)>1e-5)) return;
  const residentWalk=sharedCourtWalks(slots,drive,lot.yaw);
  if(!residentWalk || residentWalk.width<1.89 || residentWalk.depth<9) return;
  const adjacent=relative(drive.at,lot.yaw,residentWalk.at);
  if(Math.abs(adjacent.x*side+halfDeck+residentWalk.width/2)>1e-5) return;
  const occupied = slots.filter(s => s !== drive && s !== residentWalk);
  const stock = [residentWalk, ...occupied.filter(s => {
    const kind = s.options[0]?.classId;
    // Exact native silhouettes, not dummy section or crown widths.
    return kind === "apartment" || kind === "tree";
  })];
  return { kind:"multi-entry-residential", drive, residentWalk, side,
    depth: p.depth, apron: p.apron, occupied, stock };
}

// SAT on actual world footprints, not their projected page AABBs.
function overlap(a: Quad, b: Quad) {
  return [a,b].every(q => [0,1].every(i => {
    const u=q[i]!, v=q[i+1]!;
    const signed = (p: XZ) => p.x*(v.z-u.z) + p.z*(u.x-v.x);
    const x=a.map(signed), y=b.map(signed);
    return Math.min(...x) < Math.max(...y)-1e-5 && Math.min(...y) < Math.max(...x)-1e-5;
  }));
}

function physicalLot(slot: Slot, lot: Parcel, actual?: Asset): Quad {
  if (!actual) return corners(slot.at, lot.yaw, slot.width, slot.depth);
  const h = actual.anchor ?? { x:0,y:0,z:0 };
  const yaw = lot.yaw + (slot.turn ?? 0) - (actual.frontYaw ?? 0);
  const { min,max,params } = actual;
  const r = actual.classId === "tree" && typeof params.trunkRadius === "number" ? params.trunkRadius : 0;
  if (r > 0) return corners(offset(slot.at,yaw,-h.x,-h.z),yaw,2*r,2*r);
  const at = offset(slot.at,yaw,(min.x+max.x)/2-h.x,(min.z+max.z)/2-h.z);
  return corners(at,yaw,max.x-min.x,max.z-min.z);
}

function samples(q: Quad, step=0.73) {
  const [a,b,c,d]=q;
  if (!a||!b||!c||!d) return [];
  const n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/step));
  const m=Math.max(1,Math.ceil(Math.hypot(a.x-d.x,a.z-d.z)/step));
  const list: XZ[]=[];
  for (let i=0;i<=n;i++) for (let j=0;j<=m;j++) {
    const f=i/n,g=j/m;
    list.push({x:(1-g)*(a.x+(b.x-a.x)*f)+g*(d.x+(c.x-d.x)*f),
      z:(1-g)*(a.z+(b.z-a.z)*f)+g*(d.z+(c.z-d.z)*f)});
  }
  return list;
}

export interface YardParkingPlan {
  readonly drive: Slot;
  readonly paving: Slot;
  readonly feeder: number;
  readonly fence?: { readonly at: XZ; readonly y: number; readonly width: number };
}

/** One specialised motor pocket. Candidate proportions come from the
 * signed yard frame, minimum car sweep, continuous walkway, and an actual
 * terrain/occupancy survey. A different kind needs its own signed access
 * geometry; this function never lays parallel or diagonal stalls blindly. */
export function fitYardParking(lot: Parcel, input: PageInput, terrain: Surface,
  role: SharedYardAccess, native: ReadonlyMap<string,Asset>): YardParkingPlan | undefined {
  const {drive,residentWalk,side,depth,apron}=role;
  const walkStock=native.get(residentWalk.id);
  if (!walkStock || walkStock.providerId !== "base.public-paving" ||
      Math.abs(walkStock.max.y-parkingRise)>1e-3 ||
      Math.abs(walkStock.max.x-walkStock.min.x-residentWalk.width)>1e-3 ||
      !role.stock.every(s=>native.has(s.id))) return;
  const grade=terrain.groundAt(drive.at);
  const page=owner(lot.at), plot=corners(lot.at,lot.yaw,lot.width,lot.depth);
  const solids=role.occupied.map(s=>physicalLot(s,lot,native.get(s.id)));
  const foot=physicalLot(residentWalk,lot,walkStock);
  const excluded=["industrial","service"] as const;
  const w=(x:number,z:number)=>offset(drive.at,lot.yaw,side*x,z);
  const q=(x:number,z:number,yaw:number,width:number,length:number)=>corners(w(x,z),lot.yaw+side*yaw,width,length);
  const far=-halfDeck-residentWalk.width;
  const back=-depth/2, head=back+depthOfHead/2;
  const suitable=(p:XZ)=>{
    const address=owner(p);
    if (address.x!==page.x||address.z!==page.z||!pointInPolygon(p,plot) ||
        terrain.waterAt(p)!==undefined||terrain.wetDistance(p)<2||Math.abs(terrain.groundAt(p)-grade)>0.021 ||
        Math.abs(terrain.urbanLiftAt?.(p)??0)>1e-4||(terrain.urbanReliefAt?.(p)??0)>1e-4) return false;
    const local=input.contextAt(p);
    return local.region==="russia" && (local.era===undefined||local.era==="modern") &&
      (local.density??lot.density)>=0.61 && (local.urbanDetail??1)>=0.70 &&
      local.landUse!=="industrial"&&local.landUse!=="service";
  };
  const admissible=(shape:Quad,sampling=false)=> !solids.some(a=>overlap(a,shape)) &&
    !input.protectedLand?.(shape)&&!input.landUseOverlap?.(shape,excluded)&&
    (sampling?samples(shape):shape).every(suitable);
  const tongueFits=(shape:Quad)=>admissible(shape,true)&&!overlap(foot,shape);
  const occupied=(dx:number,dz:number,axis:number)=>{
    const t=parkingTurn(axis,0,bodyCentre);
    return q(dx+t.x,dz+t.z,axis,2*halfBody,front-rear);
  };
  // Small deterministic search over useful proportions. The first family
  // leaves a full 2.95m link after the ramp; only shorten if a real site
  // cannot support it. Stable local tie-breaks never consume the city RNG.
  const jitter=dice(input.map.seed,lot.id+parkingSuffix+":choice");
  const fallbacks=jitter<.5?[-0.48,0,0.20]:[0,-0.48,0.20];
  for (const feeder of [2.95,2.58,2.18]) for (const target of [-0.25,...fallbacks]) {
    const gate=head+target, opening=gate+throatBackset;
    const slotEnd=far-parkingSpan(feeder)+bayLength/2;
    const shape=parkingOutline(feeder).map(poly=>poly.map(p=>w(far-p.x,gate+p.z)));
    if (!shape.every(tongueFits)) continue;
    const table=q((far-halfDeck)/2,opening,0,residentWalk.width,parkingThroat);
    // The crossing preserves the same raised longitudinal course. Both
    // gate extents must stay on the existing strip, not a stair or drive.
    if (!admissible(table,true)||!table.every(p=>pointInPolygon(p,foot)||foot.some(a=>Math.hypot(p.x-a.x,p.z-a.z)<1e-5))) {
      // Edges are exactly shared, so apply an inward numerical probe only.
      const inset=q((far-halfDeck)/2,opening,0,residentWalk.width-2e-4,parkingThroat-2e-4);
      if (!admissible(table,true)||!inset.every(p=>pointInPolygon(p,foot))) continue;
    }
    for (const start of [0.64,0.86]) {
      const turnStart=gate+radius;
      let last: number[]=[];
      const safe=(x:number,z:number,a:number)=>{
        const body=occupied(x,z,a);
        if (!admissible(body)) return false;
        const y: number[]=[];
        for (const f of [0,axle]) for (const h of [-track,track]) {
          const t=parkingTurn(a,h,f), px=x+t.x,pz=z+t.z;
          let top: number|undefined;
          if (px>=-halfDeck-1e-6) {
            if (serviceAsphaltAt(px*side,pz,depth,apron,side)) top=parkingRise;
          } else if (px>=far-1e-6) {
            if (Math.abs(pz-opening)<=parkingThroat/2 && pointInPolygon(w(px,pz),foot)) top=parkingRise;
          } else top=parkingTop(feeder,far-px,pz-gate);
          if (top===undefined) return false;
          y.push(top);
        }
        if (last.length && y.some((v,i)=>Math.abs(v-last[i]!)>0.035)) return false;
        last=y;
        return true;
      };
      let clear=true;
      const arrival=5.4;
      for (let i=0;i<=36&&clear;i++) {
        const t=i/36;
        clear=safe(start*t*t*(3-2*t),turnStart+arrival*(1-t),
          Math.atan2(start*6*t*(1-t)/arrival,-1));
      }
      for (let i=1;i<=54&&clear;i++) {
        const t=Math.PI/2*i/54,x=start-radius+radius*Math.cos(t),z=turnStart-radius*Math.sin(t);
        clear=!(x<-halfDeck&&x>far&&Math.sin(t)<0.88) && safe(x,z,-Math.PI+t);
      }
      const end=slotEnd+bodyCentre, from=start-radius, stations=Math.ceil((from-end)/0.14);
      for (let i=1;i<=stations&&clear;i++) clear=safe(from+(end-from)*i/stations,gate,-Math.PI/2);
      if (!clear) continue;
      const span=parkingSpan(feeder);
      const paving:Slot={
        id:lot.id+parkingSuffix,at:w(far-span/2,gate+parkingBounds.midpoint),
        width:span,depth:parkingBounds.depth,y:grade,tightCrop:true,
        options:[{classId:"public-paving",params:{layout:parkingLayout,feeder,side}}],
      };
      const route:Slot={...drive,options:[{...drive.options[0]!,
        params:{...drive.options[0]!.params,parkingOpening:opening}}]};
      // See-through mesh is optional, small and NEVER crosses the table
      // or a household branch. Its feet need the same legal dry turf.
      const fenceZ=gate+bayWidth/2+0.72, fenceAt=w(slotEnd-0.35,fenceZ);
      const fenceShape=corners(fenceAt,lot.yaw,3.28,0.14);
      const fence=dice(input.map.seed,lot.id+parkingSuffix+":edge")<0.56 &&
        admissible(fenceShape,true) && !shape.some(a=>overlap(a,fenceShape)) && !overlap(foot,fenceShape)
        ? {at:fenceAt,y:grade,width:3.28} : undefined;
      return {drive:route,paving,feeder,...(fence?{fence}:{})};
    }
  }
  return undefined;
}

export function parkingNativeFits(plan:YardParkingPlan, drive:Asset, paving:Asset) {
  return parkingStockFits(paving,plan.feeder) && drive.providerId==="base.public-paving" &&
    drive.params.parkingOpening===plan.drive.options[0]?.params?.parkingOpening &&
    Math.abs(drive.max.x-drive.min.x-plan.drive.width)<1e-3 &&
    Math.abs(drive.max.z-drive.min.z-plan.drive.depth)<1e-3 &&
    drive.meshes.some(m=>m.material==="service-lane") && drive.meshes.some(m=>m.material==="service-bay");
}
