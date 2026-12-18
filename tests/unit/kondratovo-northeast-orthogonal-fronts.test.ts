import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {house as school} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1984739701";
import {house as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/4499845020";
import {towerStreetReturnFaces} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-tower-street/sunward-return";
import {observedNorthBlockFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1984739701-north";
const summary=(s:Survey,prefix:string)=>{
 let tris=0,roofTop=0,roofArea=0;const admitted=new Set<string>();
 for(const m of s.model().meshes)for(const r of m.surfaces??[]){
  if(r.part.includes(prefix)){tris+=r.indexCount/3;admitted.add(r.part);}
  if(!r.part.endsWith(".roof"))continue;
  const p=m.positions,k=m.indices;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
   const a=k[i]!*3,b=k[i+1]!*3,c=k[i+2]!*3;roofTop=Math.max(roofTop,p[a+1]!,p[b+1]!,p[c+1]!);
   roofArea+=Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[b+2]!-p[a+2]!)*(p[c]!-p[a]!))*.5;
  }
 }
 return {tris,admitted,roofTop,roofArea};
};
describe("orthogonally reconciled exterior elevations",()=>{
 it("ties every assembly to its own existing exterior wall and records alternate viewpoints",()=>{
  for(const [owner,fronts] of [[tower,towerStreetReturnFaces],[school,[observedNorthBlockFront]]]as const){
   expect(owner.spec.secondaryStations).toHaveLength(4);
   const ids=new Set<string>();
   for(const front of fronts){
    const part=owner.source.parts.find(x=>x.id===front.part),key=front.part+"/"+front.edge;
    expect(part).toBeDefined();expect(part!.polys[0]!.rings[0]!.length).toBeGreaterThan(front.edge);expect(ids.has(key)).toBe(false);ids.add(key);
    for(const [, ,a,b,min,max,relief] of front.bands){
     expect(a).toBeGreaterThanOrEqual(0);expect(b).toBeLessThanOrEqual(1);
     expect(b).toBeGreaterThan(a);expect(max).toBeGreaterThan(min);
     expect(max).toBeLessThanOrEqual(part!.h!);expect(relief??0).toBeLessThanOrEqual(.16);
    }
   }
  }
 });
 it("keeps all source roof polygons, uses existing finishes, and fades window subdivisions with distance",()=>{
  for(const [owner,prefix,profile] of [[tower,"sunward",48],[school,"northEastOrangeCourse",6]]as const){
   const raw=new Survey("near"),near=new Survey("near"),far=new Survey("far");
   owner.place(raw,"archive");owner.place(near,"panorama");owner.place(far,"panorama");
   const arc=summary(raw,prefix),d=summary(near,prefix),f=summary(far,prefix);
   expect(arc.tris).toBe(0);
   expect(arc.roofTop).toBe(profile);expect(d.roofTop).toBe(profile);expect(f.roofTop).toBe(profile);
   expect(d.roofArea).toBeCloseTo(arc.roofArea,5);expect(f.roofArea).toBeCloseTo(arc.roofArea,5);
   expect(d.tris).toBeGreaterThan(0);expect(f.tris).toBeGreaterThan(0);
   if(owner===tower)expect(f.tris).toBeLessThan(d.tris/3);
   expect(near.model().meshes.every(m=>!m.emission&&!m.surfaceMap&&m.material!=="real-cities:kamskayaDisplayGlass")).toBe(true);
   expect(near.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("mappedResidentialEntry"))).toBe(false);
  }
  const s=new Survey("near");tower.place(s,"panorama");
  expect(summary(s,"sunwardPodiumFascia").tris).toBeGreaterThan(16);
  expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(x=>x.part.includes("observedStoneStorey"))).toBe(true);
 });
});
