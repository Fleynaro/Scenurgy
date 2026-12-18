import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSportivnayaNikolskaya,sportivnayaNikolskayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya";
import {placeSlobodyNikolskayaCorner,slobodyNikolskayaCornerOwners as ids} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya/slobody-corner-fronts";
import {drawSlobodyNikolskayaPerimeter,slobodyNikolskayaPerimeterCells,slobodyNikolskayaPerimeterSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya/slobody-corner-perimeters";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sportivnaya-nikolskaya/source.json";
const parts=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces?.map(r=>r.part)??[]),tris=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const inRoad=(x:number,z:number)=>Object.values(source.triangles).flat().some(t=>{
 const s=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return s.every(v=>v>0)||s.every(v=>v<0);
});
describe("Previously unseen east corner observed from upper Slobodskaya",()=>{
 it("keeps identities and separates photos of two houses from the in-front pavilion and open carport",()=>{
  const type={1580411544:".observedGarageDoor",1580411584:".chimney",6457135072:".lightweightWall",6799063294:".carportSkin"} as const;
  expect(Object.keys(ids).sort()).toEqual(Object.keys(type).sort());
  for(const [id,p] of Object.entries(ids)){
   const a=new Survey("near"),f=new Survey("far"),raw=new Survey("near"),owner=houses[id as keyof typeof houses];
   expect(!!owner).toBe(true);expect(p.photos).toHaveLength(2);
   const unchanged=owner.place(raw,"archive"),changed=placeSlobodyNikolskayaCorner(a,id,owner);
   placeSlobodyNikolskayaCorner(f,id,owner);
   expect(unchanged.sourceVolumes).toBe(changed.sourceVolumes);expect(unchanged.maxHeightM).toBe(p.sourceHeight);
   const tag=`nikolskayaObserved${id}`;expect(parts(a).some(x=>x.startsWith(tag)&&x.includes(type[Number(id) as keyof typeof type]))).toBe(true);
   expect(parts(f).some(x=>x.startsWith(tag))).toBe(true);expect(parts(raw).some(x=>x.startsWith(tag))).toBe(false);
   if(p.kind==="pavilion")expect(parts(a).some(x=>x.endsWith(".openPavilionPost"))).toBe(true);
   if(p.kind==="open-carport")expect(parts(a).every(x=>!x.includes("publicMasonry")&&!x.includes("lightweightWall")&&!x.startsWith(`rough${id}.`))).toBe(true);
  }
  const overview=new Survey("far"),now=new Survey("near"),base=new Survey("near"),noHomes=new Survey("near");
  expect(drawSportivnayaNikolskaya(now)).toEqual(drawSportivnayaNikolskaya(base,undefined,false,true,false));
  drawSportivnayaNikolskaya(overview,undefined,true);expect(parts(overview).some(x=>x.startsWith("nikolskayaObserved"))).toBe(false);
  expect(tris(now)-tris(base)).toBeLessThan(800);
  expect(drawSportivnayaNikolskaya(noHomes,undefined,false,false).roadTriangles).toBe(tris(noHomes));
 });
 it("leaves the approximate side fences on the observed verges outside the surviving road polys",()=>{
  const near=new Survey("near"),other=new Survey("mid");
  expect(drawSlobodyNikolskayaPerimeter(near,slobodyNikolskayaPerimeterCells[0])).toEqual({fences:2,verges:1});
  expect(drawSlobodyNikolskayaPerimeter(other,"x8-z-7")).toEqual({fences:0,verges:0});
  expect(slobodyNikolskayaPerimeterSource.every(p=>p.photos.length===2)).toBe(true);
  for(const m of near.model().meshes)for(let i=0;i<m.positions.length;i+=3){
   const [x,y,z]=m.positions.slice(i,i+3);
   if(y!<.09)expect(inRoad(x!,z!)).toBe(false);
  }
 });
});
