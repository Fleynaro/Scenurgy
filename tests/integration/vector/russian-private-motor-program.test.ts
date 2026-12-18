import { strict as assert } from "node:assert";
import { it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Context, type Instance, type Lod,
  type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";
import { motorYardWork } from "../../../asset-packs/generation/urban/private-motor-program";
import { halfDrive } from "../../../asset-packs/generation/urban/yard";

const parcel=(x:number,z:number,side:string,n:number)=>address("~auto:0:0:region","parcel",x,z,side,n);
const mapOf=(seed:number,control:Context={}):VectorMap=>({version:1,mode:"exterior",seed,features:[],
  context:{region:"russia",era:"modern",density:.71,cost:.42,warmth:.46,urbanDetail:.88,...control}});
const pair=[parcel(-4,0,"e",0),parcel(-4,0,"e",1)] as const;
const seedA={x:-2,z:1};
const programme=(items:readonly Instance[],id:string)=>items.filter(i=>i.id.startsWith(id+motorYardWork));
const near=(a:number,b:number)=>Math.abs(a-b)<1e-6;

function checkWalk(items:readonly Instance[],id:string,page:Page,variant:string){
  const apron=items.find(i=>i.id===id+":paving"), f=items.find(i=>i.id===id+":yard-enclosure:0");
  assert(apron?.params&&typeof apron.params.rise==="number"&&typeof apron.params.drive==="number"&&f);
  const drive=apron.params.drive,rise=apron.params.rise;
  assert(drive!==0);
  const own=programme(items,id);
  assert(own.length===7&&own.every(i=>i.id.startsWith(id+motorYardWork+variant+":")));
  const symbol=(s:string)=>own.find(o=>o.id.endsWith(":"+s));
  const pieces=[symbol("front-branch"),symbol("side-walk"),symbol("rear-bend"),symbol("landing")];
  assert(pieces.every(o=>o?.providerId==="base.public-paving"));
  const bb=pageBounds(page);
  const grid=new SurfaceGrid(bb);
  for(const part of [apron,...pieces])for(const m of part!.meshes)Array.from(grid.add(part!,m));
  // Cross every exact join, with probes both sides of the walk centre.
  const centres=pieces.map(i=>relative(apron.at,apron.yaw,i!.at));
  const front=centres[0]!,stem=centres[1]!,bend=centres[2]!,end=centres[3]!;
  const zEnd=end.z+Number(pieces[3]!.params?.depth)/2-.52;
  const line=[{x:0,z:front.z},{x:stem.x,z:front.z},{x:stem.x,z:bend.z},
    {x:end.x,z:bend.z},{x:end.x,z:zEnd}];
  const top=apron.at.y+rise;
  let stations=0;
  for(let n=1;n<line.length;n++){
    const a=line[n-1]!,b=line[n]!,length=Math.hypot(a.x-b.x,a.z-b.z);
    assert(length>.1);
    const steps=Math.ceil(length/.22);
    for(let k=0;k<=steps;k++)for(const side of [-.45,0,.45]){
      const x=a.x+(b.x-a.x)*k/steps+(near(a.x,b.x)?side:0),
        z=a.z+(b.z-a.z)*k/steps+(near(a.z,b.z)?side:0);
      const p=offset(apron.at,apron.yaw,x,z);
      const hit=grid.sample(p.x,p.z,top+.02);
      assert(hit&&Math.abs(hit.y-top)<.035,"no air gap or curb across the accessible switchback");
      assert(Math.abs(x-drive)>halfDrive+.14,"the new walk crosses a live garage lane");
      stations++;
    }
  }
  const providers=own.filter(i=>i.classId!=="public-paving").map(i=>i.providerId);
  assert.equal(providers.filter(id=>id==="streetscape.planter").length,2);
  assert(providers.includes(variant==="crop"?"rural-stock.greenhouse":
    variant==="trellis"?"rural-stock.trellis":"streetscape.waiting-seats"));
  assert(own.every(i=>{const a=owner(i.at);return a.x===page.x&&a.z===page.z;}));
  assert(own.filter(i=>i.classId!=="public-paving").every(i=>Math.abs(i.at.y-(top+.016))<1e-6));
  return {stations,position:own.map(i=>[i.id,i.at,i.yaw,Object.fromEntries(Object.entries(i.params??{}).filter(([k])=>k!=="lod"))])};
}

it("keeps each native trellis or greenhouse reachable and fixed while a camera approaches",async()=>{
  const world=openVectorGeneration(mapOf(138));
  const reference=new Map<string,ReturnType<typeof checkWalk>>();
  let checked=0;
  for(const lod of [2,1,0] as const satisfies readonly Lod[]){
    const page=seedA, result=await world.page({page,lod});
    assert.deepEqual(result.issues,[]);
    const stamp={page,lod,epoch:1,revision:1};
    assert(packetBytes(readPacket({stamp,result,elapsedMs:0},stamp))<LIMITS.pageBytes);
    for(const [n,id] of pair.entries()){
      const found=checkWalk(result.instances,id,page,n===0?"trellis":"crop");
      const old=reference.get(id);
      if(old)assert.deepEqual(found.position,old.position);
      else reference.set(id,found);
      checked+=found.stations;
    }
  }
  assert(checked>1050);
},120_000);

it("fits a different yard and a winter rest terrace in a second real block, not one repeated preset",async()=>{
  const page={x:1,z:0}, id=parcel(2,1,"n",1);
  const world=openVectorGeneration(mapOf(273));
  const one=await world.page({page,lod:1});assert.deepEqual(one.issues,[]);
  const summer=checkWalk(one.instances,id,page,"rest");
  for(const lod of [0,2] as const) {
    const result=await world.page({page,lod}); assert.deepEqual(result.issues,[]);
    assert.deepEqual(checkWalk(result.instances,id,page,"rest").position,summer.position);
  }
  const winter=openVectorGeneration(mapOf(138,{warmth:.26,snow:.4,winter:1,cultivation:0}));
  const cold=await winter.page({page:seedA,lod:1});assert.deepEqual(cold.issues,[]);
  for(const id of pair)checkWalk(cold.instances,id,seedA,"rest");
},120_000);

it("leaves an authored strip free without moving gates, parking, or a neighbouring place",async()=>{
  const source=mapOf(138), page=seedA, lod=1;
  const full=await openVectorGeneration(source).page({page,lod});
  const [first,second]=pair;
  const room=programme(full.instances,first).find(p=>p.id.endsWith(":landing"));
  assert(room);
  const ring=[[-.55,-.23],[.55,-.23],[.55,.23],[-.55,.23]] as const;
  const points: XZ[]=ring.map(([x,z])=>offset(room.at,room.yaw,x,z));
  const chosen:VectorMap={...source,features:[{kind:"area",role:"context",id:"Keep-trellis-garden-free",
    priority:35,context:{cultivation:0,urbanDetail:0},points}]};
  const retained=await openVectorGeneration(chosen).page({page,lod});assert.deepEqual(retained.issues,[]);
  const other=checkWalk(retained.instances,second,page,"crop");
  assert.deepEqual(other.position,checkWalk(full.instances,second,page,"crop").position);
  for(const id of [first,first+":garage",first+":paving", first+":yard-enclosure:0"]) {
    const before=full.instances.find(i=>i.id===id),after=retained.instances.find(i=>i.id===id);
    assert(before&&after);
    assert.deepEqual(after.at,before.at);
    assert.deepEqual(after.params,before.params);
  }
  const holds=(i:Instance)=>relative(room.at,room.yaw,i.at);
  for(const x of programme(retained.instances,first)) {
    const p=holds(x);
    // A differently fitted room is allowed by the editor, but it
    // must physically leave the authored stripe without new stock.
    const edge=float(x.params?.width,.66)/2,depth=float(x.params?.depth,.66)/2;
    assert(Math.abs(p.x)>.55+edge||Math.abs(p.z)>.23+depth);
  }
},120_000);

const float=(v:unknown,fallback:number)=>typeof v==="number"?v:fallback;
