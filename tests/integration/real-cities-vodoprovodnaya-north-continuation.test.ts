import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestPublicBranches} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-public-branches";
import {westDetstvaLoopEvidence as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/west-detstva-loop";
import {drawNorthernVodoprovodnaya,northernVodoprovodnayaBounds,northernVodoprovodnayaEvidence as receipt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/vodoprovodnaya-north-continuation";

const cross=(a:number[],b:number[],c:number[])=>(b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!);
const contains=([a,b,c]:number[][],p:number[])=>{
 const signs=[cross(a!,b!,p),cross(b!,c!,p),cross(c!,a!,p)];
 const area=Math.abs(cross(a!,b!,c!));
 return area>1e-8&&(signs.every(v=>v/area>=-.00001)||signs.every(v=>v/area<=.00001));
};
describe("northwest Vodoprovodnaya source continuation",()=>{
 it("continues the same ID through both precise source pages to a real at-grade T",()=>{
  const [east,west]=receipt.paths;
  expect(receipt.paths.map(({id,row,tile})=>[id,row,tile])).toEqual([["11853544",83,"15/21491/9900"],["11853544",31,"15/21490/9900"]]);
  expect(receipt.connection.priorAxis).toEqual(old.connections.north);
  expect(east!.axis[0]).toEqual(old.paths.find(p=>p.id==="11853544")?.axis.at(-1));
  expect(east!.axis.at(-1)).toEqual(receipt.connection.eastSeam);
  expect(west!.axis[0]).toEqual(receipt.connection.westSeam);
  expect(west!.axis.at(-1)).toEqual(receipt.connection.northT);
  expect(receipt.connection.northT).toEqual([182.804,1699.859]);
  expect(receipt.connection.northConnectingId).toBe("16102506");
  expect(receipt.connection.gapM).toBeCloseTo(.03966,5);
  expect(receipt.sourceLengthM).toBeCloseTo(219.34,2);
  expect(receipt.connection.oldSurfaceReusedM2).toBeCloseTo(28.507,3);
 });
 it("keeps the quantized tile seam physically connected and avoids coincident road triangles",()=>{
  const all=Object.values(receipt.cells).flat();
  const previous=Object.values(old.cells).flatMap(v=>[...v.gravel,...v.road]);
  expect(all).toHaveLength(24);
  expect(all.reduce((a,[v,w,x])=>a+Math.abs(cross(v!,w!,x!))/2,0)).toBeCloseTo(receipt.netNewAreaM2,0);
  for(const [a,b,c] of all){
   const center=[0,1].map(k=>(a![k]!+b![k]!+c![k]!)/3);
   expect(previous.some(t=>contains(t,center))).toBe(false);
  }
  const lines=receipt.paths.flatMap(r=>r.axis.slice(1).map((b,i)=>[r.axis[i]!,b] as const));
  for(const [a,b] of [...lines,[receipt.connection.eastSeam,receipt.connection.westSeam] as const]){
   for(const t of [.1,.25,.5,.75,.9]){
    const pos=a.map((v,k)=>v*(1-t)+b[k]!*t);
    expect([...all,...previous].some(r=>contains(r,pos))).toBe(true);
   }
  }
 });
 it("registers exactly one pavement owner per triangle at every detailed LOD",()=>{
  const keys=["x1-z17","x2-z16","x2-z17","x3-z15","x3-z16"];
  expect(Object.keys(northernVodoprovodnayaBounds)).toEqual(keys);
  for(const lod of ["near","mid","far"] as const){
   let count=0;
   for(const key of keys){
    const detail=new Survey(lod),overview=new Survey(lod);
    count+=drawNorthernVodoprovodnaya(detail,key);
    drawNorthwestPublicBranches(overview,key);
    const tags=overview.model().meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.part.includes("vodoprovodnaya.north."));
    expect(tags).toHaveLength(1);
    expect(tags[0]?.part.endsWith(key)).toBe(true);
   }
   expect(count).toBe(24);
  }
 });
});
