import {describe,expect,it} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {compactFullCity} from "../../asset-packs/real-cities/construction/compact-full-city";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";

function build(){
 const s=new Survey("near");
 for(let i=0;i<50;i++) {
  s.quad("house."+i,"observedWall","chalk",[i,0,0],[i+1,0,0],[i+1,1,0],[i,1,0],[0,0,1]);
  s.quad("ledge."+i,"concreteLedge","chalk",[i,0,0],[i,0,1],[i+1,0,1],[i+1,0,0],[0,1,0]);
 }
 return s.model({"quality":"near"});
}

// This includes signed-zero and distinct authored normals and compares triangle
// corners in exactly the order the material/picking renderer receives them.
function corners(m:GalleryMesh){
 const p=new Uint32Array(m.positions.buffer,m.positions.byteOffset,m.positions.length);
 const n=new Uint32Array(m.normals!.buffer,m.normals!.byteOffset,m.normals!.length);
 return [...m.indices].flatMap(i=>[...p.slice(i*3,i*3+3),...n.slice(i*3,i*3+3)]);
}
describe("whole-city exact rigid geometry indexing",()=>{
 it("shrinks flat duplicated triangles but preserves each draw, face order and semantic range",()=>{
  const model=build(),old=model.meshes[0]!, compact=compactFullCity(model),m=compact.meshes[0]!;
  expect(m.positions.length).toBeLessThan(old.positions.length*.7);
  expect(m.indices.length).toBe(old.indices.length);
  expect(corners(m)).toEqual(corners(old));
  expect(m.surfaces).toBe(old.surfaces);
  expect(m.stock).toBe(old.stock);
  expect(m.color).toBe(old.color);
  expect(m.material).toBe(old.material);
  expect(compact.facts).toBe(model.facts);
  expect(compactFullCity(compact)).toBe(compact);
 });
 it("does not consume any per-vertex channels or conflate renderer-generated room UVs",()=>{
  const model=build(),mesh=model.meshes[0]!;
  const {normals: _normals,...withoutNormals}=mesh;
  const batches=[
   withoutNormals,{...mesh,opacity:.6},{...mesh,material:"other"},
   {...mesh,flow:new Float32Array(mesh.positions.length)}, {...mesh,colors:new Float32Array(mesh.positions.length/3*4)},
   {...mesh,surfaces:mesh.surfaces!.map((p,i)=>i===1?{...p,windowOpening:22}:p)},
  ];
  for(const exempt of batches){
   const input={...model,meshes:[exempt]};
   expect(compactFullCity(input)).toBe(input);
  }
 });
 it("keeps an invalid original index visible to the normal validation step",()=>{
  const model=build(),old=model.meshes[0]!,indices=old.indices.slice();indices[0]=old.positions.length/3+9;
  const input={...model,meshes:[{...old,indices}]};
  expect(compactFullCity(input)).toBe(input);
 });
 it("does not downsize a worst case of unique position+normal rows",()=>{
  const model=build(),old=model.meshes[0]!;
  const p=old.positions.map((value,i)=>i%3===0?i:value);
  const input={...model,meshes:[{...old,positions:p}]};
  expect(compactFullCity(input)).toBe(input);
 });
});
