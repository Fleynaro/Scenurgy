import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import {drawKrasavinskayaNorthLinks,krasavinskayaNorthLinksEvidence as e,krasavinskayaNorthLinksBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-north-links";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-north-links/source.json";

const lods=["near","mid","far"] as const;
describe("Krasavinskaya northern public links",()=>{
 it("binds two real routes with vehicle lanes separate from the pedestrian middle and park mouth",()=>{
  expect(source.writtenRoads.map(q=>q.id)).toEqual(["7055675","2799948","15275246"]);
  expect(source.walks.map(q=>q.id)).toEqual(["9514239","17825728"]);
  expect(e.parkMouthReused).toBe(true);
  expect(Object.values(e.joinsM)).toEqual(Array(7).fill(0));
  expect(Object.values(e.uncoveredAxisM)).toEqual(Array(5).fill(0));
  expect(e.archiveGapM).toBeLessThan(.04);
  expect(Object.values(e.roadM).reduce((a,v)=>a+v,0)).toBeCloseTo(365.2465,3);
  expect(Object.keys(e.vegM2)).toHaveLength(8);
 });
 it.each(lods)("%s draws only its measured rectangles in six streaming cells without duplicate triangles",(lod)=>{
  const seen=new Set<string>(),whole=new Survey(lod),total=drawKrasavinskayaNorthLinks(whole);
  const tags=whole.model().meshes.flatMap(m=>m.surfaces??[]);
  expect(tags.some(a=>a.part.includes(".walk-9514239")&&a.partType==="real-cities:krasavinskayaNorthLinkWalk")).toBe(true);
  expect(tags.some(a=>a.part.includes("17825728"))).toBe(false);
  expect(Object.keys(bounds).sort()).toEqual(["x10-z14","x10-z15","x8-z14","x9-z14","x9-z15","x9-z16"]);
  for(const [cell,b] of Object.entries(bounds)){
   const s=new Survey(lod);drawKrasavinskayaNorthLinks(s,cell);
   const integr=new Survey(lod);drawShkolnayaObservedGround(integr,cell);
   expect(shkolnayaObservedGroundBounds[cell as keyof typeof shkolnayaObservedGroundBounds]).toBeDefined();
   expect(integr.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("kondratovo.krasavinskaya.northLink."))).toBe(true);
   for(const mesh of s.model().meshes){
    const y=mesh.material==="real-cities:roadsideTurf"?.018:mesh.material==="real-cities:footwayLinkPaving"?.029:.027;
    const p=mesh.positions;
    for(let i=0;i<p.length;i+=9){
     const key=Array.from(p.subarray(i,i+9)).map(x=>x.toFixed(5)).join("/");
     expect(seen.has(key)).toBe(false);seen.add(key);
     for(let j=i;j<i+9;j+=3){expect(p[j]!).toBeGreaterThanOrEqual(b[0]);expect(p[j]!).toBeLessThanOrEqual(b[2]);expect(p[j+1]!).toBeCloseTo(y,5);expect(p[j+2]!).toBeGreaterThanOrEqual(b[1]);expect(p[j+2]!).toBeLessThanOrEqual(b[3]);}
    }
   }
  }
  expect(seen.size).toBe(total);
 });
});
