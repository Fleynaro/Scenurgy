import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSuvorovaFrontage,suvorovaFrontageCellBounds as bounds,suvorovaFrontageCells as cells,suvorovaFrontageSource as layout} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/suvorova-frontage";
import old from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
const triCount=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const road=Object.values(layout.groups).flatMap(group=>"asphalt" in group?group.asphalt:[]);
const covered=(x:number,z:number)=>road.some(t=>{
 const s=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return s.every(v=>v>0)||s.every(v=>v<0);
});
describe("A second surveyed frontage on Suvorova",()=>{
 it("continues the source street and side road from existing coordinates",()=>{
  expect(layout.road).toEqual(["13565979","11852634"]);expect(layout.walk).toBe("6155426");expect(layout.junctionResidualM).toBeLessThan(.05);
  const seam=(id:string)=>old.streets.find(s=>s.id===id)?.lines?.[0]?.at(-1)?.map(x=>x/100);
  expect(layout.seams[0]).toEqual(seam(layout.road[0]!));expect(layout.seams[1]).toEqual(seam(layout.road[1]!));const walks=old.streets.find(s=>s.id===layout.walk)?.lines??[]; expect(walks.flatMap(line=>[line[0],line.at(-1)]).filter(Boolean).map(p=>p!.map(v=>v/100))).toContainEqual(layout.seams[2]);
  expect(layout.lengthsM[0]).toBeGreaterThan(140);expect(layout.lengthsM[1]).toBeGreaterThan(50);expect(layout.lengthsM[2]).toBeGreaterThan(85);
  expect(layout.widthsM[0]).toBeGreaterThan(11);expect(layout.widthsM[1]).toBeGreaterThan(6.7);
  expect(layout.seamWidthsM).toEqual([7.4,6.5,1.6]);expect(layout.taperM).toEqual([28,16]);
  const a=layout.seams[0]!,dx=.412,dz=-.911,x=a[0]!+dx*.6,z=a[1]!+dz*.6;
  expect(covered(x-dz*3.55,z+dx*3.55)).toBe(true);expect(covered(x-dz*4.05,z+dx*4.05)).toBe(false);
 });
 it("does not put the continuation verge or footway across the present drivable surface",()=>{
  const all=new Survey("near"),cap=new Survey("far"),t=drawSuvorovaFrontage(all);
  expect(t.roadTriangles).toBeGreaterThan(14);expect(t.footwayTriangles).toBeGreaterThan(6);expect(t.vergeTriangles).toBeGreaterThan(3);
  expect(drawSuvorovaFrontage(cap,undefined,true)).toEqual({roadTriangles:t.roadTriangles,footwayTriangles:0,vergeTriangles:0});
  const layerCount=cells.map(c=>{const s=new Survey("near");drawSuvorovaFrontage(s,c);return triCount(s);}).reduce((a,b)=>a+b,0);
  expect(layerCount).toBe(triCount(all));expect(Object.keys(bounds).sort()).toEqual([...cells].sort());
  for(const group of Object.values(layout.groups))if("verge" in group)for(const tri of group.verge){
   const x=tri.reduce((n,v)=>n+v[0]!,0)/3000,z=tri.reduce((n,v)=>n+v[1]!,0)/3000;expect(covered(x,z)).toBe(false);
  }
  expect(covered(layout.junction[0]!,layout.junction[1]!)).toBe(true);
 });
});
