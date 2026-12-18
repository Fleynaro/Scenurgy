import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,northwestHousingCards,drawNorthwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {paintShkolnayaCorner,shkolnayaCornerEvidence as profiles} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/shkolnaya-corner-frontages";

const tol=.00005;
describe("photographed Shkolnaya corner at No. 4 and 4A",()=>{
 it("selects just five existing planes without touching the assigned owners or heights",async()=>{
  expect(Object.keys(profiles).sort()).toEqual(["1580105934.16","1580105934.25","1985612221.0","1985612221.1","1985612221.5"]);
  for(const [id,cell,heights] of [["1985612221","x9-z12",[6]],["1580105934","x9-z11",[18,36]]] as const){
   const h=northwestHousing[id]!;
   expect(h.owner).toBe(cell);
   expect(h.source.map(p=>p[3])).toEqual(heights);
   const asset=northwestHousingCards.find(c=>c.id.endsWith(id))!;
   const [near,mid,far]=await Promise.all([asset.build({lod:"near"}),asset.build({lod:"mid"}),asset.build({lod:"far"})]);
   const box=(model:typeof near)=>{
    const p=model.meshes.flatMap(m=>Array.from(m.positions));
    return [0,1,2].flatMap(k=>{const values=p.filter((_,i)=>i%3===k);return [Math.min(...values),Math.max(...values)];});
   };
   expect(box(near)).toEqual(box(far));expect(box(mid)).toEqual(box(far));
   const emitted=(model:typeof near)=>model.meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("shkolnaya.corner."+id));
   expect(emitted(near)&&emitted(mid)).toBe(true);expect(emitted(far)).toBe(false);
   const streamed=new Survey("near");drawNorthwestHousing(streamed,cell);
   expect(emitted(streamed.model())).toBe(true);
  }
 });
 it("keeps disjoint geometry in each original plane with no literal shop signage or new entries",()=>{
  for(const key of Object.keys(profiles)){
   const [id,index]=key.split("."),raw=northwestHousing[id!]!.walls[+index!]!;
   const [lo,hi,x,z,X,Z]=raw as [number,number,number,number,number,number],dx=X-x,dz=Z-z,length=Math.hypot(dx,dz);
   const s=new Survey("near");expect(paintShkolnayaCorner(s,id!,+index!,[lo,hi,x,z,X,Z],[x,z])).toBe(true);
   const rectangles=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(p=>{
    const ids=Array.from(m.indices.subarray(p.firstIndex,p.firstIndex+p.indexCount));
    const u=ids.map(i=>(m.positions[i*3]!*dx+m.positions[i*3+2]!*dz)/length),y=ids.map(i=>m.positions[i*3+1]!);
    for(const i of ids)expect(Math.abs(m.positions[i*3]!*dz-m.positions[i*3+2]!*dx)/length).toBeLessThan(tol);
    expect(p.part).not.toMatch(/logo|signedDoor|publicEntrance|doorInteraction/i);
    return [Math.min(...u),Math.min(...y),Math.max(...u),Math.max(...y)] as const;
   }));
   expect(rectangles.reduce((sum,[a,b,c,d])=>sum+(c-a)*(d-b),0)).toBeCloseTo(length*(hi-lo),3);
   for(const [i,[a,b,c,d]] of rectangles.entries())for(const [e,f,g,h] of rectangles.slice(i+1))
    if(Math.min(c,g)-Math.max(a,e)>tol)expect(Math.min(d,h)-Math.max(b,f)).toBeLessThanOrEqual(tol);
  }
 });
});
