import {westKamskayaObservedFrontages} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawNorthwestHousing,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {northernVodoprovodnayaEvidence as prev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-north-continuation";
import {drawGarazhnayaKamskaya,garazhnayaKamskayaBounds,garazhnayaKamskayaEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/garazhnaya-kamskaya-link";

const cross=(a:number[],b:number[],c:number[])=>(b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!);
const contains=([a,b,c]:number[][],p:number[])=>{
 const signs=[cross(a!,b!,p),cross(b!,c!,p),cross(c!,a!,p)],area=Math.abs(cross(a!,b!,c!));
 return area>1e-8&&(signs.every(v=>v/area>=-.00001)||signs.every(v=>v/area<=.00001));
};
describe("west Garazhnaya and Kamskaya archive junction",()=>{
 it("continues two original public routes through exact native T nodes without a bridge",()=>{
  const [garage,kama]=ev.paths;
  expect(ev.paths.map(({id,row,tile})=>[id,row,tile])).toEqual([["16102506",23,"15/21490/9900"],["13565979",33,"15/21490/9900"]]);
  expect(garage!.axis.at(-1)).toEqual(prev.connection.northT);
  expect(garage!.axis[0]).toEqual(ev.connections.westKamskayaT);
  expect(kama!.axis.slice(1,-1)).toContainEqual(garage!.axis[0]);
  expect(garage!.lengthM).toBeCloseTo(719.068,3);
  expect(kama!.lengthM).toBeCloseTo(71.665,3);
  expect(ev.connections.existingPavementOverlapM2).toBeCloseTo(9.257,3);
  const road=Object.values(ev.cells).flat(),prior=Object.values(prev.cells).flat();
  expect(road).toHaveLength(87);
  expect(road.reduce((s,[a,b,c])=>s+Math.abs(cross(a!,b!,c!))/2,0)).toBeCloseTo(5386.545,0);
  for(const entry of ev.paths)for(let i=1;i<entry.axis.length;i++){
   const a=entry.axis[i-1]!,b=entry.axis[i]!;
   for(const t of [.1,.25,.5,.75,.9]){
    const p=a.map((v,k)=>v*(1-t)+b[k]!*t);
    expect([...road,...prior].some(tri=>contains(tri,p))).toBe(true);
   }
  }
 });
 it("adds each entire archive owner once, with unique part receipts and preserved signed height",()=>{
  const groups=Object.entries(ev.groups);
  expect(groups).toHaveLength(24);
  expect(groups.reduce((a,[,h])=>a+h.source.length,0)).toBe(26);
  expect(ev.sharedOwnersExcluded).toEqual([]);
  const inspected=new Map<string,Survey>();
  for(const [id,b] of groups){
   expect(northwestHousing[id]?.bounds).toEqual(b.bounds);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
   if(!inspected.has(b.owner)){
    const s=new Survey("near");drawNorthwestHousing(s,b.owner);inspected.set(b.owner,s);
   }
   const surfaces=inspected.get(b.owner)!.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes(".b"+id+"."));
   expect(surfaces.some(s=>s.part.endsWith(".roof"))).toBe(true);
   expect(surfaces.some(s=>/window|door|entrance/.test(s.part))).toBe(westKamskayaObservedFrontages.some(p=>p.id===id));
   expect(Math.max(...b.source.map(q=>Number(q[3])))).toBe(Math.max(...b.tops.map(t=>t[0]!)));
  }
 });
 it("attaches the 13 detailed stream cells at all LODs, including negative East indices",()=>{
  const keys=Object.keys(garazhnayaKamskayaBounds);
  expect(keys).toHaveLength(13);
  expect(keys).toContain("x-5-z13");
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const key of keys){
    const s=new Survey(lod),d=new Survey(lod);
    count+=drawGarazhnayaKamskaya(s,key);drawNorthwestPublicBranches(d,key);
    expect(d.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes("garazhnaya.kamskaya.")).map(s=>s.part)).toEqual(["kondratovo.garazhnaya.kamskaya."+key]);
   }
   expect(count).toBe(87);
  }
 });
});
