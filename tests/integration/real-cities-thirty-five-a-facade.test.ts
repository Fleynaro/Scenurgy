import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {houseThirtyFiveA,thirtyFiveAObservedFacades as detail} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/thirty-five-a";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/thirty-five-a.json";

const root="kondratovo.1580477284.";
function build(lod:LOD,mode:"archive"|"panorama"){
 const survey=new Survey(lod),meta=houseThirtyFiveA.place(survey,mode),model=survey.model();
 return {meta,model,ids:new Set(model.meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part)))};
}
const faces=(model:ReturnType<Survey["model"]>,match:(k:string)=>boolean)=>{
 const result:Record<string,number[]>={};
 for(const m of model.meshes)for(const r of m.surfaces??[]){
  if(!match(r.part))continue;
  const a=result[r.part]??(result[r.part]=[]);
  for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j++){
   const k=m.indices[j]!*3;a.push(m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!);
  }
 }
 return result;
};
const w=(i:number)=>root+"105892780.wall.0."+i+".";
const tri=(o:ReturnType<typeof build>)=>o.model.meshes.reduce((s,m)=>s+m.indices.length/3,0);
describe("Kondratovo No. 35A photographed faces",()=>{
 it.each(["near","mid","far"] as const)("preserves the original heights, base and both registered doors in %s",lod=>{
  const archive=build(lod,"archive"),detail=build(lod,"panorama");
  const shell=(p:string)=>p===root+"105892780.base"||p.endsWith(".roof");
  expect(faces(detail.model,shell)).toStrictEqual(faces(archive.model,shell));
  expect(archive.meta.renderedRoofMaxM).toBe(24);
  expect(detail.meta.archiveRoofMaxM).toBe(24);
  for(const id of ["6984293190","6984293390"]){
   const cap=faces(detail.model,p=>p.startsWith(root+id+".wall."));
   expect(Object.values(cap).flatMap(v=>v.filter((_,i)=>i%3===1)).every(y=>y>=21)).toBe(true);
   expect(Object.keys(cap).length).toBeGreaterThan(0);
   expect(detail.ids.has(root+id+".base")).toBe(false);
   expect(archive.ids.has(root+id+".base")).toBe(true);
  }
  expect(detail.meta.anchoredDoors).toBe(2);
  expect(detail.meta.sourceDoorAnchors).toBe(2);
  expect(source.doors.map(a=>a.source[2])).toEqual(["2052167","2052166"]);
  expect(faces(detail.model,p=>p.includes(".entry."))).toStrictEqual(faces(archive.model,p=>p.includes(".entry.")));
 });
 it("shows a real dark red blind corner and different loggia stacks only in panoramic mode",()=>{
  const variant=build("near","panorama"),archive=build("near","archive");
  const order=[detail.principalEdge,detail.rustEndEdge,detail.blindCornerEdge,detail.stripedRevealEdge,detail.loggiaReturnEdge];
  expect(order).toEqual([5,4,3,2,1]);
  expect(variant.ids.has(w(3)+"continuousBlindRedEnd")).toBe(true);
  expect([...variant.ids].filter(k=>k.startsWith(w(3))&&/Pane|pane|window|casing/.test(k))).toHaveLength(0);
  expect([...variant.ids].filter(k=>k.startsWith(w(5)+"eastSash.")&&k.endsWith(".casing"))).toHaveLength(56);
  expect([...variant.ids].filter(k=>k.startsWith(w(4)+"rustSash.")&&k.endsWith(".casing"))).toHaveLength(14);
  expect([...variant.ids].filter(k=>k.startsWith(w(1)+"returnCorner.lv")&&k.endsWith(".casing"))).toHaveLength(6);
  expect([...variant.ids].filter(k=>k.startsWith(w(1)+"returnPartial.lv")&&k.endsWith(".casing"))).toHaveLength(3);
  expect(archive.ids.has(w(3)+"continuousBlindRedEnd")).toBe(false);
  expect(detail.stations).toHaveLength(6);
 });
 it("keeps the separate bands but drops brick relief at distance",()=>{
  const near=build("near","panorama"),mid=build("mid","panorama"),far=build("far","panorama");
  expect(near.ids.has(w(5)+"eastOchreCourse.relief")).toBe(true);
  expect(far.ids.has(w(5)+"eastOchreCourse.relief")).toBe(false);
  expect(far.ids.has(w(5)+"eastOchreCourse.field")).toBe(true);
  expect(far.ids.has(w(5)+"eastRustCourse.field")).toBe(true);
  expect(tri(near)).toBeGreaterThan(tri(mid));expect(tri(mid)).toBeGreaterThan(tri(far));
 });
});
