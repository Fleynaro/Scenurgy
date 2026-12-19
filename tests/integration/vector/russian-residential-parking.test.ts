import { legacyCourtFeatures } from "./estate-court-fixture";
import { strict as check } from "node:assert";
import { it } from "vitest";
import { createResolver, openVectorGeneration, pageBounds, type Instance, type Page, type Resolve, type VectorMap } from "@scenurgy/generation-pack";
import { caveReservations, surfaceFor } from "@scenurgy/generation-pack/terrain";
import { buildUrban, frontages, publicWay, routeProviders, streets } from "@scenurgy/generation-pack/urban";
import { obstacles } from "../../../apps/client/games/drive/obstacles";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- compare exact native leases and physical ground.
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { address, corners, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { residentialBlock } from "../../../asset-packs/generation/urban/residential-block";
import { sharedYardAccess } from "../../../asset-packs/generation/urban/yard-parking";
import { bayLength, bayWidth, parkingRamp, parkingThroat, parkingLayout, throatBackset } from "../../../asset-packs/generation/urban/yard-parking-paving";

const page = {x:0,z:-2};
const key = address("~auto:0:0:region","parcel",1,-1,"s",1)+":inward-block:";
const map: VectorMap = {version:1,mode:"exterior",seed:162,features:legacyCourtFeatures(162),
  context:{region:"russia",era:"modern",density:.71,cost:.42,urbanDetail:.85,warmth:.46}};
const slot=(rows:readonly Instance[],name:string)=>rows.find(i=>i.id===key+name);
const park=(rows:readonly Instance[])=>slot(rows,"parking");
const use=(rows:readonly Instance[],classes:readonly string[])=>rows.filter(i=>classes.includes(i.classId));
const publicRoads=(rows:readonly Instance[])=>use(rows,["road","junction"]).map(i=>[i.id,i.at,i.yaw,i.params,
  i.meshes.map(m=>[m.material,m.positions,m.indices])]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
const legacyFoot=(rows:readonly Instance[])=>rows.filter(i=>i.id.startsWith(key)&&
  /(cross|walk|spur|pocket)(-|[0-9:.])?/.test(i.id.slice(key.length))).sort((a,b)=>a.id.localeCompare(b.id));

function wheels(rows:readonly Instance[],loc:Page){
  const pocket=park(rows), drive=slot(rows,"drive"), walk=slot(rows,"walk-1");
  check(pocket&&drive&&walk,"Missing the intact drive, raised footway or empty parking pocket.");
  check.equal(pocket.params?.layout,parkingLayout);
  check.equal(drive.params?.width,5.6);
  check.equal(walk.params?.width,1.9);
  const grid=new SurfaceGrid(pageBounds(loc));
  for(const i of [pocket,drive,walk])for(const m of i.meshes)Array.from(grid.add(i,m));
  const cache=new WeakMap();
  const blocks=rows.flatMap(i=>Array.from(obstacles(i,cache))).filter(i=>i&&i.yMax>5.08&&i.yMin<7.10);
  const m=drive.params!, opening=Number(m.parkingOpening), gate=opening-throatBackset;
  check.equal(Number(m.side),1);
  const zStart=gate+4.29;
  const at:[number,number][]=[];
  let max=0, driveCount=0, walkCount=0, bayCount=0;
  let last: (number|undefined)[]=[];
  const frame=(x:number,z:number)=>offset(drive.at,drive.yaw,x,z);
  const perWheel=(x:number,z:number,angle:number)=>{
    let i=0;
    for(const d of [0,2.424])for(const w of [-.68742,.68742]){
      const v=offset({x,z},angle,w,d),p=frame(v.x,v.z),top=grid.sample(p.x,p.z,5.23);
      check(top,JSON.stringify({x:v.x,z:v.z,p}));
      check(top.kind==="walk"||top.kind==="road");
      if(v.x>=-2.8)driveCount++;
      else if(v.x>=-4.7){walkCount++;check(Math.abs(top.y-5.23)<.015);}
      else bayCount++;
      if(last[i]!==undefined)max=Math.max(max,Math.abs(top.y-last[i]!));
      last[i++]=top.y;
      check(!blocks.some(b=>{
        if(!b)return false;
        const l=relative(b,b.yaw,p);
        return Math.abs(l.x)<b.halfWidth+0.04&&Math.abs(l.z)<b.halfLength+0.04;
      }),"Wheel enters an actual rigid asset.");
      at.push([v.x,v.z]);
    }
  };
  for(let i=0;i<=36;i++) {
    const t=i/36;
    perWheel(.64*t*t*(3-2*t),zStart+5.4*(1-t),Math.atan2(.64*6*t*(1-t)/5.4,-1));
  }
  for(let i=1;i<=54;i++){
    const t=Math.PI/2*i/54;
    perWheel(.64-4.29+4.29*Math.cos(t),zStart-4.29*Math.sin(t),-Math.PI+t);
  }
  const end=-4.7-parkingRamp-Number(pocket.params?.feeder)-bayLength/2+1.0155;
  const straight=Math.ceil((.64-4.29-end)/.14);
  for(let i=1;i<=straight;i++)perWheel(.64-4.29+(end-.64+4.29)*i/straight,gate,-Math.PI/2);
  check(at.length>=560);
  check(driveCount>=280&&walkCount>=48&&bayCount>=210);
  check(max<.031,JSON.stringify({driveCount,walkCount,bayCount,max}));
  for(const s of [.18,.48,.86])for(let z=opening-1.76;z<=opening+1.76;z+=.12) {
    const p=frame(-2.8-1.9*s,z), bearing=grid.sample(p.x,p.z,5.23);
    check.equal(bearing?.kind,"walk");
    check(Math.abs(Number(bearing?.y)-5.23)<.005);
  }
  const centre=frame(end-1.0155,gate);
  check(Math.hypot(centre.x-77.06226947,centre.z+165.37034082)<0.30,
    JSON.stringify({centre,street:drive.at}));
  const named=pocket.meshes.find(m=>m.part==="parking-stall");
  check(named);
  const a=[...named.positions];
  const xs=a.filter((_,i)=>i%3===0), zs=a.filter((_,i)=>i%3===2);
  check(Math.abs(Math.max(...xs)-Math.min(...xs)-bayLength)<.002);
  check(Math.abs(Math.max(...zs)-Math.min(...zs)-bayWidth)<.002);
  check(opening-parkingThroat/2>-Number(m.depth)/2);
  const fence=slot(rows,"parking:mesh-edge");
  if(fence){
    check.equal(fence.classId,"fence");
    check.equal(fence.params?.layout,"welded-parking-edge");
    check(fence.meshes[0]!.positions.length>81);
    const shape=corners(fence.at,fence.yaw,Number(fence.params?.width),.14);
    check(shape.every(p=>{
      const q=relative(centre,drive.yaw,p);
      return Math.abs(q.z)>bayWidth/2+.5;
    }));
  }
  return {at:at.length,driveCount,walkCount,bayCount,max};
}

it("materializes the true arrow pocket and all native wheels preserve the signed raised resident route",async()=>{
  const world=openVectorGeneration(map);
  const result=await world.page({page,lod:1});
  check.deepEqual(result.issues,[]);
  check.equal(result.instances.filter(i=>i.id===key+"parking").length,1);
  check.equal(legacyFoot(result.instances).filter(i=>i.id.startsWith(key+"spur")).length,4);
  check(slot(result.instances,"pocket:play-surface"));
  check(!result.instances.some(i=>i.id.startsWith(key)&&["automobile","vehicle","animal"].includes(i.classId)));
  const proof=wheels(result.instances,page);
  console.log("NATIVE_PARKING_CONTACT",JSON.stringify(proof));
},25_000);

it("leaves the exact street and shared resident routes unchanged if the parking asset rejects",async()=>{
  const {prepared,issues}=prepareMap(map);
  check(prepared);check.deepEqual(issues,[]);
  const inputMap=prepared.forPage(page),ground=surfaceFor(inputMap);
  const actual=createResolver(routeProviders);
  let rejected=0;
  const resolve:Resolve=async r=>{
    if(r.id!==key+"parking")return actual(r);
    rejected++;
    return {issue:{code:"unsupported",source:r.id,message:"test-only unavailable parking surface"}};
  };
  const old=await buildUrban({map:inputMap,page,bounds:pageBounds(page),lod:1,contextAt:prepared.contextAt,
    resolve,reservations:caveReservations(inputMap,ground),
    ...(prepared.landUseOverlap&&{landUseOverlap:prepared.landUseOverlap})},ground);
  const current=(await openVectorGeneration(map).page({page,lod:1})).instances;
  check.equal(rejected,1);
  check.deepEqual(old.issues,[]);
  check(!park(old.instances)&&!slot(old.instances,"parking:mesh-edge"));
  check.equal(slot(old.instances,"drive")?.params?.parkingOpening,undefined);
  check.deepEqual(publicRoads(old.instances),publicRoads(current));
  check.deepEqual(legacyFoot(old.instances),legacyFoot(current));
},25_000);

it("has one stable owner in either page order and does not assign parking to a separately authored quiet area",async()=>{
  const neighbor={x:0,z:-1};
  const exchange=async (pages:Page[])=>{
    const world=openVectorGeneration(map);
    const all:Instance[]=[];
    for(const p of pages)all.push(...(await world.page({page:p,lod:1})).instances);
    return all.filter(i=>i.id===key+"parking"||i.id===key+"parking:mesh-edge");
  };
  const x=await exchange([page,neighbor]),y=await exchange([neighbor,page]);
  check.equal(x.filter(i=>i.id===key+"parking").length,1);
  check.deepEqual(x,y);
  const district:VectorMap={...map,features:[{id:"Quiet-park",kind:"area",role:"context",priority:11,context:{urbanDetail:0},
    points:[{x:70,z:-172},{x:83,z:-172},{x:83,z:-158},{x:70,z:-158}]}]};
  const calm=await openVectorGeneration(district).page({page,lod:1});
  check.deepEqual(calm.issues,[]);
  check(!park(calm.instances),"No automatic parking may take the same green land with another authored use.");
},30_000);

it("derives parking permission from admitted households, actual curb contact and connected walking courses",()=>{
  const {prepared,issues}=prepareMap(map);
  check(prepared);check.deepEqual(issues,[]);
  const local=prepared.forPage(page),surface=surfaceFor(local);
  const input={page,map:local,bounds:pageBounds(page),lod:1 as const,contextAt:prepared.contextAt,
    reservations:caveReservations(local,surface),resolve:createResolver(routeProviders)};
  const streetsPlan=streets(input,surface);
  const layout=publicWay(streetsPlan,input,surface).layout;
  const parcel=frontages(streetsPlan,layout,surface).find(p=>p.id+":inward-block:"===key);
  check(parcel?.driveFront);
  const yard=residentialBlock(parcel,layout,0.23,(s,option)=>({
    ...option,id:s.id,lod:1,seed:map.seed,context:layout.contextAt(s.at),
  }),surface);
  check(yard);
  const ready=sharedYardAccess(parcel,layout,yard);
  check(ready?.drive.sharedCourt);
  const graph=ready.drive.sharedCourt;
  const lost=graph.homes[0]!;
  const amputatedGraph={...graph,homes:graph.homes.slice(1)};
  const disconnected=yard.map(s=>s===ready.drive?{...s,sharedCourt:amputatedGraph}:s);
  check(!sharedYardAccess(parcel,layout,disconnected),"Present but unassigned household.");
  const twoHomes=disconnected.filter(s=>s.id!==lost.stock&&!lost.doorPaths.includes(s.id));
  check(sharedYardAccess(parcel,layout,twoHomes),
    "Two independent inhabited blocks and their connected, physically unchanged paths suffice.");
  const spur=graph.homes[1]!.doorPaths[0]!;
  check(!sharedYardAccess(parcel,layout,yard.filter(s=>s.id!==spur)),"A missing door spur cannot be inferred.");
  const moved=yard.map(s=>s.id===graph.parkingSideWalk?{...s,at:offset(s.at,parcel.yaw,0,0.45)}:s);
  check(!sharedYardAccess(parcel,layout,moved),"A good ID does not heal a physical walking gap.");
  const wrongBank={...parcel,driveFront:{...parcel.driveFront,at:{
    ...parcel.driveFront.at,...offset(parcel.driveFront.at,parcel.driveFront.yaw,.44,0),
  }}};
  check(!sharedYardAccess(wrongBank,layout,yard),"A known road ID alone is not a valid carriageway receiver.");
});
