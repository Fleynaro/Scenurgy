import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {paintKrasavinskayaConstructionFront,krasavinskayaConstructionFacadeEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/observed-krasavinskaya-construction-front/facades";

type Wall=Parameters<typeof paintKrasavinskayaConstructionFront>[3];
const lods=["near","mid","far"] as const;
describe("Krasavinskaya observed exterior fronts",()=>{
 it("binds only the twelve observed signed faces of the same three owners",()=>{
  expect(Object.keys(krasavinskayaConstructionFacadeEvidence)).toHaveLength(12);
  for(const [id,cell,heights] of [["6181375029","x10-z16",[20,24]],["6065137229","x9-z15",[3]],["5742912957","x9-z15",[3]]] as const){
   const q=northwestHousing[id]!;expect(q.owner).toBe(cell);expect(q.source.map(p=>p[3])).toEqual(heights);
   const s=new Survey("near");drawNorthwestHousing(s,cell);
   expect(s.model().meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("kondratovo.krasavinskaya.construction.b"+id))).toBe(true);
  }
  expect(paintKrasavinskayaConstructionFront(new Survey("near"),"6181375029",20,northwestHousing["6181375029"]!.walls[20] as unknown as Wall,[0,0])).toBe(false);
 });
 it.each(lods)("%s keeps all wall geometry within the original owner and slot heights",(lod)=>{
  for(const key of Object.keys(krasavinskayaConstructionFacadeEvidence)){
   const [id,index]=key.split(".") as [string,string],base=northwestHousing[id]!,w=base.walls[+index] as unknown as Wall;
   const s=new Survey(lod);expect(paintKrasavinskayaConstructionFront(s,id,+index,w,[0,0])).toBe(true);
   const [x,z,X,Z]=base.bounds,[lo,hi,a,b,A,B]=w,l=Math.hypot(A-a,B-b),dx=(A-a)/l,dz=(B-b)/l;
   for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
    const u=m.positions[i]!,y=m.positions[i+1]!,v=m.positions[i+2]!;
    expect(u).toBeGreaterThan(x-.0002);expect(u).toBeLessThan(X+.0002);expect(v).toBeGreaterThan(z-.0002);expect(v).toBeLessThan(Z+.0002);
    expect(y).toBeGreaterThanOrEqual(lo);expect(y).toBeLessThanOrEqual(hi);
    expect((u-a)*dz-(v-b)*dx).toBeGreaterThan(-.0002);
    expect((u-a)*dz-(v-b)*dx).toBeLessThan(lod==="near"?.361:lod==="mid"?.181:.011);
   }
  }
 });
 it("retains two distinct siding colors and reduces detailed fold geometry at distance",()=>{
  const sizes:number[]=[];
  for(const lod of lods){
   const s=new Survey(lod),q=northwestHousing["6181375029"]!;
   paintKrasavinskayaConstructionFront(s,"6181375029",30,q.walls[30] as unknown as Wall,[0,0]);
   sizes.push(s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0));
   for(const id of ["6065137229","5742912957"]){
    paintKrasavinskayaConstructionFront(s,id,0,northwestHousing[id]!.walls[0] as unknown as Wall,[0,0]);
   }
   expect(s.model().meshes.map(m=>m.material)).toEqual(expect.arrayContaining(["real-cities:agedBrownRibbedMetal","real-cities:marketWarmFascia"]));
  }
  expect(sizes[0]).toBeGreaterThan(sizes[1]!);expect(sizes[1]).toBeGreaterThan(sizes[2]!);
 });
});
