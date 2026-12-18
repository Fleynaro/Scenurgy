import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaEntranceFrontages,shkolnayaFrontageEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground/entrance-frontages";
import {shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import patches from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground/frontage.generated.json";
import road from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-source-link/generated.json";
import walkway from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-public-footway-infill/generated.json";
type Vec=number[];
type CellSet=Record<string,{top:number[][][]}>;
const cells:Readonly<Record<string,CellSet>>=patches.cells;
const cross=(a:Vec,b:Vec,c:Vec)=>(b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!);
const xyzToXZ=(a:Vec[])=>a.map(v=>[v[0]!,v[2]!]);
/** A convex polygon intersection is used here as a projected area check;
 * identical shared edge endpoints contribute zero area. */
function intersection(input:Vec[],other:Vec[]){
 let poly=input;
 const winding=Math.sign(cross(other[0]!,other[1]!,other[2]!));if(!winding)return 0;
 for(let i=0;i<other.length&&poly.length;i++){
  const a=other[i]!,b=other[(i+1)%other.length]!,next:Vec[]=[];
  for(let j=0;j<poly.length;j++){
   const p=poly[j]!,q=poly[(j+1)%poly.length]!,dp=winding*cross(a,b,p),dq=winding*cross(a,b,q);
   if(dp>=0)next.push(p);
   if((dp<0&&dq>0)||(dp>0&&dq<0)){
    const fraction=dp/(dp-dq);
    next.push([p[0]!+(q[0]!-p[0]!)*fraction,p[1]!+(q[1]!-p[1]!)*fraction]);
   }
  }
  poly=next;
 }
 return Math.abs(poly.reduce((n,p,i)=>n+cross([0,0],p,poly[(i+1)%poly.length]!),0))/2;
}
describe("panorama Shkolnaya pedestrian frontage",()=>{
 it("uses only existing observed-ground cells and stable signed entrance identities",()=>{
  expect(Object.keys(cells)).toEqual(["x9-z11","x10-z11"]);
  expect(shkolnayaFrontageEvidence.homeEntrance.at).toEqual([895.62079,1111.08416]);
  expect(shkolnayaFrontageEvidence.panelEntrance.at).toEqual([995.62299,1089.49004]);
  expect(shkolnayaFrontageEvidence.shop).not.toHaveProperty("at");
  for(const [cell,parts] of Object.entries(cells)){
   const [w,s,e,n]=shkolnayaObservedGroundBounds[cell as keyof typeof shkolnayaObservedGroundBounds];
   for(const p of Object.values(parts))for(const tri of p.top)for(const [x,y,z] of tri){
    expect(x!/1000).toBeGreaterThanOrEqual(w!);expect(x!/1000).toBeLessThanOrEqual(e!);
    expect(z!/1000).toBeGreaterThanOrEqual(s!);expect(z!/1000).toBeLessThanOrEqual(n!);
    expect([120,132,190,250].includes(y!)||y!>=120&&y!<=250).toBe(true);
   }
  }
 });
 it("does not layer new tops on the existing road or exact source walkways",()=>{
  const existing=[...Object.values(road.cells),...Object.values(walkway.cells)].flatMap(p=>Object.values(p)).flat();
  const added=Object.values(cells).flatMap(p=>Object.values(p)).flatMap(p=>p.top).map(xyzToXZ);
  let overlap=0;
  for(const a of added)for(const b of existing)overlap+=intersection(a,b);
  for(const [i,a] of added.entries())for(const b of added.slice(i+1))overlap+=intersection(a,b);
  // Snap-to-millimetre boundaries can differ below the width of a single pixel.
  expect(overlap/1e6).toBeLessThan(.02);
  expect(added).toHaveLength(22);
 });
 it("rises continuously at the one observed ramp, with cheap Mid/Far",()=>{
  const ramp=patches.cells["x9-z11"].door571198ramp;
  const levels=new Set(ramp.top.flat().map(p=>p[1]));
  expect(levels).toEqual(new Set([120,250]));
  expect(ramp.rail.at(0)?.[1]).toBe(250);
  expect(ramp.rail.at(-1)?.[1]).toBe(132);
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),report=drawShkolnayaEntranceFrontages(s);
   expect(report.triangles).toBe(22);expect(report.rails).toBe(lod==="near"?1:0);
   expect(s.model().meshes.reduce((n,p)=>n+p.indices.length/3,0)).toBeLessThan(lod==="near"?170:41);
  }
  expect(drawShkolnayaEntranceFrontages(new Survey("near"),"x8-z10")).toEqual({triangles:0,rails:0});
 });
});
