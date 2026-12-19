import assert from "node:assert/strict";
import { it } from "vitest";
import { buildInterchange, offerRoundabout, projectInterchange, roundabout } from "@scenurgy/routes-pack/roadway";
import type { RoadNetwork } from "@scenurgy/routes-pack/roadway";

const p = { lanes: 2, laneWidth: 3.45, shoulder: .25, walkLeft: 1.85, walkRight: 1.85 };
type Mesh = ReturnType<typeof projectInterchange>["meshes"][number];

/** Test the indexed render surface, not a circle guessed from metadata. */
function height(mesh: Mesh, x: number, z: number) {
  const pos = mesh.positions;
  for (let k=0;k<mesh.indices.length;k+=3) {
    const a=3*mesh.indices[k]!, b=3*mesh.indices[k+1]!, c=3*mesh.indices[k+2]!;
    const vx=pos[b]!-pos[a]!, vz=pos[b+2]!-pos[a+2]!;
    const wx=pos[c]!-pos[a]!, wz=pos[c+2]!-pos[a+2]!;
    const alpha=(z-pos[a+2]!)*wx-(x-pos[a]!)*wz;
    const beta=(x-pos[a]!)*vz-(z-pos[a+2]!)*vx;
    const d=vz*wx-vx*wz;
    if(d>1e-8 && alpha>=-1e-5 && beta>=-1e-5 && alpha+beta<=d+1e-5)
      return pos[a+1]!+alpha/d*(pos[b+1]!-pos[a+1]!)+beta/d*(pos[c+1]!-pos[a+1]!);
  }
  return undefined;
}

const trio: RoadNetwork = {
  nodes: [
    { id:"circle",at:[0,0,0],setback:13.6,roundaboutRadius:4.6,roundaboutAnnular:true },
    { id:"a",at:[0,0,35] }, { id:"b",at:[39.837,0,-23] }, { id:"c",at:[-44.167,0,-25.5] },
  ],
  edges: ["a","b","c"].map(id=>({id,from:"circle",to:id,section:{crossing:1}})),
};

for (const map of [roundabout, trio]) it("has a full drivable "+map.edges.length+"-arm annulus and invariant contact", () => {
  let first: Float32Array | undefined;
  for (const lod of [0,1,2] as const) {
    const out=projectInterchange(map,p,lod);
    assert.equal(out.joins,3*map.edges.length);
    assert.equal(out.ports.filter(q=>q.surface==="road").length,map.edges.length);
    const radius=map.nodes[0]!.roundaboutRadius!;
    const road=out.meshes.find(m=>m.material==="routes:road")!;
    const island=out.meshes.find(m=>m.material==="routes:roundisland")!;
    assert.equal(height(road,0,0),undefined);
    assert((height(island,0,0)??0)>.3);
    const yieldPaint=out.meshes.find(m=>m.material==="routes:paint")!;
    assert.equal(yieldPaint.surfaces?.filter(s=>s.part.includes(".yield.")).length,map.edges.length);
    const splitter=out.meshes.find(m=>m.material==="routes:roundapron")!;
    assert.equal(splitter.surfaces?.filter(s=>s.part.includes(".splitter.")).length,map.edges.length);
    for(let i=0;i<360;i+=3)for(const d of [radius+.2,radius+1.6,radius+3.9]){
      const x=d*Math.sin(i*Math.PI/180),z=d*Math.cos(i*Math.PI/180);
      assert.equal(height(road,x,z),0,JSON.stringify({d,i}));
    }
    if(first) assert.deepEqual(out.contact,first);
    first=out.contact;
  }
});

it("seals the editable preset with real route bounds and no central asphalt", async () => {
  const out=await buildInterchange(roundabout,p,1);
  assert(out.stats.triangles>1000);
  assert(out.stats.bounds, "The sealed roundabout must publish native bounds");
  assert.equal(out.stats.bounds.max[1],Math.fround(.335));
  assert.equal(out.ports.length,12);
});

it("rejects an oversized or incompatible island and leaves a plain graph unchanged", () => {
  const graph=(radius?:number): RoadNetwork=>({...roundabout,nodes:roundabout.nodes.map((n,i)=>{
    const {roundaboutRadius: _old,roundaboutAnnular: _annular,...rest}=n;
    return i===0&&radius!==undefined?{...rest,roundaboutRadius:radius}:rest;
  })});
  const plain=graph();
  assert((offerRoundabout(plain,p)??0)>4.6);
  assert(!projectInterchange(plain,p).meshes.some(m=>m.material.startsWith("routes:round")));
  assert.throws(()=>projectInterchange(graph(11),p),/No surveyed space/);
  assert.throws(()=>projectInterchange({...roundabout,edges:roundabout.edges.slice(0,2)},p),RangeError);
  const omitCrossingSpace={...plain,nodes:plain.nodes.map((n,i)=>i===0?{...n,setback:7}:n)};
  assert.equal(offerRoundabout(omitCrossingSpace,p),undefined);
});

it("replaces the square fan with the curved outside curb on all three LODs", () => {
 const radius=roundabout.nodes[0]!.roundaboutRadius!+4.60+.085;
 const flat:RoadNetwork={...roundabout,nodes:roundabout.nodes.map(n=>{
   const {roundaboutAnnular: _style,...rest}=n;return rest;
 })};
 const stock=projectInterchange(flat,p,2).meshes.find(x=>x.material==="routes:road")!;
 for(const lod of [0,1,2] as const){
  const curved=projectInterchange(roundabout,p,lod).meshes;
  const road=curved.find(x=>x.material==="routes:road")!, walk=curved.find(x=>x.material==="routes:walk")!;
  for(const bearing of [45,135,225,315])for(const q of [-.05,0,.05]){
   const a=bearing*Math.PI/180+q;
   const at=(r:number)=>[Math.sin(a)*r,Math.cos(a)*r] as const;
   assert.equal(height(road,...at(radius-.08)),0);
   assert.equal(height(road,...at(radius+.20)),undefined);
   assert.equal(height(walk,...at(radius+.20)),Math.fround(.15));
   assert.equal(height(stock,...at(radius+.20)),0);
  }
 }
});
