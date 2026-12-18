import {describe,expect,it} from "vitest";
import type {GalleryModel} from "@scenurgy/asset-sdk";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {compactFullCity} from "../../asset-packs/real-cities/construction/compact-full-city";
import {buildBudgetedFullDistrict} from "../../asset-packs/real-cities/gallery-full";

function district(quads:number,exempt=false):GalleryModel{
 const s=new Survey("near");
 for(let i=0;i<quads;i++)
  s.quad("house."+i,"observedWall","chalk",[i,0,0],[i+1,0,0],[i+1,1,0],[i,1,0],[0,0,1]);
 const m=s.model({sourceOwnerCount:quads});
 return exempt?{...m,meshes:m.meshes.map(g=>({...g,opacity:.99}))}:m;
}
const large=district(24,true),medium=district(12,true),small=district(6,true);
const mb=measure(medium).bytes,sb=measure(small).bytes;

describe("Whole Kondratovo model geometry fallback",()=>{
 it("keeps the complete Near model if exact indexing of the final schematic tier fits",async()=>{
  const model=district(150),bytes=measure(model).bytes,comp=measure(compactFullCity(model));
  expect(comp.bytes).toBeLessThan(bytes);
  const seen:string[]=[];
  const match=await buildBudgetedFullDistrict("near",t=>{
   seen.push(t.geometry+"/"+t.schematic);return model;
  },{budget:comp.bytes});
  expect(seen).toEqual(["near/near","near/mid","near/far"]);
  expect(match.tier).toEqual({geometry:"near",schematic:"far"});
  expect(match.model.facts).toMatchObject({
   "Full preview requested LOD":"near","Full preview delivered LOD":"near","Full preview LOD fallback":"none",
   "Full preview bytes":comp.bytes,"Full preview unindexed bytes":bytes,"Schematic facade detail":"far",
  });
  expect(measure(match.model).triangles).toBe(measure(model).triangles);
 });
 it("tries all requested schematic passes before delivering the whole Mid model",async()=>{
  const seen:string[]=[];
  const {model,tier}=await buildBudgetedFullDistrict("near",t=>{
   seen.push(t.geometry+"/"+t.schematic);
   return t.geometry==="near"?large:t.geometry==="mid"?medium:small;
  },{budget:mb});
  expect(seen).toEqual(["near/near","near/mid","near/far","mid/mid"]);
  expect(tier).toEqual({geometry:"mid",schematic:"mid"});
  expect(model.facts).toMatchObject({
   "Full preview requested LOD":"near","Full preview delivered LOD":"mid",
   "Full preview LOD fallback":"geometry budget (near → mid)","Full preview bytes":mb,
   sourceOwnerCount:medium.facts?.sourceOwnerCount,
  });
  expect(model.meshes).toBe(medium.meshes);
 });
 it("falls all the way to Far when necessary and retains the chosen model",async()=>{
  const seen:string[]=[];
  const {model}=await buildBudgetedFullDistrict("near",t=>{
   seen.push(t.geometry+"/"+t.schematic);
   return t.geometry==="near"?large:t.geometry==="mid"?medium:small;
  },{budget:sb});
  expect(seen).toEqual(["near/near","near/mid","near/far","mid/mid","mid/far","far/far"]);
  expect(model.meshes).toBe(small.meshes);
  expect(model.facts).toMatchObject({"Full preview delivered LOD":"far","Full preview bytes":sb});
 });
 it("preserves archive-only comparison and revalidates the tiny remembered tier",async()=>{
  const seen:string[]=[];
  const {model}=await buildBudgetedFullDistrict("near",t=>{
   seen.push(t.geometry+"/"+t.schematic);
   return t.geometry==="mid"?large:t.geometry==="near"?medium:small;
  },{budget:mb,schematic:false,preferred:{geometry:"mid",schematic:"mid"}});
  expect(seen).toEqual(["mid/mid","near/near"]);
  expect(model.facts).not.toHaveProperty("Schematic facade detail");
  expect(model.facts?.["Full preview delivered LOD"]).toBe("near");
 });
 it("does not swallow unrelated errors or retry a user-requested Far as anything else",async()=>{
  const failure=Error("corrupt source material");const bad:string[]=[];
  await expect(buildBudgetedFullDistrict("near",t=>{
   bad.push(t.geometry);throw failure;
  },{budget:sb})).rejects.toBe(failure);
  expect(bad).toEqual(["near"]);
  const seen:string[]=[];
  await expect(buildBudgetedFullDistrict("far",t=>{
   seen.push(t.geometry+"/"+t.schematic);return small;
  },{budget:sb-1})).rejects.toThrow("geometry Far; enable game chunks");
  expect(seen).toEqual(["far/far"]);
 });
});
