import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaFieldJunction as draw,suvorovaFieldJunctionBounds as bounds,suvorovaFieldJunctionCells as cells,suvorovaFieldJunctionSource as now} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-field-junction";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-frontage/layout.json";
const faces=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const points=(layer:string)=>Object.values(now.groups).flatMap(group=>(group as unknown as Record<string,number[][][]>)[layer]??[]);
const contains=(tris:number[][][],x:number,z:number)=>tris.some(t=>{
 const s=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return s.every(v=>v>0)||s.every(v=>v<0);
});
describe("The photographed Suvorova field junction",()=>{
 it("continues the real coordinate chain without inventing street links or painting the aligned archive footpath across traffic",()=>{
  expect(now.sourceIds).toEqual(["13565979","3642986","18357094"]);expect(now.main[0]).toEqual(before.end);
  expect(now.widths[0]).toBe(before.widthsM[0]);expect(now.lengths[0]).toBeGreaterThan(145);expect(now.lengths[1]).toBeGreaterThan(195);
  expect(now.junctionResidualM).toBeLessThan(.06);expect(now.photo).toHaveLength(6);
  const road=points("asphalt"),fork=points("gravel");
  expect(contains(road,now.branch[0]![0]!,now.branch[0]![1]!)).toBe(true);
  expect(fork.some(t=>t.some(v=>Math.hypot(v[0]!/1000-now.branch[0]![0]!,v[1]!/1000-now.branch[0]![1]!)<7))).toBe(true);
  expect(points("trail")).toHaveLength(0);
  for(const tri of [...points("shoulder"),...points("verge"),...fork]){
   const x=tri.reduce((n,v)=>n+v[0]!,0)/3000,z=tri.reduce((n,v)=>n+v[1]!,0)/3000;
   expect(contains(road,x,z)).toBe(false);
  }
 });
 it("keeps materials and brush in their one LOD owner and a light public overview",()=>{
  const n=new Survey("near"),f=new Survey("far"),o=new Survey("far");const all=draw(n),far=draw(f),overview=draw(o,undefined,true);
  expect(all.gravel).toBeGreaterThan(10);expect(all.shoulder).toBeGreaterThan(2);expect(all.brush).toBeGreaterThan(0);
  expect(overview.asphalt).toBe(all.asphalt);expect(overview.gravel).toBe(all.gravel);expect(overview.brush).toBe(0);expect(overview.verge).toBe(0);
  expect(far.brush).toBe(0);expect(faces(f)).toBeLessThan(faces(n));expect(faces(n)).toBeLessThan(4000);
  const per=cells.reduce((nd,cell)=>{const scene=new Survey("near");draw(scene,cell);return nd+faces(scene);},0);
  expect(per).toBe(faces(n));expect(Object.values(bounds).every(v=>v.every(Number.isFinite))).toBe(true);
 });
});
