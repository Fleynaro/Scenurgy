import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {yablokovaHousingStrip as homes} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/index";
import {artemyevskayaPublicShell as shop} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell/index";
import {shkolnayaObservedFacadeProfiles as evidence,drawObservedShkolnayaFacade} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/shkolnaya-observed-facades";

const wrappers=[homes[0],homes[1],shop] as const;
const extents=(s:Survey)=>{
 const v=s.model().meshes.flatMap(m=>Array.from(m.positions)),range=(axis:number)=>{const a=v.filter((_,i)=>i%3===axis);return [Math.min(...a),Math.max(...a)];};
 return [range(0),range(1),range(2)];
};
const keys=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
describe("Public Shkolnaya apartment and retail elevations",()=>{
 it("keeps the original street profiles, physical heights and roofs, without transferring added observations to Far",()=>{
  expect(Object.keys(evidence)).toHaveLength(3);expect(Object.values(evidence).every(v=>v.refs.length===2)).toBe(true);
  for(const [i,a] of wrappers.entries()){
   const archive=new Survey("near"),detailed=new Survey("near"),far=new Survey("far");
   const u=a.place(archive)!,v=a.placeBase(detailed)!,f=a.placeBase(far)!;
   expect(v.maxM).toBe(u.maxM);expect(v.observedWalls).toBe(i===0?5:1);expect(f.observedWalls).toBe(0);
   expect(extents(detailed)).toEqual(extents(archive));
   expect(keys(detailed).some(k=>k.includes(".observed."))).toBe(true);
   expect(keys(far).some(k=>k.includes(".observed."))).toBe(false);
  }
  const s=new Survey("near");shop.placeBase(s);
  expect(keys(s).some(k=>k.includes("greenStorefrontFascia"))).toBe(true);
  expect(keys(s).some(k=>k.includes("sourceEntranceLeaf"))).toBe(false);
  const a=new Survey("near");homes[0].placeBase(a);expect(keys(a).filter(k=>k.includes("sourceEntranceLeaf"))).toHaveLength(4);
  const b=new Survey("near");homes[1].placeBase(b);expect(keys(b).filter(k=>k.includes("sourceEntranceLeaf"))).toHaveLength(6);
 });
 it("partitions the observed planes exactly without overlapping apertures, ledges or glass",()=>{
  for(const [key,h,w] of [["1562720968.p0.f1.1.1",27,64],["1562720972.p0.f0.6.1",21,131],["4555975471.p0.f0.6.1",6,20]] as const){
   const s=new Survey("near");drawObservedShkolnayaFacade(s,{id:"test.wall",key,a:[0,0],b:[w,0],outward:[0,-1],floor:0,height:h,entries:[7,35,65]});
   const rects=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>{
    const ids=Array.from(m.indices.subarray(p.firstIndex,p.firstIndex+p.indexCount)),x=ids.map(i=>m.positions[i*3]!),y=ids.map(i=>m.positions[i*3+1]!);
    return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)] as const;
   }));
   expect(rects.reduce((sum,[a,b,c,d])=>sum+(c-a)*(d-b),0)).toBeCloseTo(w*h,3);
   for(const [i,[a,b,c,d]] of rects.entries())for(const [e,f,g,h] of rects.slice(i+1))
    if(Math.min(c,g)-Math.max(a,e)>2e-5)expect(Math.min(d,h)-Math.max(b,f)).toBeLessThanOrEqual(2e-5);
  }
 });
});