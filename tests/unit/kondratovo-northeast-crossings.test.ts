import {it,expect,describe} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northeastCrossings as sites,northeastCrossingCells as cells,drawNortheastRecordedCrossings as draw,northeastCrossingAxisIds as ids} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-kamskaya-crossings";
const triangleArea=(s:Survey,k?:string)=>{
 let ar=0;for(const m of s.model().meshes){const v=m.positions,ix=m.indices;for(let i=0;i<ix.length;i+=3){
 const a=ix[i]!*3,b=ix[i+1]!*3,c=ix[i+2]!*3;
 if(k){const parts=/^x(-?\d+)-z(-?\d+)$/.exec(k)!;
 for(const at of [a,b,c]){expect(v[at]!).toBeGreaterThanOrEqual(Number(parts[1])*96-1e-4);expect(v[at]!).toBeLessThanOrEqual((Number(parts[1])+1)*96+1e-4);
 expect(v[at+2]!).toBeGreaterThanOrEqual(Number(parts[2])*96-1e-4);expect(v[at+2]!).toBeLessThanOrEqual((Number(parts[2])+1)*96+1e-4);}}
 ar+=Math.abs((v[b]!-v[a]!)*(v[c+2]!-v[a+2]!)-(v[b+2]!-v[a+2]!)*(v[c]!-v[a]!))/2;
 }}return ar;
};
describe("Kamskaya observed public road paint",()=>{
 it("replaces only two photo-confirmed crossing axes and distinguishes counted from inferred bands",()=>{
  expect([...ids].sort()).toEqual(["4948630","4954355"]);expect(sites.map(s=>s.countConfidence)).toEqual(["resolved","inferred-spacing"]);
  expect(new Set(sites.map(s=>s.roadId))).toEqual(new Set(["13565979"]));expect(sites.every(s=>s.witness.length>=2)).toBe(true);
 });
 it("conserves painted area across both gameplay cells in all LODs, without duplicate faces or missing halves",()=>{
  expect([...cells].sort()).toEqual(["x2-z1","x2-z2"]);
  const physicalArea=sites.reduce((v,s)=>v+s.bands*s.barWidth*s.depth,0);
  for(const lod of ["near","mid","far"] as const){
   const whole=new Survey(lod);expect(draw(whole)).toBe(26);expect(triangleArea(whole)).toBeCloseTo(physicalArea,3);
   let split=0;for(const c of cells){const d=new Survey(lod);draw(d,c);split+=triangleArea(d,c);}
   expect(split).toBeCloseTo(triangleArea(whole),3);const empty=new Survey(lod);expect(draw(empty,"x3-z2")).toBe(0);
  }
 });
});