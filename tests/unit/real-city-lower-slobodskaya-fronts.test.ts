import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSlobodskayaSvetlaya,slobodskayaSvetlayaHouses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya";
import {lowerSlobodskayaFronts,placeLowerSlobodskayaFront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya/lower-street-front";
import {drawLowerSlobodskayaStreet,lowerSlobodskayaStreetSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya/lower-street-context";
import lower from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya/source.json";
import exterior from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
const faces=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const triangles=[...Object.values(lower.triangles).flat(),...Object.values(exterior.triangles).flat()];
const inRoad=(x:number,z:number)=>triangles.some(t=>{
 const signs=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return signs.every(v=>v>0)||signs.every(v=>v<0);
});
describe("The photographed lower Slobodskaya front",()=>{
 it("keeps four independent archive owners and only adds confirmed visual local details",()=>{
  const targets={1580411984:"observedGarageDoor",1580412004:"entryLanding",1580411904:"bayGlass",1580411914:"triangularAtticWindow"} as const;
  expect(Object.keys(lowerSlobodskayaFronts).sort()).toEqual(Object.keys(targets).sort());
  for(const [id,target] of Object.entries(targets)){
   const h=slobodskayaSvetlayaHouses[id as keyof typeof slobodskayaSvetlayaHouses],raw=new Survey("near"),revised=new Survey("near"),far=new Survey("far");
   const original=h.place(raw,"archive"),changed=placeLowerSlobodskayaFront(revised,id,h);placeLowerSlobodskayaFront(far,id,h);
   expect(original.sourceVolumes).toEqual(changed.sourceVolumes);expect(original.maxHeightM).toEqual(changed.maxHeightM);
   expect(parts(revised).some(k=>k.startsWith(`lowerReviewed${id}`)&&k.includes(target))).toBe(true);
   if(id==="1580412004"){
    const averageX=(tag:string)=>{
     const x=revised.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes(tag)).flatMap(r=>
      [...m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)].map(j=>m.positions[j*3]!)));
     return x.reduce((n,v)=>n+v,0)/x.length;
    };
    expect(averageX(".entryLanding")).toBeGreaterThan(averageX(".bayGlass")+.7);
   }
   expect(parts(raw).some(k=>k.startsWith("lowerReviewed"))).toBe(false);expect(parts(far).some(k=>k.startsWith(`lowerReviewed${id}.roof`))).toBe(true);
   expect(faces(far)).toBeLessThan(faces(revised));
  }
  const cap=new Survey("far"),normal=new Survey("near"),prior=new Survey("near"),hidden=new Survey("near");
  drawSlobodskayaSvetlaya(cap,undefined,true);expect(parts(cap).some(x=>x.startsWith("lowerReviewed"))).toBe(false);
  expect(drawSlobodskayaSvetlaya(normal)).toEqual(drawSlobodskayaSvetlaya(prior,undefined,false,true,false));
  expect(faces(normal)-faces(prior)).toBeLessThan(1500);
  expect(drawSlobodskayaSvetlaya(hidden,undefined,false,false).roadTriangles).toBe(faces(hidden));
 });
 it("keeps photo-derived street context in one cell and off the exact drivable surface",()=>{
  const near=new Survey("near"),far=new Survey("far"),other=new Survey("near");
  expect(drawLowerSlobodskayaStreet(near,"x7-z-7")).toEqual({lamps:2,gates:1,verges:1});
  expect(drawLowerSlobodskayaStreet(other,"x7-z-6")).toEqual({lamps:0,gates:0,verges:0});
  drawLowerSlobodskayaStreet(far,"x7-z-7");expect(faces(far)).toBeLessThan(faces(near));
  for(const a of [lowerSlobodskayaStreetSource.gate,...lowerSlobodskayaStreetSource.pole])expect(inRoad(a.x,a.z)).toBe(false);
  for(const mesh of near.model().meshes)for(let k=0;k<mesh.positions.length;k+=3){
   const [x,y,z]=mesh.positions.slice(k,k+3);expect(Number.isFinite(x!+y!+z!)).toBe(true);
   if(y!<.10)expect(inRoad(x!,z!)).toBe(false);
  }
 });
});
