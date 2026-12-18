
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {g6013127916} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/g6013127916";
import {sadovyiTwoFrontEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/sadovyi-two-front";
import {surveyHome} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/survey-home";

const parts=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const verts=(s:Survey)=>s.model().meshes.map(m=>Array.from(m.positions));

describe("a panorama front on the original Yablokova #2 shell",()=>{
 it("retains origin, owner, 48 m and the original source entry number",()=>{
  const existing=surveyHome(g6013127916.source);
  expect(g6013127916.cell).toBe(existing.cell);
  expect(g6013127916.cell).toBe("x9-z6");
  expect(g6013127916.bounds).toEqual(existing.bounds);
  const a=new Survey("near"),f=g6013127916.placeBase(a,"x9-z6");
  expect(f?.maxM).toBe(48);
  expect(f?.archiveEntranceAnchors).toBe(1);
  expect(f?.modeledEntrances).toBe(1);
  expect(parts(a).some(x=>x.endsWith(".sadovyiEntry"))).toBe(true);
  expect(parts(a).some(x=>x.endsWith(".sadovyiLoggiaGlass"))).toBe(true);
  expect(sadovyiTwoFrontEvidence.entry.id).toBe("755924");
  expect(g6013127916.placeBase(new Survey("near"),"x1-z1")).toBeUndefined();
 });
 it("preserves archive-only and far geometry exactly",()=>{
  const existing=surveyHome(g6013127916.source);
  for(const [lod,detail] of [["far",true],["near",false]] as const){
   const a=new Survey(lod),b=new Survey(lod);
   g6013127916.place(a,g6013127916.cell,detail);
   const prior=existing as {place:(d:Survey,c?:string,detail?:boolean)=>unknown;placeBase?:(d:Survey,c?:string)=>unknown};
   if(detail&&prior.placeBase)prior.placeBase(b,g6013127916.cell);else prior.place(b,g6013127916.cell,detail);
   expect(verts(a)).toEqual(verts(b));
  }
 });
});
