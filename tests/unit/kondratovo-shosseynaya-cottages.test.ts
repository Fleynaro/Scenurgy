import { describe,expect,it } from "vitest";
import { Survey } from "../../asset-packs/real-cities/construction/observed-model";
import { northwestHousing } from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {drawShosseynayaObservedGable as gable,paintShosseynayaCladHip as hip,paintShosseynayaCottageFace} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/shosseynaya-cottage-frontages";

const area=(a:number,b:number,c:number,d:number,e:number,f:number)=>Math.abs((c-a)*(f-b)-(d-b)*(e-a))/2;
function sumRoof(s:Survey,part:string){
 let total=0,maxY=0;
 for(const m of s.model().meshes)for(const range of m.surfaces??[]){
  if(!range.part.endsWith(part))continue;
  for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i+=3){
   const xyz=[m.indices[i],m.indices[i+1],m.indices[i+2]].map(n=>n!*3);
   const v=Array.from(m.positions);
   const [a,b,c]=xyz as [number,number,number];
   total+=area(v[a]!,v[a+2]!,v[b]!,v[b+2]!,v[c]!,v[c+2]!);maxY=Math.max(maxY,v[a+1]!,v[b+1]!,v[c+1]!);
  }
 }
 return [total,maxY];
}
describe("Panorama-backed houses by Shosseynaya",()=>{
 it("covers the original unmeasured footprint without treating the photo height as an archive value",()=>{
  const shell=northwestHousing["1580367384"]!;
  expect(shell.walls).toHaveLength(0);
  const a=shell.plans.reduce((n,t)=>n+area(...t as [number,number,number,number,number,number]),0);
  const s=new Survey("near");expect(gable(s,"1580367384",[0,0])).toBe(true);
  const [b,h]=sumRoof(s,".roof");
  expect(b).toBeCloseTo(a,2);expect(h).toBeCloseTo(5.82,3);
  expect(gable(s,"2001223577",[0,0])).toBe(false);
 });
 it("keeps the hip roof on the existing six-metre plate and limits painting to signed front faces",()=>{
  const row=northwestHousing["2001223577"]!;
  const s=new Survey("mid");expect(hip(s,"2001223577",[0,0])).toBe(true);
  const a=row.tops.filter(t=>t[0]===6).reduce((n,t)=>n+area(...t.slice(1) as [number,number,number,number,number,number]),0);
  const [b,h]=sumRoof(s,".roof");expect(b).toBeCloseTo(a,2);expect(h).toBeCloseTo(7.18,3);
  const rowFace=row.walls[0]! as [number,number,number,number,number,number];
  expect(paintShosseynayaCottageFace(s,"2001223577",0,rowFace,[0,0])).toBe(true);
  expect(paintShosseynayaCottageFace(s,"2001223577",1,rowFace,[0,0])).toBe(false);
 });
});
