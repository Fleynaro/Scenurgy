import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { it } from "vitest";
import {
  openVectorGeneration, type Context, type Instance, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { offset } from "../../../asset-packs/generation/urban/metric";

const p = (x: number, z: number): XZ => ({x,z});
const box = (x: number,z: number,a: number,b: number) => [p(x,z),p(a,z),p(a,b),p(x,b)];
const address = (x: number,z: number) => ({x,z});
function example(name: string) {
  const result=russiaWorldExamples.find(f=>f.name.endsWith("· "+name));
  assert.ok(result,name);
  return result.map;
}

const turn=(q:XZ)=>offset(p(96,-130),.62,q.x,q.z);
const other:VectorMap = {
  version:1,mode:"exterior",seed:194,context:{era:"modern",region:"russia",density:.69,urbanRelief:0},
  features:[
    {id:"Rotated-workshops-town",kind:"area",role:"city",points:box(-430,-292,410,310).map(turn)},
    {id:"Rotated-light-estate",kind:"area",role:"district",points:box(-140,-118,176,146).map(turn),
      context:{landUse:"industrial",density:.61,centrality:.24}},
    {id:"East-plant-road",kind:"line",role:"road",width:9,points:[p(57,-225),p(57,222)].map(turn)},
    {id:"Industrial-collector",kind:"line",role:"road",width:12,points:[p(-366,-106),p(341,-106)].map(turn)},
    {id:"Western-distributor",kind:"line",role:"road",width:12,points:[p(-182,-269),p(-182,282)].map(turn)},
  ],
};
const depot = example("Industrial tram campus");
const region = (centre:XZ) => ({
  min:p(centre.x-44,centre.z-42),max:p(centre.x+44,centre.z+42),
});
const yard = (i: Instance) => i.id.includes('"corner-workyard"');
type Mesh = Instance["meshes"][number];
function digest(i: Instance, keep: (m:Mesh)=>boolean = ()=>true) {
  const h=createHash("sha256");
  h.update(JSON.stringify([i.id,i.providerId,i.classId,i.at,i.yaw,i.params]));
  for(const m of i.meshes.filter(keep)){
    h.update(m.material);
    for(const data of Object.values(m))if(ArrayBuffer.isView(data))
      h.update(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
  }
  return h.digest("hex");
}
const motor = (m:Mesh) =>
  ["routes:base","routes:road","routes:divider","routes:verge"].includes(m.material) ||
  /tram|rail|mark|paint/.test(m.material);

type V = XZ & {y:number};
function triangles(i:Instance, material:readonly string[]) {
  const out:[V,V,V][]=[];
  for(const m of i.meshes.filter(k=>material.includes(k.material))) {
    const v=(at:number)=>{
      const k=m.indices[at]!*3;
      return {...offset(i.at,i.yaw,m.positions[k]!,m.positions[k+2]!),y:i.at.y+m.positions[k+1]!};
    };
    for(let j=0;j<m.indices.length;j+=3)out.push([v(j),v(j+1),v(j+2)]);
  }
  return out;
}
function highest(tris:readonly [V,V,V][], at:XZ) {
  let y=-Infinity;
  for(const [a,b,c] of tris) {
    const bx=b.x-a.x,bz=b.z-a.z,cx=c.x-a.x,cz=c.z-a.z,x=at.x-a.x,z=at.z-a.z;
    const det=bx*cz-cx*bz;
    if(Math.abs(det)<1e-10)continue;
    const u=(x*cz-cx*z)/det,v=(bx*z-x*bz)/det;
    if(u>=-1e-6&&v>=-1e-6&&u+v<=1+1e-6)y=Math.max(y,a.y+u*(b.y-a.y)+v*(c.y-a.y));
  }
  return y;
}
const districts = [
  {map:depot, owner:address(0,1), observer:address(0,2), centre:p(72,232), purpose:"warehouse", width:26},
  {map:other, owner:address(0,-1), observer:address(0,0), centre:p(35,-19), purpose:"workshop", width:24},
] as const;

for (const f of districts) it("recovers one native " + f.purpose + " without replacing an existing lot", async () => {
  const old=openVectorGeneration(f.map,{industrialCornerBanks:false}), applied=openVectorGeneration(f.map);
  // The other observer must not elect a second bank or become a stock owner.
  const next={page:f.observer,lod:2 as const};
  const [watch,existing]=await Promise.all([applied.page(next),old.page(next)]);
  assert.deepEqual(watch.issues,[]);
  assert.deepEqual(watch.instances.map(i=>digest(i)),existing.instances.map(i=>digest(i)));
  const crop=region(f.centre);
  for(const lod of [0,1,2] as const){
    const request={page:f.owner,lod,crop};
    const before=await old.page(request), after=await applied.page(request);
    assert.deepEqual(before.issues,[]);
    assert.deepEqual(after.issues,[]);
    const native=after.instances.filter(yard);
    assert.equal(native.length,2);
    const hall=native.find(i=>i.classId==="industrial"), apron=native.find(i=>i.classId==="public-paving");
    assert.ok(hall&&apron);
    assert.equal(hall.providerId,"buildings.industrial");
    assert.equal(hall.params?.purpose,f.purpose);
    assert.equal(apron.params?.width,f.width);
    const final=new Map(after.instances.map(i=>[i.id,i]));
    const touched=before.instances.flatMap(i=>{
      const q=final.get(i.id);
      assert.ok(q,"must keep existing "+i.id);
      return digest(i)===digest(q)?[]:[[i,q] as const];
    });
    assert.equal(touched.length,1);
    const [original,host]=touched[0]!;
    assert.equal(host.classId,"road");
    assert.equal(digest(host,motor),digest(original,motor),"carriageway remains exactly where it was");
    const names=["routes:road","routes:walk","routes:verge"];
    const source=triangles(original,names);
    const target=triangles(host,names).concat(triangles(apron,["service-lane","service-table","service-bay"]));
    const mouth=Number(apron.params?.depth)/2;
    for(const x of [-1.74,-.87,0,.87,1.74]){
      const probe=(z:number)=>offset(apron.at,apron.yaw,x,mouth+z);
      let prev=highest(target,probe(-3));
      for(let j=0;j<=170;j++){
        const y=highest(target,probe(-3+.05*j));
        assert.ok(Number.isFinite(y)&&Math.abs(y-prev)<.006,"no driving gap or kerb lip");
        prev=y;
      }
      assert.ok(Math.abs(highest(target,probe(-.001))-highest(target,probe(.001)))<.00015);
      assert.ok(highest(source,probe(.9))-highest(target,probe(.9))>.045,"curb really slopes down");
    }
  }
}, 60_000);

const authorSite=p(71.619,231.398);
const masks: readonly (readonly [string, VectorMap])[] = [
  ...([
    ["housing",{landUse:"residential"}],["service",{landUse:"service"}],
    ["no industry",{industry:0}],["no development",{density:0}],["American",{region:"american"}],
  ] as const satisfies readonly (readonly [string,Context])[]).map(([name,context])=>[name,{
    ...depot, features:depot.features.map(f=>f.id==="Service-zone"?{...f,context:{...f.context,...context}}:f),
  }] as const),
  ["preserved woodland",{...depot,features:[...depot.features,
    {kind:"area",role:"forest",id:"Signed-preserved-wood",points:box(43,188,114,261),context:{plantCover:.86}},
  ]}],
  ["authored workshop",{...depot,features:[...depot.features,
    {kind:"point",role:"object",id:"Author-machine-shop",at:authorSite,priority:5,
      need:{classId:"industrial",providerId:"buildings.industrial",yaw:2.150850632095095,
        params:{purpose:"workshop",width:18,depth:18,storeyHeight:4.8,floors:1,bodies:1,interior:false,
          profile:"rect",gates:1,gateWidth:3.8,gateHeight:3.6,docks:0,stacks:0,pipes:0,tanks:0,
          silos:0,tower:"none",abandonment:0,panelLoss:0}}},
  ]}],
];
for(const [label,map] of masks) it("respects "+label+" instead of filling the corner", async()=>{
  const job={page:address(0,1),lod:2 as const,crop:region(authorSite)};
  const before=await openVectorGeneration(map,{industrialCornerBanks:false}).page(job);
  const after=await openVectorGeneration(map).page(job);
  assert.deepEqual(before.issues,[]);
  assert.deepEqual(after.issues,[]);
  assert.equal(after.instances.filter(yard).length,0);
  assert.deepEqual(after.instances.map(i=>digest(i)),before.instances.map(i=>digest(i)));
  if(label==="authored workshop"){
    const building=after.instances.find(i=>i.id==="pin:Author-machine-shop");
    assert.ok(building && building.meshes.some(m=>m.indices.length>0));
    assert.equal(building.params?.purpose,"workshop");
  }
}, 25_000);

it("keeps a measured metropolitan clinic and the existing packet unchanged", async()=>{
  const map=example("Capital avenue"), job={page:address(1,0),lod:1 as const};
  const a=await openVectorGeneration(map,{industrialCornerBanks:false}).page(job);
  const b=await openVectorGeneration(map).page(job);
  assert.deepEqual(a.issues,[]);
  assert.deepEqual(b.issues,[]);
  assert.deepEqual(b.instances.map(i=>digest(i)),a.instances.map(i=>digest(i)));
  assert.ok(b.instances.some(i=>i.classId==="commercial"&&i.params?.purpose==="clinic"));
}, 30_000);
