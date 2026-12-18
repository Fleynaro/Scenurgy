import assert from "node:assert/strict";
import { it } from "vitest";
import { projectInterchange, type RoadNetwork, type RefugeEnd } from "@scenurgy/routes-pack/roadway";

const edits = { stripe: .12, doubleLine: 1, edgeLine: 1, reflectorPitch: 0 };
const footway = { road: .17, garden: .075 };
function avenue(length = 38, laneWidth = 3.375): RoadNetwork {
  return {
    nodes: [{ id:"a", at:[0,0,0] }, { id:"b", at:[0,0,length] }],
    edges: [{ id:"avenue", from:"a", to:"b",
      section:{ lanes:4, laneWidth, walkLeft:2, walkRight:2, shoulder:.25, opposing:.5 } }],
  };
}
const project=(graph: RoadNetwork, lod: 0|1|2, end?:RefugeEnd) =>
  projectInterchange(graph,edits,lod,undefined,undefined,undefined,undefined,footway,undefined,
    false,undefined,false,end);
type Mesh = ReturnType<typeof project>["meshes"][number];

/** Independent geometry probe: count only upward-pointing packed faces. */
function height(mesh:Mesh,x:number,z:number) {
  const p=mesh.positions;
  for(let i=0;i<mesh.indices.length;i+=3){
    const a=3*mesh.indices[i]!,b=3*mesh.indices[i+1]!,c=3*mesh.indices[i+2]!;
    const vx=p[b]!-p[a]!, vz=p[b+2]!-p[a+2]!, wx=p[c]!-p[a]!, wz=p[c+2]!-p[a+2]!;
    const den=vz*wx-vx*wz;
    const u=(z-p[a+2]!)*wx-(x-p[a]!)*wz, v=(x-p[a]!)*vz-(z-p[a+2]!)*vx;
    if(den>1e-8 && u>=-1e-5 && v>=-1e-5 && u+v<=den+1e-5)
      return p[a+1]!+(u*(p[b+1]!-p[a+1]!)+v*(p[c+1]!-p[a+1]!))/den;
  }
  return undefined;
}
it("keeps four physical lanes and the original sockets by a flush two-stage refuge at either end",()=>{
  for(const lod of [0,1,2] as const) for(const end of ["start","end"] as const) {
    const g=avenue(), p=project(g,lod,end), old=project(g,lod);
    assert.deepEqual(p.ports,old.ports);
    const road=p.meshes.find(m=>m.material==="routes:road")!;
    const walk=p.meshes.find(m=>m.material==="routes:walk")!;
    const s=(z:number)=>end==="start"?z:38-z;
    for(const z of [2.8,3.5,4.6,8.2,9.8]){
      assert.equal(height(road,0,s(z)),undefined);
      assert(Math.abs(height(walk,0,s(z))!-.15)<1e-5);
    }
    assert.equal(height(road,0,s(6.1)),undefined);
    assert.equal(height(walk,0,s(6.1)),0);
    for(const x of [-7.01,7.01])assert(height(walk,x,s(6.1))!<.004);
    for(let z=.17;z<38;z+=.19) for(const x of [-5.69,-4.23,-2.92,-1.46,1.46,2.92,4.23,5.69])
      assert.equal(height(road,x,s(z)),0);
    const parts=p.meshes.flatMap(m=>m.surfaces??[]).map(f=>f.part);
    for(const side of [0,1])assert(parts.some(f=>f.includes(".refuge.zebra."+side+".")));
  }
});
it("fails closed instead of taking road or footway width when the approach is too narrow or short",()=>{
  assert.throws(()=>project(avenue(18),0,"start"),RangeError);
  assert.throws(()=>project(avenue(40,3.18),0,"start"),RangeError);
});
