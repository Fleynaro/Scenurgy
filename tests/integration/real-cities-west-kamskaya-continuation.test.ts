import {atticFrontage,drawAtticFrontage} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation/attic-frontage";
import {southKamskayaMarketEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/south-kamskaya-market";
import {hasWestKamskayaObservedOpenings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-observed-frontages";
import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {drawNorthwestHousing,northwestHousing,northwestHousingCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {garazhnayaKamskayaEvidence as prev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/garazhnaya-kamskaya-link";
import {drawWestKamskayaContinuation,westKamskayaContinuationBounds,westKamskayaContinuationEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-kamskaya-continuation";

const cross=(a:number[],b:number[],c:number[])=>(b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!);
const contains=([a,b,c]:number[][],p:number[])=>{
 const signs=[cross(a!,b!,p),cross(b!,c!,p),cross(c!,a!,p)],area=Math.abs(cross(a!,b!,c!));
 return area>1e-8&&(signs.every(v=>v/area>=-.00001)||signs.every(v=>v/area<=.00001));
};
describe("west Kamskaya continuation across its archive seam",()=>{
 it("keeps the photographed kerbless frontage clear of the signed carriageway and in its one stream cell",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
   const f=new Survey(lod),other=new Survey(lod);drawAtticFrontage(f,atticFrontage.owner);drawAtticFrontage(other,"x-3-z11");
   expect(other.model().meshes).toHaveLength(0);
   const meshes=f.model().meshes,surfaces=meshes.flatMap(m=>m.surfaces??[]);
   expect(surfaces.filter(p=>p.partType==="real-cities:observedBuffBrickGatePier")).toHaveLength(2);
   expect(surfaces.some(p=>p.partType==="real-cities:observedStreetGateLeaf")).toBe(true);
   const check=new Set<string>();
   for(const mesh of meshes)for(let i=0;i<mesh.positions.length;i+=3){
    const p=[mesh.positions[i]!,mesh.positions[i+2]!];if(check.has(p.join()))continue;check.add(p.join());
    expect(p[0]).toBeGreaterThan(-288);expect(p[0]).toBeLessThan(-192);expect(p[1]).toBeGreaterThan(960);expect(p[1]).toBeLessThan(1056);
    expect(ev.cells["x-3-z10"].some(t=>contains(t,p))).toBe(false);
   }
   counts.push(meshes.reduce((acc,m)=>acc+m.indices.length/3,0));
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);expect(counts[1]).toBeGreaterThan(counts[2]!);
 });
 it("continues the same native road ID across the ~40 mm page gap without extending beyond the archive",()=>{
  const [road]=ev.paths;
  expect(ev.paths.map(({id,row,tile})=>[id,row,tile])).toEqual([["13565979",79,"15/21490/9901"]]);
  expect(prev.paths.find(p=>p.id==="13565979")?.axis.at(-1)).toEqual(ev.connections.priorNorthCap);
  expect(road!.axis[0]).toEqual(ev.connections.southTileStart);
  expect(road!.axis.at(-1)).toEqual([101.213,588.397]);
  expect(road!.lengthM).toBeCloseTo(809.795,3);
  expect(ev.connections.capGapM).toBeCloseTo(.039664,6);
  expect(ev.connections.existingPavementOverlapM2).toBeCloseTo(.852,3);
  expect(ev.connections.junctionCandidatesNotDrawn.map(j=>j.row)).toEqual([45,46,48,67,70,72,76]);
  expect(ev.connections.junctionCandidatesNotDrawn.at(-1)?.gapM).toBeCloseTo(.001946,6);
  const patches=Object.values(ev.cells).flat(),prior=Object.values(prev.cells).flat();
  expect(patches).toHaveLength(74);
  expect(patches.reduce((s,[a,b,c])=>s+Math.abs(cross(a!,b!,c!))/2,0)).toBeCloseTo(6883.571,0);
  const segments=road!.axis.slice(1).map((b,i)=>[road!.axis[i]!,b] as const);
  for(const [a,b] of [...segments,[ev.connections.priorNorthCap,ev.connections.southTileStart] as const]){
   for(const t of [.1,.25,.5,.75,.9]){
    const p=a.map((n,k)=>n*(1-t)+b[k]!*t);
    expect([...patches,...prior].some(tri=>contains(tri,p))).toBe(true);
   }
  }
 });
 it("adds each entire local envelope once and keeps two earlier owners and the intended blank façades",()=>{
  const groups=Object.entries(ev.groups);
  expect(groups).toHaveLength(61);
  expect(groups.reduce((a,[,h])=>a+h.source.length,0)).toBe(66);
  expect(ev.sharedOwnersExcluded).toEqual(["1580153544","6457431192"]);
  const inspected=new Map<string,Survey>();
  for(const [id,b] of groups){
   expect(northwestHousing[id]?.bounds).toEqual(b.bounds);
   expect(northwestHousingCards.filter(v=>v.id.endsWith(id))).toHaveLength(1);
   if(!inspected.has(b.owner)){
    const s=new Survey("near");drawNorthwestHousing(s,b.owner);inspected.set(b.owner,s);
   }
   const surfaces=inspected.get(b.owner)!.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes(".b"+id+"."));
   expect(surfaces.some(s=>s.part.endsWith(".roof"))).toBe(true);
   expect(surfaces.some(s=>/window|door|entrance/.test(s.part))).toBe(hasWestKamskayaObservedOpenings(id)||id===southKamskayaMarketEvidence.id);
   expect(Math.max(...b.source.map(q=>Number(q[3])))).toBe(Math.max(...b.tops.map(t=>t[0]!)));
  }
 });
 it("registers the twelve detailed cells in each LOD without unexpected side-drive tags",()=>{
  const keys=Object.keys(westKamskayaContinuationBounds);
  expect(keys).toHaveLength(12);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const key of keys){
    const s=new Survey(lod),d=new Survey(lod);
    count+=drawWestKamskayaContinuation(s,key);drawNorthwestPublicBranches(d,key);
    expect(d.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes("west-kamskaya.continuation.")).map(s=>s.part)).toEqual(["kondratovo.west-kamskaya.continuation."+key]);
   }
   expect(count).toBe(74);
  }
 });
});
