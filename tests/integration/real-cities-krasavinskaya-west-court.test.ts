import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import {drawKrasavinskayaWestCourt,krasavinskayaWestCourtBounds as bounds,krasavinskayaWestCourtEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-west-court";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-west-court/source.json";

const lods=["near","mid","far"] as const;
const keys=Object.keys(bounds).sort();
const digest=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Krasavinskaya western linked street surfaces",()=>{
 it("takes the complete same-ID source loop from four pages and contacts the existing street",()=>{
  expect(new Set(source.provenance.map(p=>p.source.tile)).size).toBe(4);
  expect(source.provenance.map(p=>p.source.id)).toEqual(["6504086","6504086","6504086","6504086","11102254"]);
  const loop=source.roads[0]!.axes[0]!;
  expect(loop[0]).toEqual(loop.at(-1));expect(evidence.archiveSeamMaxM).toBeLessThan(.04);
  expect(evidence.roadLengthM["6504086"]).toBeCloseTo(372.5607,3);
  expect(evidence.roadLengthM["11102254"]).toBeCloseTo(32.5925,3);
  expect(Object.values(evidence.joinsM)).toEqual(Array(12).fill(0));
  expect(Object.keys(evidence.pathsM)).toHaveLength(7);
  expect(Object.keys(evidence.vergesM2)).toHaveLength(9);
  expect(source.paths.every(x=>x.source.id!=="14211994"&&x.source.id!=="10372808")).toBe(true);
 });
 it.each(lods)("%s draws each full source-class surface within one real cell and has no duplicates",(lod)=>{
  const incident=new Set<string>(),all=new Survey(lod),total=drawKrasavinskayaWestCourt(all);
  expect(keys).toEqual(["x10-z13","x8-z12","x8-z13","x9-z12","x9-z13"]);expect(total).toBe(digest(all));
  for(const cell of keys){
   const b=bounds[cell]!,s=new Survey(lod),count=drawKrasavinskayaWestCourt(s,cell);
   expect(count).toBeGreaterThan(0);
   expect(shkolnayaObservedGroundBounds[cell as keyof typeof shkolnayaObservedGroundBounds]).toBeDefined();
   const integrated=new Survey(lod);drawShkolnayaObservedGround(integrated,cell);
   const surf=integrated.model().meshes.flatMap(m=>m.surfaces??[]);
   expect(surf.some(r=>r.part.includes("kondratovo.krasavinskaya.westcourtyard."))).toBe(true);
   for(const mesh of s.model().meshes){
    const y=mesh.material==="real-cities:roadWingTarmac"?.027:mesh.material==="real-cities:footwayLinkPaving"?.029:.018;
    expect(mesh.material).toMatch(/^real-cities:(roadWingTarmac|footwayLinkPaving|roadsideTurf)$/);
    const p=mesh.positions;
    for(let i=0;i<p.length;i+=9){
     const key=Array.from(p.subarray(i,i+9)).map(x=>x.toFixed(5)).join("/");
     expect(incident.has(key)).toBe(false);incident.add(key);
     for(let j=i;j<i+9;j+=3){expect(p[j]!).toBeGreaterThanOrEqual(b[0]);expect(p[j]!).toBeLessThanOrEqual(b[2]);expect(p[j+1]!).toBeCloseTo(y,5);expect(p[j+2]!).toBeGreaterThanOrEqual(b[1]);expect(p[j+2]!).toBeLessThanOrEqual(b[3]);}
    }
   }
  }
  expect(incident.size).toBe(total);
  expect(drawKrasavinskayaWestCourt(new Survey(lod),"x11-z15")).toBe(0);
 });
});
