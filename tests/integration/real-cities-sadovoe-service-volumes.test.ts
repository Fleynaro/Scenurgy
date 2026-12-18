import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {swDraftOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/draft-sw";
import {southwestDraft} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/draft-sw/builder";
import {nativeRectangle} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/draft-sw/verified-shell";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
const tile=data as unknown as AreaTile;
const owners=["1580511594","6984260190"] as const;
const source=(id:string)=>tile.buildings.find(o=>o.id===id)!;
describe("Kondratovo Sadovoe photographed service volumes",()=>{
 it.each(["near","mid","far"] as const)("leaves both former Archive-mode drafts identical at %s",lod=>{
  for(const id of owners){const a=new Survey(lod),b=new Survey(lod),g=source(id);
   swDraftOwners[id]!(a,g,"archive");southwestDraft({id,parts:{[id]:"structure"}})(b,g,"archive");
   expect(a.model()).toStrictEqual(b.model());
  }
 });
 it.each(["near","mid","far"] as const)("preserves the source ground polygon and distinct roof silhouettes at %s",lod=>{
  for(const [i,id] of owners.entries()){
   const s=new Survey(lod),g=source(id);swDraftOwners[id]!(s,g,"panorama");
   const model=s.model(),p=model.meshes.flatMap(m=>Array.from(m.positions)),
    tuples=p.reduce<number[][]>((a,x,k)=>{if(k%3===0)a.push([x,p[k+1]!,p[k+2]!]);return a;},[]);
   expect(Math.max(...tuples.map(q=>q[1]!))).toBeCloseTo(i===0?9.58:2.65,4);
   expect(tuples.every(q=>q.every(Number.isFinite))).toBe(true);
   const zero=tuples.filter(q=>Math.abs(q[1]!)<1e-6);
   for(const [x,z] of g.parts[0]!.polys[0]!.rings[0]!)
    expect(zero.some(([a,,b])=>Math.hypot(a!-x/100,b!-z/100)<.00005)).toBe(true);
   const tags=model.meshes.flatMap(m=>m.surfaces!.map(r=>r.part));
   expect(tags.some(t=>t.includes(".east.")&&/Door|Leaf/.test(t))).toBe(false);
   if(i===0)for(const d of ["north","south"]){
    expect(new Set(tags.filter(t=>t.includes("."+d+".blueLeaf"))).size).toBe(3);
    expect(tags).toContain("swDraft.g"+id+".p"+id+".west.landing");
    expect(tags).toContain("swDraft.g"+id+".p"+id+".west.stairFoot");
   }else{
    expect(tags.some(t=>/darkPanelFrame$/.test(t))).toBe(lod!=="far");
    expect(tags.filter(t=>/\.roof[01]$/.test(t))).toHaveLength(2);
   }
  }
 });
 it("chooses the same observed wall directions after an archive ring rotates or reverses",()=>{
  for(const id of owners){
   const g=source(id),p=g.parts[0]!,poly=p.polys[0]!,a=poly.rings[0]!,native=nativeRectangle(g,id)!;
   for(const b of [[...a.slice(2),...a.slice(0,2)],[...a].reverse()]){
    const flipped=nativeRectangle({...g,parts:[{...p,polys:[{...poly,rings:[b]}]}]},id)!;
    for(const dir of ["north","east","south","west"] as const){
     expect(flipped.walls[dir].a).toEqual(native.walls[dir].a);
     expect(flipped.walls[dir].b).toEqual(native.walls[dir].b);
     expect(flipped.walls[dir].normal).toEqual(native.walls[dir].normal);
    }
   }
  }
 });
});
