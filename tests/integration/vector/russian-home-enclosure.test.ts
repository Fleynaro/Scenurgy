import { strict as check } from "node:assert";
import { it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type Lod, type Page, type VectorMap,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

const role = (x:number,z:number,side:string,station:number) =>
  address("~auto:0:0:region","parcel",x,z,side,station);
const cases=[
  {seed:138,page:{x:1,z:0},road:{x:1,z:1},core:{x:0,z:0},id:role(0,1,"n",2),width:23,depth:31,walk:{x:83.626,z:112.760}},
  {seed:176,page:{x:-2,z:0},road:{x:-2,z:0},core:{x:-1,z:0},id:role(-3,0,"n",1),width:37,depth:35,walk:{x:-111.826,z:56.987}},
] as const;

type Foot=readonly [number,number,number];

/** @param row - Actual native fence course. @returns Its frozen local survey measurement. */
function feet(row:Instance):Foot[]{
  const raw:unknown=JSON.parse(String(row.params?.survey));
  check.ok(Array.isArray(raw));
  return raw.map(p=>{
    check.ok(Array.isArray(p)&&p.length===3&&p.every(v=>typeof v==="number"));
    return [Number(p[0]),Number(p[1]),Number(p[2])];
  });
}

/** @param rows - Native new courses for only one detached lot.
 * @param page - Signed parent owner. @param width - True buildable lot width, not the apron.
 * @param depth - True owned rear edge. @returns Indexed triangles used by the continuous fence.
 */
function enclosure(rows:readonly Instance[],page:Page,width:number,depth:number){
  check.ok(rows.length>=7&&rows.length<=13);
  let previous:Foot|undefined;
  let start:Foot|undefined;
  let triangles=0;
  const faces=[false,false,false];
  for(const [i,row] of rows.entries()){
    const p=feet(row),a=p[0],b=p.at(-1);
    check.ok(a&&b);
    start??=a;
    check.deepEqual(owner(row.at),page);
    check.equal(row.providerId,"streetscape.fence");
    check.ok(p.every(q=>q[0]===a[0])||p.every(q=>q[2]===a[2]),
      "Corners are distinct runs; an L-shaped native proxy would block the yard.");
    if(previous){
      check.deepEqual(previous,a);
      check.ok(row.meshes.every(m=>!m.surfaces?.some(s=>s.part.startsWith("pier.0."))));
    }
    check.ok(row.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("pier."+String(p.length-1)+"."))));
    for(const mesh of row.meshes){
      triangles+=mesh.indices.length/3;
      for(const ix of mesh.indices){
        const x=Number(mesh.positions[3*Number(ix)]),z=Number(mesh.positions[3*Number(ix)+2]);
        check.ok(Math.abs(x)<width/2&&Math.abs(z)<depth/2);
        if(z>depth/2-.9)check.ok(Math.abs(x)>1.13,"Pickets or piers narrow the signed foot gate.");
      }
    }
    if(a[0]===b[0]&&a[0]<-width/2+.65)faces[0]=true;
    if(a[0]===b[0]&&a[0]>width/2-.65)faces[1]=true;
    if(a[2]===b[2]&&a[2]<-depth/2+.65)faces[2]=true;
    check.ok(i||row.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("pier.0."))));
    previous=b;
  }
  check.ok(previous&&start&&start[0]<-1.3&&previous[0]>1.3);
  check.deepEqual(faces,[true,true,true]);
  check.ok(triangles>350&&triangles<25_000,"Native finite mesh budget");
  return triangles;
}

/** @param rows - Both native packet owners, no idealized kerb.
 * @param pad - Actual original private front tiles. @param page - Requested home page.
 * @param road - Where the receiving walk is projected. @returns Physical contact count.
 */
function join(rows:readonly Instance[],pad:Instance,page:Page,road:Page) {
  const a=pageBounds(page),b=pageBounds(road);
  const min={x:Math.min(a.min.x,b.min.x),z:Math.min(a.min.z,b.min.z)};
  const side=Math.max(a.max.x-min.x,b.max.x-min.x,a.max.z-min.z,b.max.z-min.z);
  const bounds={min,max:{x:min.x+side,z:min.z+side}};
  const grid=new SurfaceGrid(bounds),receiving=new SurfaceGrid(bounds);
  for(const item of rows)for(const m of item.meshes){
    if(item.id===pad.id&&m.material==="paving")Array.from(grid.add(item,m));
    if(item.classId==="road"||item.classId==="junction"){
      Array.from(grid.add(item,m));Array.from(receiving.add(item,m));
    }
  }
  const end=Number(pad.params?.depth)/2;
  const start=end-Number(pad.params?.apron)-Number(pad.params?.garden);
  let stations=0;
  for(const x of [-.53,0,.53]){
    for(let z=start+.27;z<end+.2;z+=.18){
      const q=offset(pad.at,pad.yaw,x,z),support=grid.sample(q.x,q.z,5.23);
      check.ok(support?.kind==="walk"&&Math.abs(support.y-5.23)<.022,
        "Home walk misses native support at "+JSON.stringify(q));
      stations++;
    }
    const bank=offset(pad.at,pad.yaw,x,end+.18);
    check.equal(receiving.sample(bank.x,bank.z,5.23)?.kind,"walk");
  }
  check.ok(stations>140);
  return stations;
}

for(const site of cases)it("encloses an ordinary walk-only private home without enclosing its shared district "+site.seed,async()=>{
  const map=russiaWorldExamples.find(e=>e.map.seed===site.seed&&e.map.features.length===0)?.map;
  check.ok(map);
  const session=openVectorGeneration(map);
  const tier: Lod=1;
  const home=await session.page({page:site.page,lod:tier});
  check.deepEqual(home.issues,[]);
  const rows=home.instances.filter(i=>i.id.startsWith(site.id+":yard-enclosure:"))
    .sort((a,b)=>Number(a.id.slice(a.id.lastIndexOf(":")+1))-Number(b.id.slice(b.id.lastIndexOf(":")+1)));
  const body=home.instances.find(i=>i.id===site.id),pad=home.instances.find(i=>i.id===site.id+":paving");
  check.ok(body?.classId==="house"&&pad?.params?.layout==="garden-home"&&pad.params.drive===0);
  check.ok(home.instances.some(i=>i.id===site.id+":dining"));
  check.ok(!home.instances.some(i=>i.id===site.id+":front-east"||i.id===site.id+":front-west"));
  const triangles=enclosure(rows,site.page,site.width,site.depth);
  const stamp={page:site.page,lod:tier,revision:1,epoch:1};
  const charge=packetBytes(readPacket({stamp,result:home,elapsedMs:0},stamp));
  check.ok(charge<=LIMITS.pageBytes-128*1024);
  const across=site.page.x!==site.road.x||site.page.z!==site.road.z;
  const road=across?await session.page({page:site.road,lod:tier}):home;
  if(across){
    check.deepEqual(road.issues,[]);
    check.ok(home.dependencies.some(p=>p.x===site.road.x&&p.z===site.road.z));
    check.ok(!road.instances.some(i=>i.id.startsWith(site.id+":yard-enclosure:")));
  }
  const stations=join(across?[...home.instances,...road.instances]:home.instances,pad,site.page,site.road);

  const publicCourt=await session.page({page:site.core,lod:tier});
  const walk=publicCourt.instances.find(i=>i.id.endsWith(":panel-court:walk")&&Math.hypot(i.at.x-site.walk.x,i.at.z-site.walk.z)<.012);
  check.ok(walk&&walk.params?.width===2.75);
  const civicPrefix=walk.id.slice(0,-4);
  const shared=publicCourt.instances.filter(i=>i.id.startsWith(civicPrefix));
  check.equal(shared.filter(i=>i.classId==="apartment").length,2);
  check.ok(!shared.some(i=>i.classId==="fence"));
  if(site.seed===176){
    const restricted=role(-3,1,"w",2);
    const garage=home.instances.find(i=>i.id===restricted);
    const original=home.instances.find(i=>i.id===restricted+":paving");
    check.ok(original);
    check.ok(garage?.params?.annex==="garage"&&Math.abs(Number(original.params?.drive)+7.825)<.0005);
    // Compare to the 21 m private lot; the public slab is wider by design.
    let west=Infinity;
    for(const mesh of garage.meshes)for(const k of mesh.indices){
      const j=3*Number(k);
      const point=offset(garage.at,garage.yaw,Number(mesh.positions[j]),Number(mesh.positions[j+2]));
      west=Math.min(west,relative(original.at,original.yaw,point).x);
    }
    check.ok(west+10.5<1.2);
    check.ok(!home.instances.some(i=>i.id.startsWith(restricted+":yard-enclosure:")));
  }
  console.log("YARD_GEOMETRY",site.seed,{triangles,parts:rows.length,stations,charge});
},35_000);

it("leaves original frontage stock when an editor area vetoes part of its proposed rear fence",async()=>{
  const site=cases[1], original=russiaWorldExamples.find(e=>e.map.seed===site.seed&&e.map.features.length===0)?.map;
  check.ok(original);
  const at={x:-238.283,z:41.460},yaw=-.058;
  const patch:VectorMap={...original,features:[{
    id:"Keep-original-rear",kind:"area",role:"context",priority:11,context:{urbanDetail:0},
    points:[offset(at,yaw,-1,-17.10),offset(at,yaw,1,-17.10),offset(at,yaw,1,-16.80),offset(at,yaw,-1,-16.80)],
  }]};
  const r=await openVectorGeneration(patch).page({page:site.page,lod:1});
  check.deepEqual(r.issues,[]);
  check.ok(r.instances.some(i=>i.id===site.id&&i.classId==="house"));
  check.ok(r.instances.some(i=>i.id===site.id+":paving"&&i.params?.layout==="garden-home"));
  check.equal(r.instances.filter(i=>i.id===site.id+":front-east"||i.id===site.id+":front-west").length,2);
  check.ok(!r.instances.some(i=>i.id.startsWith(site.id+":yard-enclosure:")));
},17000);
