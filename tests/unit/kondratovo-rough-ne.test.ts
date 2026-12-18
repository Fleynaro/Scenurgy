import {describe,expect,it} from "vitest";
import {northeastLoads,northeastPartialFacadeIds,northeastCardFor} from "../../asset-packs/real-cities/perm/kondratovo/rough-ne";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {addressLoads} from "../../asset-packs/real-cities/perm/kondratovo/stream/owners.generated";
import manifest from "../../asset-packs/real-cities/perm/kondratovo/stream-data/manifest.json";
import receipt from "../../asset-packs/real-cities/perm/kondratovo/rough-ne/owners.json";
import {house as tower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/4499845020";
import {house as hip} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580394984";
import {house as pair} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580384364";
import {house as fortyTwo} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/1580394794";
describe("NE survey district",()=>{
 it("owns exactly 57 previously unregistered joined house groups in one streaming cell each",()=>{
  expect(new Set(Object.keys(northeastLoads)).size).toBe(57);
  // These measured/previously owned groups existed in this region at the
  // survey cut. The integrated dispatcher is allowed to include the new 57
  // later; the invariant is that none shadow these original individual builders.
  const earlier=["1580387494","1580394464","1580618124","2003425807","3319951865","3319952095","3530479445",
    "3908350720","4137120736","4164971749","5065282076","57228551","6151909149","7091594176"];
  expect(earlier.filter(id=>!(id in addressLoads))).toEqual([]);
  expect(earlier.filter(id=>id in northeastLoads)).toEqual([]);
  expect(new Set([...earlier,...Object.keys(northeastLoads)]).size).toBe(71);
  expect(receipt.reduce((n,r)=>n+Number(r[5]),0)).toBe(70);
  expect(receipt.filter(r=>r[4]==="border")).toHaveLength(26);
  expect(northeastPartialFacadeIds).toHaveLength(5);
  expect([...northeastPartialFacadeIds].sort()).toEqual(receipt.filter(row=>row[7]==="partial").map(row=>row[0]).sort());
  for(const [id,,cell] of receipt){expect(manifest.filter(c=>c.owners.includes(String(id))).map(c=>c.id)).toEqual([cell]);}
 });
 it("exposes one independent, pack-local asset-browser builder per owner",async()=>{
  for(const id of Object.keys(northeastLoads)){const card=await northeastCardFor(id);expect(card?.id).toBe("kondratovo-draft-"+id);}
  expect(await northeastCardFor("unmapped")).toBeUndefined();
 });
 it("constructs an indexed physical exterior in all three LODs, without invented entrances",async()=>{
  for(const [id,load] of Object.entries(northeastLoads)){
   const place=await load();let far=0,near=0;
   for(const lod of ["near","mid","far"] as const){
    const s=new Survey(lod);place(s,"panorama");const {meshes}=s.model();
    expect(meshes.length,id).toBeGreaterThan(0);
    let tris=0;for(const m of meshes){tris+=m.indices.length/3;expect(m.positions.every(Number.isFinite),id).toBe(true);
     expect(m.surfaces!.every(t=>t.part.startsWith("kondratovo.ne."+id+".")),id).toBe(true);}
    if(lod==="far")far=tris;if(lod==="near")near=tris;
   }expect(near,id).toBeGreaterThanOrEqual(far);
  }
 });
 it("keeps literal archive top and source-bound roof footprint in the independently observed pitch option",()=>{
  const shell=new Survey("near");hip.place(shell,"archive");const photo=new Survey("near");hip.place(photo,"panorama");
  const bounds=(s:Survey)=>{const a=[Infinity,-Infinity,Infinity,-Infinity,Infinity,-Infinity];for(const m of s.model().meshes)for(let k=0;k<m.positions.length;k++){const i=k%3*2,v=m.positions[k]!;a[i]=Math.min(a[i]!,v);a[i+1]=Math.max(a[i+1]!,v);}return a;};
  const a=bounds(shell),b=bounds(photo);expect(a[3]).toBe(6);expect(b[3]).toBeGreaterThan(6.7);expect(b[3]).toBeLessThan(12);
  for(const i of [0,1,4,5])expect(Math.abs(a[i]!-b[i]!)).toBeLessThan(.10);
  expect(hip.spec.stations).toHaveLength(2);
 });
 it("preserves source/visual height modes for the two newly identified roof profiles",()=>{
   for (const [owner,sourceTop,lo,hi] of [[pair,8,11,16],[fortyTwo,6,11.1,15.7]] as const) {
     function top(mode:"archive"|"panorama"){const d=new Survey("mid");owner.place(d,mode);let y=0;
       for(const m of d.model().meshes)for(let k=1;k<m.positions.length;k+=3)y=Math.max(y,m.positions[k]!);return y;}
     expect(top("archive")).toBe(sourceTop);expect(top("panorama")).toBeGreaterThan(lo);expect(top("panorama")).toBeLessThan(hi);
     expect(owner.spec.stations).toHaveLength(3);
   }
 });
 it("uses actual visible tower wall indices at distance as well as Near without inventing access or changing its original roofs",()=>{
  expect(tower.source.parts.map(p=>p.h)).toEqual([48,3]);expect(tower.spec.stations).toHaveLength(3);
  const a=new Survey("far");tower.place(a,"panorama");const m=a.model().meshes;
  expect(m.some(q=>q.surfaces?.some(v=>v.part.includes("partialPhotoDistantBay")))).toBe(true);
  const close=new Survey("near");tower.place(close,"panorama");
  const sourceOnly=new Survey("near");tower.place(sourceOnly,"archive");
  const has=(s:Survey,k:string)=>s.model().meshes.some(q=>q.surfaces?.some(v=>v.part.includes(k)));
  for(const role of ["observedStoneStorey","observedDisplayTransom","observedVerticalReveal","observedBayMullion"]){
    expect(has(close,role)).toBe(true);expect(has(a,role)).toBe(false);expect(has(sourceOnly,role)).toBe(false);
  }
  for(const finish of ["real-cities:chalk","real-cities:russet","real-cities:glass2"])expect(m.some(q=>q.material===finish)).toBe(true);
 });
});
