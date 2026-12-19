import {strict as assert} from "node:assert";
import {it} from "vitest";
import {LIMITS, openVectorGeneration, owner, type Instance, type Lod,
  type Page, type VectorMap, type XZ} from "@scenurgy/generation-pack";
import {readPacket,packetBytes} from "../../../apps/client/generation/packet";
import {SurfaceGrid,pitch} from "../../../apps/client/games/drive/surface";
import {address,offset,relative} from "../../../asset-packs/generation/urban/metric";

const plot=(x:number,z:number,dir:string,no:number)=>address("~auto:0:0:region","parcel",x,z,dir,no);
const city=(seed:number,region:"russia"|"american"="russia"):VectorMap=>({version:1,mode:"exterior",seed,features:[],
  context:{region,era:"modern",density:.71,cost:.42,warmth:.46,urbanDetail:.88}});
const cases=[
 {seed:138,page:{x:-1,z:0},id:plot(-2,0,"e",0),role:"clinic" as const},
 {seed:194,page:{x:-1,z:0},id:plot(-2,0,"e",1),role:"community" as const},
] as const;
const institution=(i:Instance)=>i.classId==="commercial"&&
  (i.params?.purpose==="clinic"||i.params?.purpose==="community");
const roads=(rows:readonly Instance[])=>rows.filter(q=>["road","junction","rail","tram"].includes(q.classId));

function geometry(rows:readonly Instance[],i:Instance,page:Page,role:"clinic"|"community"){
  assert.equal(i.providerId,"buildings.commercial");
  assert.equal(i.params?.purpose,role);
  assert.equal(i.params?.groundUse,"lobby");
  assert.equal(i.params?.signScript,"cyrillic");
  assert.deepEqual(owner(i.at),page);
  const prefix=i.id+":institution:";
  const kit=rows.filter(r=>r.id.startsWith(prefix));
  const floors=kit.filter(r=>r.classId==="public-paving");
  const by=(role:string)=>kit.find(item=>item.id===prefix+role);
  const foundation=by("foundation"),border=by("sidewalk");
  assert(foundation&&border, "the old lobby receives a real destination approach, not just a sign");
  const mouth=role==="clinic"?by("arrival-walk"):by("meeting-apron");
  assert(mouth);
  if(role==="clinic"){
    assert(by("waiting-roof")?.classId==="shelter"&&by("clinic-seat")?.classId==="bench"&&by("cycle-rack")?.classId==="cycle-rack");
    assert(!by("event-board"));
  }else{
    assert(by("meeting-seat--1")?.classId==="bench"&&by("meeting-seat-1")?.classId==="bench");
    assert(by("event-board")&&!by("waiting-roof"));
  }
  const k=offset(i.at,i.yaw,0,24);
  const min={x:pitch*Math.floor((Math.min(i.at.x,k.x)-9)/pitch),
    z:pitch*Math.floor((Math.min(i.at.z,k.z)-9)/pitch)};
  const bounds={min,max:{x:min.x+8*pitch,z:min.z+8*pitch}};
  const surface=new SurfaceGrid(bounds);
  const accept=[...floors,...roads(rows)];
  for(const item of accept)for(const m of item.meshes)Array.from(surface.add(item,m));
  const kerb=relative(i.at,i.yaw,border.at).z+Number(border.params?.depth)/2;
  const bank=relative(i.at,i.yaw,mouth.at).z-Number(mouth.params?.depth)/2;
  let sampled=0;
  for(let z=bank-.10;z<=kerb+.16;z+=.065)for(const dx of [-.53,0,.53]){
    const p=offset(i.at,i.yaw,dx,z),hit=surface.sample(p.x,p.z,i.at.y);
    assert(hit?.kind==="walk"&&Math.abs(hit.y-i.at.y)<.045,"measured arrival must reach the actual raised public walk");
    sampled++;
  }
  assert(sampled>120);
  return {at:i.at,yaw:i.yaw,role,kit:kit.map(r=>[r.id,r.at,r.yaw]),kerb,sampled};
}

for(const site of cases)it("fits a stable "+site.role+" into an automatically served ward on seed "+site.seed,async()=>{
  const session=openVectorGeneration(city(site.seed));
  let known:ReturnType<typeof geometry>|undefined;
  for(const lod of [2,1,0] as const satisfies readonly Lod[]){
    const page=site.page,p=await session.page({page,lod});
    assert.deepEqual(p.issues,[]);
    const i=p.instances.find(q=>q.id===site.id);
    assert(i&&institution(i));
    const now=geometry(p.instances,i,page,site.role);
    if(known)assert.deepEqual(now,known);
    known=now;
    const stamp={page,lod,epoch:1,revision:1};
    assert(packetBytes(readPacket({stamp,result:p,elapsedMs:0},stamp))<LIMITS.pageBytes);
  }
},120_000);

it("uses only one neighbouring lobby and honours an authored quiet stripe",async()=>{
  const f=cases[1],source=city(f.seed),page=f.page,lod=1;
  const one=await openVectorGeneration(source).page({page,lod});
  const winner=one.instances.find(i=>i.id===f.id),id=plot(-2,0,"e",2);
  assert(winner&&institution(winner));
  const loser=one.instances.find(i=>i.id===id);
  assert(!loser||!institution(loser),"two adjacent lobby addresses duplicated the same ward service");
  const stroke:readonly XZ[]=[offset(winner.at,winner.yaw,-.32,-2),offset(winner.at,winner.yaw,.32,-2),
    offset(winner.at,winner.yaw,.32,2),offset(winner.at,winner.yaw,-.32,2)];
  const saved:VectorMap={...source,features:[{id:"Leave-signed-civic-room-empty",kind:"area",role:"context",
    priority:31,context:{centrality:0},points:stroke}]};
  const other=await openVectorGeneration(saved).page({page,lod});
  assert.deepEqual(other.issues,[]);
  assert(!other.instances.some(i=>i.id===f.id&&institution(i)));
  // Context paint can change street materials on its own. Assert the
  // signed graph stations here; a same-drawing native A/B tests byte identity.
  const stations=(rows:readonly Instance[])=>roads(rows).map(i=>[i.id,i.at,i.yaw]);
  assert.deepEqual(stations(other.instances),stations(one.instances));
  const am=await openVectorGeneration(city(f.seed,"american")).page({page,lod});
  assert.deepEqual(am.issues,[]);
  assert(!am.instances.some(i=>i.id.includes(":institution:")&&i.context?.region==="russia"));
},120_000);
