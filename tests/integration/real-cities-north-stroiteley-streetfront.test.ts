import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthStroiteleyVerge as draw,northStroiteleyVergeEvidence as e,northStroiteleyVergeBounds as b} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-stroiteley-streetfront";
import {paintNorthStroiteleyFace,northStroiteleyObservedIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-stroiteley-streetfront/facades";
import {northwestHousing,drawNorthwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
describe("Northern Stroiteley confirmed source frontage",()=>{
 it("tracks all 17 green or fence records and two independently placed poles",()=>{
   expect(e.source.filter(x=>x.tag==="vegetation")).toHaveLength(13);
   expect(e.source.filter(x=>x.tag==="fence_a")).toHaveLength(4);
   expect(Object.keys(b)).toHaveLength(4);
   const full=draw(new Survey("near"));
   expect(full).toEqual({sides:29,tops:121,poles:2,lamps:1});
   const pieces=Object.keys(b).map(k=>draw(new Survey("far"),k));
   for(const k of ["sides","tops","poles","lamps"] as const)expect(pieces.reduce((n,x)=>n+x[k],0)).toEqual(full[k]);
 });
 it("repairs only eleven exact source faces without duplicating building owners",()=>{
   expect(northStroiteleyObservedIds).toEqual(["1562720953","2030118336"]);
   let changed=0;
   for(const id of northStroiteleyObservedIds){
    const s=new Survey("near");
    for(const [i,w] of northwestHousing[id]!.walls.entries())if(paintNorthStroiteleyFace(s,id,i,w,[0,0]))changed++;
    expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>String(a.partType).endsWith("Glazing")||String(a.partType).endsWith("Glass"))).toBe(true);
   }
   expect(changed).toBe(11);
   // Neighboring expansions add owners to the district, which is not a
   // reason to fail this localized frontage regression.
   const cell=northwestHousing["2030118336"]!.owner;
   expect(drawNorthwestHousing(new Survey("far"),cell)).toBe(Object.values(northwestHousing).filter(h=>h.owner===cell).length);
   expect(paintNorthStroiteleyFace(new Survey("near"),"999",6,[0,3,0,0,6,0],[0,0])).toBe(false);
 });
});