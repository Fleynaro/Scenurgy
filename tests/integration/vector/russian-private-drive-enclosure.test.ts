import { strict as assert } from "node:assert";
import { it } from "vitest";
import { LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type Lod, type Page, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { readPacket, packetBytes } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { address, offset } from "../../../asset-packs/generation/urban/metric";
import { halfDrive, halfPath } from "../../../asset-packs/generation/urban/yard";

const plot=(x:number,z:number,side:string,station:number)=>address("~auto:0:0:region","parcel",x,z,side,station);
const sketch=(seed:number):VectorMap=>({version:1,mode:"exterior",seed,features:[],
  context:{region:"russia",era:"modern",density:.71,cost:.42,warmth:.46,urbanDetail:.88}});
const known=[
  {seed:138,owner:{x:-2,z:1},id:plot(-4,0,"e",0),outbuilding:true},
  {seed:138,owner:{x:-2,z:1},id:plot(-4,0,"e",1),outbuilding:false},
  {seed:176,owner:{x:2,z:-1},id:plot(3,-2,"n",1),outbuilding:true},
  {seed:176,owner:{x:1,z:-2},id:plot(1,-4,"e",2),outbuilding:false},
] as const;

type Foot=readonly [number,number,number];
function feet(i:Instance):Foot[]{
  const s:unknown=JSON.parse(String(i.params?.survey));
  assert(Array.isArray(s)&&s.every((p:unknown)=>Array.isArray(p)&&p.length===3&&p.every((c:unknown)=>typeof c==="number")));
  return s as Foot[];
}
function courses(rows:readonly Instance[],p:Page,id:string){
  return rows.filter(i=>i.id.startsWith(id+":yard-enclosure:"))
    .sort((a,b)=>Number(a.id.split(":").at(-1))-Number(b.id.split(":").at(-1)))
    .map(i=>{assert.deepEqual(owner(i.at),p);return i;});
}
function verifyYard(items:readonly Instance[],entry:typeof known[number]) {
  const {owner:page,id}=entry;
  const house=items.find(i=>i.id===id), paving=items.find(i=>i.id===id+":paving"),shed=items.find(i=>i.id===id+":garage");
  const rows=courses(items,page,id);assert(rows.length>=7&&rows.length<=15);
  assert(house?.classId==="house"&&paving?.params?.layout==="garden-home"&&typeof paving.params.drive==="number");
  assert.equal(!!shed,entry.outbuilding);
  if(shed)assert(shed.providerId==="russia.garages"&&shed.meshes.some(m=>m.surfaces?.some(s=>/GarageGate$/.test(s.partType??""))));
  else assert(house.params?.annex==="garage"||house.params?.annex==="carport");
  const drive=paving.params.drive;
  assert.notEqual(drive,0);
  assert(!items.some(i=>i.id===id+":front-east"||i.id===id+":front-west"));
  const edges=rows.map(feet),ends=new Map<string,number>();
  const front=Math.max(...edges.flatMap(s=>s.map(p=>p[2]))),rear=Math.min(...edges.flatMap(s=>s.map(p=>p[2])));
  const span=Math.max(...edges.flatMap(s=>s.map(p=>p[0])))-Math.min(...edges.flatMap(s=>s.map(p=>p[0])));
  assert(rear<front-22&&span>17);
  const f=(p:Foot)=>p[0].toFixed(6)+":"+p[2].toFixed(6);
  let previous="";
  for(const [at,row] of rows.entries()) {
    const p=edges[at]!,a=p[0]!,b=p.at(-1)!;
    assert(row.classId==="fence"&&row.providerId==="streetscape.fence");
    assert(p.every(u=>u[0]===a[0])||p.every(u=>u[2]===a[2]));
    for(const end of [a,b])ends.set(f(end),(ends.get(f(end))??0)+1);
    const pier=row.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("pier.0.")));
    assert.equal(pier,f(a)!==previous,"each free gate end owns a post; each joint shares one");
    previous=f(b);
    for(const m of row.meshes)for(let j=0;j+2<m.indices.length;j+=3){
      const ks=[0,1,2].map(t=>3*Number(m.indices[j+t]));
      const xx=ks.map(k=>Number(m.positions[k])),zz=ks.map(k=>Number(m.positions[k+2]));
      if(Math.max(...zz)<front-.25||Math.min(...zz)>front+.25)continue;
      for(const [x,w] of [[0,halfPath],[drive,halfDrive]] as const)
        assert(Math.max(...xx)<x-w+1e-4||Math.min(...xx)>x+w-1e-4,
          "indexed fence face crosses a live doorway");
    }
  }
  assert.equal([...ends.values()].filter(i=>i===1).length,4,"foot gate and motor entry are two independent openings");
  assert([...ends.values()].every(i=>i<=2));
  // Use the same Drive surface index that gameplay uses. This is an
  // assertion on the original private apron, not a new street claim.
  const native=pageBounds(page);
  const bounds={min:{x:native.min.x-64,z:native.min.z-64},max:{x:native.max.x+64,z:native.max.z+64}};
  const lookup=new SurfaceGrid(bounds);
  for(const m of paving.meshes) Array.from(lookup.add(paving,m));
  const gate=rows[0]!;
  let visits=0;
  for(const [x,w] of [[0,1],[drive,1.48]] as const)
    for(const dx of [-w,0,w])
      for(let dz=-.26;dz<=.261;dz+=.04){
        const q=offset(gate.at,gate.yaw,x+dx,front+dz),v=lookup.sample(q.x,q.z,gate.at.y);
        assert(v&&Math.abs(v.y-gate.at.y)<.022,"the original walk or drive surface disappeared beneath the opening");
        visits++;
      }
  return {tokens:edges.map(row=>row.map(f)),rows:rows.length,drive,visits,
    rear:{x:0,z:rear},roof:house.params?.annex??"detached",at:gate.at,yaw:gate.yaw};
}

for(const seed of [138,176]) it("encloses more than one native garage yard with independent clear ways "+seed,async()=>{
  const originals=known.filter(x=>x.seed===seed);
  const world=openVectorGeneration(sketch(seed));
  const memory=new Map<string,ReturnType<typeof verifyYard>>();
  let visits=0;
  for(const lod of [1,2,0] as const satisfies readonly Lod[])
    for(const page of new Map(originals.map(q=>[q.owner.x+":"+q.owner.z,q.owner])).values()){
      const p=await world.page({page,lod});
      assert.deepEqual(p.issues,[]);
      const stamp={page,lod,epoch:1,revision:1};
      const size=packetBytes(readPacket({stamp,result:p,elapsedMs:0},stamp));
      assert(size<LIMITS.pageBytes);
      for(const site of originals.filter(i=>i.owner.x===page.x&&i.owner.z===page.z)){
        const present=verifyYard(p.instances,site);
        const old=memory.get(site.id);
        if(old)assert.deepEqual(present.tokens,old.tokens,"changing the LOD moved a fence post");
        else memory.set(site.id,present);
        visits+=present.visits;
      }
    }
  assert(memory.size===2);
  console.log("RUSSIAN_PRIVATE_DRIVE_ENCLOSURE",{seed,visits,checked:memory.size,
    courses:[...memory.values()].map(v=>v.rows),kinds:[...memory.values()].map(v=>v.roof)});
},120_000);

it("does not replace a narrow painted rear exclusion or touch the neighbours' ways",async()=>{
  const house=known[0],other=known[1],map=sketch(house.seed),page=house.owner;
  const result=await openVectorGeneration(map).page({page,lod:1});
  const data=verifyYard(result.instances,house);
  const stroke=([x,z]:readonly [number,number]):XZ=>offset(data.at,data.yaw,x,z+data.rear.z);
  const blocked:VectorMap={...map,features:[{id:"Keep-garden-access-open",kind:"area",role:"context",
    priority:35,context:{urbanDetail:0},points:[stroke([-.8,-.28]),stroke([.8,-.28]),stroke([.8,.28]),stroke([-.8,.28])]}]};
  const after=await openVectorGeneration(blocked).page({page,lod:1});
  assert.deepEqual(after.issues,[]);
  assert.equal(courses(after.instances,page,house.id).length,0);
  for(const id of [house.id,house.id+":paving",house.id+":garage"]){
    const old=result.instances.find(i=>i.id===id),next=after.instances.find(i=>i.id===id);
    assert(old&&next);assert.deepEqual(next.at,old.at);assert.equal(next.params?.drive,old.params?.drive);
  }
  assert.deepEqual(verifyYard(after.instances,other).tokens,verifyYard(result.instances,other).tokens);
},120_000);
