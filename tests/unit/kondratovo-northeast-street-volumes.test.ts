import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {house as hip} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/6799776254";
import {house as kiosk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/rough-ne/4137120606";
import {house as flat} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/rough-ne/4123505952";
function inspected(d:Survey){
 const exterior=d.model().meshes,top=exterior.reduce((h,m)=>{
  for(let i=1;i<m.positions.length;i+=3)h=Math.max(h,m.positions[i]!);return h;
 },0);
 const parts=exterior.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
 return {top,parts,materials:exterior.map(x=>x.material)};
}
describe("small publicly visible northeast Kondratovo exterior volumes",()=>{
 it("registers three separate source geometry owners and no visible doorway claims",()=>{
  expect(new Set([hip,flat,kiosk].map(x=>x.source.id)).size).toBe(3);
  for(const [house,part,ink] of [[hip,"eastDarkFascia","fadedZincRoof"],[flat,"southExposedRoofFascia","shopCharcoal"],[kiosk,"westBlueField","darkBlue"]] as const){
   expect(house.source.parts).toHaveLength(1);
   expect(house.spec.stations?.length).toBeGreaterThanOrEqual(2);
   for(const lod of ["near","mid","far"] as const){
    const detail=new Survey(lod),source=new Survey(lod);house.place(detail,"panorama");house.place(source,"archive");
    const a=inspected(detail),s=inspected(source);
    expect(a.parts.some(q=>q.endsWith(part))).toBe(true);
    expect(a.parts.some(q=>/entry|door/i.test(q))).toBe(false);
    expect(a.materials).toContain("real-cities:"+ink);
    expect(s.parts.some(q=>q.endsWith(part))).toBe(false);
    expect(s.top).toBe(3);
    if(house===hip){expect(a.top).toBeGreaterThan(4);expect(a.top).toBeLessThan(4.4);}
    else expect(a.top).toBe(3);
   }
  }
 });
});
