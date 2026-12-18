import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawCentralSlobodskaya,centralSlobodskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya";
import {placeSvetlayaCornerFront,drawSvetlayaCornerApproach,svetlayaCornerApproachSource,svetlayaCornerFrontEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/svetlaya-corner-front";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/slobodskaya-svetlaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]);
const distance=(x:number,z:number,a:number[],b:number[])=>{
 const X=a[0]!/1000,Z=a[1]!/1000,d=b[0]!/1000-X,e=b[1]!/1000-Z,t=Math.max(0,Math.min(1,((x-X)*d+(z-Z)*e)/(d*d+e*e)));
 return Math.hypot(x-X-d*t,z-Z-e*t);
};
describe("Svetlaya corner photo fronts",()=>{
 it("keeps the original source volumes while separating the cottage and the open-sided canopy",()=>{
  for(const [id,p] of [["1580412174",houses["1580412174"]],["6763974744",houses["6763974744"]]] as const){
   for(const lod of ["near","mid","far"] as const){
    const pic=new Survey(lod),strict=new Survey(lod),a=placeSvetlayaCornerFront(pic,id,p),b=p.place(strict,"archive");
    expect(a?.sourceVolumes).toBe(b.sourceVolumes);
    expect(a?.sourceHeights).toBe(b.sourceHeights);
    for(const k of svetlayaCornerFrontEvidence.fronts[id])expect(Number.isFinite(k[0]+k[1])).toBe(true);
    expect(parts(pic).some(x=>x.startsWith("svetlayaFront."+id))).toBe(true);
    expect(parts(strict).every(x=>!x.includes("svetlayaFront"))).toBe(true);
    if(id==="6763974744")expect(parts(pic).every(x=>!x.startsWith("rough"+id))).toBe(true);
   }
  }
 });
 it("shows balcony, rooflights and the apron only on the correct observed stream cell",()=>{
  const near=new Survey("near"),overview=new Survey("far"),raw=new Survey("near"),other=new Survey("mid");
  const cell=svetlayaCornerApproachSource.cell;
  const summary=drawCentralSlobodskaya(near,cell);
  expect(drawCentralSlobodskaya(raw,cell,false,true,false)).toEqual(summary);
  drawCentralSlobodskaya(overview,cell,true);
  drawCentralSlobodskaya(other,"x7-z-5");
  for(const name of ["observedGlazedLoggia","roofLight","brickScreen","svetlayaCornerApproach"])expect(parts(near).some(p=>p.includes(name))).toBe(true);
  for(const m of [overview,raw,other])expect(parts(m).every(p=>!p.includes("svetlayaFront")&&!p.includes("svetlayaCornerApproach"))).toBe(true);
 });
 it("terminates the measured-width apron on the existing road edge without drawing over it",()=>{
  const s=new Survey("near"),{apron}=svetlayaCornerApproachSource;
  expect(drawSvetlayaCornerApproach(s,"x7-z-6")).toEqual({aprons:1});
  const roads=Object.values(source.triangles).flat();
  for(const [x,z] of apron.slice(2)){
   expect(Math.min(...roads.flatMap(t=>t.map((a,i)=>distance(x,z,a,t[(i+1)%3]!))))).toBeLessThan(.001);
  }
  for(const m of s.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   const x=m.positions[i]!,z=m.positions[i+2]!;
   expect(roads.some(t=>{
    const d=t.map((a,j)=>{const b=t[(j+1)%3]!;return ((b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!))/1e6});
    return d.every(n=>n>.001)||d.every(n=>n<-.001);
   })).toBe(false);
  }
 });
});
