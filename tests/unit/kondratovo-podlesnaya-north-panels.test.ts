import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPodlesnayaNorthPanels,drawPodlesnayaNorthPanelOverview,podlesnayaNorthPanelCards,podlesnayaNorthPanelMetrics as m,podlesnayaNorthPanelSource as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21493-9899/podlesnaya-north-paired-panels";
import {drawNortheastMulyankaOuter,mulyankaOuterCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
const visible=(s:Survey)=>s.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);

describe("Podlesnaya two complete northern panels",()=>{
 it("continues the source elevation and removes only the duplicated overlap in city mode",()=>{
  expect(podlesnayaNorthPanelCards.map(c=>c.id)).toEqual(["perm-kondratovo-archive-1594678606","perm-kondratovo-archive-1594678576"]);
  expect(src.homes["1594678606"].parts.map(p=>p.ref.tile)).toEqual(["15/21493/9900","15/21493/9899"]);
  expect(src.homes["1594678576"].parts).toHaveLength(1);
  expect(src.homes["1594678606"].seamM).toBeCloseTo(.03966,5);
  expect(m.hiddenOverlapM2).toBeCloseTo(1.48931,5);
  expect(m.exteriorAreaM2).toBeCloseTo(1219.25811,5);
  for(const g of Object.values(src.homes)){
   expect(g.wallTopM).toBe(27);
   expect(g.floors).toBe(9);
   for(const q of Object.values(g.faces)){
    expect(q.stations).toHaveLength(2); expect(Math.min(...q.frontM)).toBeGreaterThan(10);
   }
  }
  expect(m.owners["1594678576"].edges["2"].flat().length).toBeLessThanOrEqual(2);
 });
 it("streams both owners independently, keeps old archive filtering, and simplifies the diagram",()=>{
  const owners=["x21-z19","x21-z20"];
  const total=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");expect(drawPodlesnayaNorthPanels(s)).toBe(2);
   const p=s.model({}).meshes;
   expect(Math.max(...p.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBe(27);
   return p.reduce((n,q)=>n+q.indices.length/3,0);
  });
  expect(total[0]).toBeGreaterThan(total[1]!);
  expect(total[1]).toBeGreaterThan(total[2]!);
  expect(total[0]).toBeLessThan(2100);
  for(const [i,key] of owners.entries()){
   const s=new Survey("near");drawNortheastMulyankaOuter(s,key,false);
   const z=mulyankaOuterCellBounds[key]?.[3]??0;
   expect(z).toBeGreaterThan(i===0?1916:1962);
   expect(visible(s).some(p=>p.includes(i===0?"kondratovo.podlesnayaNorth.1594678606.":"kondratovo.podlesnayaNorth.1594678576."))).toBe(true);
   expect(visible(s).some(p=>p.includes(i!==0?"kondratovo.podlesnayaNorth.1594678606.":"kondratovo.podlesnayaNorth.1594678576."))).toBe(false);
  }
  const ov=new Survey("far");drawPodlesnayaNorthPanelOverview(ov);
  expect(visible(ov)).toHaveLength(2);
  expect(Math.max(...ov.model({}).meshes.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)))).toBeLessThan(.05);
 });
});
