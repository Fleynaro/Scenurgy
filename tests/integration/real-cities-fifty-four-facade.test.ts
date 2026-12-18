import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {houseFiftyFour,fiftyFourObservedFace} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/fifty-four";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/fifty-four.json";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";

const stem="kondratovo.1580478404.1580486834.";
type Set=ReturnType<Survey["model"]>;
function variant(lod:LOD,mode:"archive"|"panorama"){
 const survey=new Survey(lod),facts=houseFiftyFour.place(survey,mode);return {model:survey.model(),facts};
}
function points(model:Set,tag:string,strict=false){
 return model.meshes.flatMap(m=>(m.surfaces??[]).filter(r=>strict?r.part===tag:r.part.startsWith(tag)).flatMap(r=>
  Array.from({length:r.indexCount},(_,i)=>{const j=m.indices[r.firstIndex+i]!*3;return[m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const;})));
}
const stamps=(model:Set)=>new globalThis.Set(model.meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part)));
const area=(positions:ReturnType<typeof points>)=>{
 let a=0;
 for(let i=0;i<positions.length;i+=3){const p=positions[i]!,q=positions[i+1]!,r=positions[i+2]!;
  a+=Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))*.5;}
 return a;
};
describe("Kondratovo No. 54 observed exterior",()=>{
 it.each(["near","mid","far"] as const)("keeps the original base and the same archived and observed roof heights at %s",lod=>{
  const a=variant(lod,"archive"),b=variant(lod,"panorama");
  expect(points(b.model,stem+"base",true)).toStrictEqual(points(a.model,stem+"base",true));
  const A=points(a.model,stem+"roof",true),B=points(b.model,stem+"roof",true);
  expect(area(B)).toBeCloseTo(area(A),4);
  expect(Math.max(...B.map(p=>p[1]))).toBeCloseTo(9.35,3);
  expect(Math.min(...B.map(p=>p[1]))).toBeCloseTo(4.65,3);
  expect(A.every(p=>p[1]===6)).toBe(true);
  expect(b.facts.anchoredDoors).toBe(0);
  expect(a.facts.sourceDoorAnchors).toBe(0);
 });
 it("lays the corrected ridge parallel to the measured long, unmoved archive wall",()=>{
  const result=variant("near","panorama");
  const high=points(result.model,stem+"roof",true).filter(p=>p[1]>9.3499);
  expect(high.length).toBeGreaterThan(5);
  const a=high[0]!,n=fiftyFourObservedFace.across;
  for(const p of high)expect((p[0]-a[0])*n[0]+(p[2]-a[2])*n[1]).toBeCloseTo(0,4);
  const [v,w]=source.parts[0]!.rings[0]!.slice(2,4).map(([x,z])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!));
  expect((w![0]-v![0])*n[0]+(w![1]-v![1])*n[1]).toBeCloseTo(0,6);
  expect(fiftyFourObservedFace.sourceViews).toHaveLength(5);
 });
 it("draws only the two confirmed faces, with distinct glazed sections and attached gallery elements",()=>{
  const result=variant("near","panorama"),archive=variant("near","archive");
  const ids=stamps(result.model),original=stamps(archive.model),facade=stem+"wall.0.2.",attic=stem+"wall.0.11.";
  expect(ids.has(facade+"galleryDeck")).toBe(true);
  expect(ids.has(facade+"galleryTallCase")).toBe(true);
  expect(ids.has(facade+"gallerySash.0.casing")).toBe(true);
  expect(ids.has(facade+"gallerySash.1.casing")).toBe(true);
  expect([...ids].filter(k=>k.startsWith(attic+"atticCase."))).toHaveLength(2);
  const shade=stem+"exterior.";
  expect([...ids].filter(k=>k.includes(".gallery")&&!k.startsWith(facade)&&!k.startsWith(shade))).toHaveLength(0);
  const canopy=points(result.model,shade+"eaveSlope",true);
  expect(canopy).toHaveLength(6);
  expect(archive.model.meshes.every(m=>m.surfaces!.every(r=>!r.part.startsWith(shade)))).toBe(true);
  expect([...ids].filter(k=>k.includes(".atticCase.")&&!k.startsWith(attic))).toHaveLength(0);
  expect([...original].filter(k=>k.includes("galleryTallCase")||k.includes("atticCase"))).toHaveLength(0);
  const A=points(result.model,facade+"galleryDeck",true),P=points(result.model,facade+"field",true),n=fiftyFourObservedFace.across;
  const X=(p:readonly number[])=>p[0]!*n[0]+p[2]!*n[1];
  expect(Math.min(...A.map(X))).toBeCloseTo(Math.max(...P.map(X)),4);
  expect(Math.max(...A.map(X))-Math.min(...A.map(X))).toBeCloseTo(.92,4);
  expect(Math.min(...canopy.map(X))).toBeCloseTo(Math.max(...P.map(X)),4);
  expect(Math.max(...canopy.map(X))-Math.min(...canopy.map(X))).toBeCloseTo(1.04,4);
  const posts=points(result.model,shade+"galleryPier.");
  expect(Math.min(...posts.map(p=>p[1]))).toBeCloseTo(Math.max(...A.map(p=>p[1])),3);
 });
});
