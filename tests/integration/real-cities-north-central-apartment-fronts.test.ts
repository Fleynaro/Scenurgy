import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {surveyedHouse,type HouseReview} from "../../asset-packs/real-cities/perm/kondratovo/construction/surveyed-house";
import {houseFourEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/four-east";
import four from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/four-east.json";

const ring=four.parts[0]!.rings[0]!.map(p=>sourcePoint(four.anchorTile[1]!,p[0]!/four.units,p[1]!/four.units,four.anchorTile[0]!));
const wall="kondratovo.105891198.105891198.wall.0.";
const list=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));

describe("North-centre surveyed apartments",()=>{
 it("a missing or empty exterior recess keeps the former default buffers identical",()=>{
  const base:HouseReview={description:"control",fronts:{},sightings:[],
   unobserved:{family:"plain",bayM:3.4,wall:"pale",detail:"sill"}};
  const ideas=[base,{...base,wallRecesses:()=>[]}];
  for(const lod of ["near","mid","far"] as const){
   const out=ideas.map(design=>surveyedHouse(four,design).card.build({lod}));
   expect(out[0]).toEqual(out[1]);
  }
 });
 it("keeps the East house's eight plan corners, only original entrance and roof, at all three LODs",()=>{
  const roofId="kondratovo.105891198.105891198.roof";
  const expected=new Set(ring.map(q=>q.map(v=>Math.fround(v)).join(":")));
  for(const lod of ["near","mid","far"] as const)for(const mode of ["panorama","archive"] as const){
   const s=new Survey(lod),f=houseFourEast.place(s,mode); const found=new Set<string>();
   expect([f.sourceVolumes,f.anchoredDoors,f.archiveRoofMaxM,f.renderedRoofMaxM]).toEqual([1,1,15,15]);
   expect(list(s).filter(a=>/entry\..*\.leaf$/.test(a))).toEqual([wall+"5.entry.2576387.leaf"]);
   for(const a of s.model().meshes)for(const k of a.surfaces??[])if(k.part===roofId)
    for(const i of a.indices.slice(k.firstIndex,k.firstIndex+k.indexCount)){
     expect(a.positions[i*3+1]).toBe(15);
     found.add([a.positions[i*3]!,a.positions[i*3+2]!].join(":"));
    }
   expect(found).toEqual(expected);
  }
 });
 it("retains two columns of closed-back pockets and one east slab stack, with the original episode still separate",()=>{
  const a=ring[5]!,b=ring[6]!,m=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/m,dz=(b[1]-a[1])/m;
  for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod);houseFourEast.place(d);
   const p=list(d),front=p.filter(s=>s.startsWith(wall+"5.")),east=p.filter(s=>s.startsWith(wall+"4."));
   expect(front.filter(s=>s.includes(".recess.")&&s.endsWith(".back"))).toHaveLength(8);
   expect(east.filter(s=>s.endsWith(".slab"))).toHaveLength(4);
   expect(front.filter(s=>s.endsWith(".slab"))).toHaveLength(0);
   let count=0;
   for(const k of d.model().meshes)for(const sub of k.surfaces??[])if(sub.part.startsWith(wall+"5.recess.")&&sub.part.endsWith(".back")){
    for(const i of k.indices.slice(sub.firstIndex,sub.firstIndex+sub.indexCount)){
     const x=k.positions[3*i]!-a[0],z=k.positions[3*i+2]!-a[1];
     expect(Math.abs(x*(-dz)+z*dx)).toBeCloseTo(.84,4);
    }count++;
   }
   expect(count).toBe(8);
   const raw=new Survey(lod);houseFourEast.place(raw,"archive");expect(list(raw).some(s=>s.includes(".recess."))).toBe(false);
  }
 });
});
