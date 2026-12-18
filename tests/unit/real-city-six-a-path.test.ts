import {expect,it} from "vitest";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {buildSurfaces,type StreetLod} from "../../asset-packs/real-cities/perm/kondratovo/street-surface";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/survey";
import {drawSixAPublicApproach,finishedApproach,placeSixAPublicFixtures,sourceWalkKeeps} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/six-a-continuity/landing";
import {Survey,type XYZ,type XZ} from "../../asset-packs/real-cities/construction/observed-model";

type Tri=readonly[XYZ,XYZ,XYZ];
function faces(mesh:GalleryMesh,start=0,count=mesh.indices.length):Tri[]{
 const at=(i:number):XYZ=>[mesh.positions[i*3]!,mesh.positions[i*3+1]!,mesh.positions[i*3+2]!];
 const out:Tri[]=[];
 for(let i=start;i<start+count;i+=3)out.push([at(mesh.indices[i]!),at(mesh.indices[i+1]!),at(mesh.indices[i+2]!)]);
 return out;
}
function yAt(p:XZ,t:Tri):number|undefined{
 const [a,b,c]=t,det=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
 if(Math.abs(det)<1e-7)return;
 const x=p[0]-c[0],z=p[1]-c[2],u=((b[2]-c[2])*x+(c[0]-b[0])*z)/det,v=((c[2]-a[2])*x+(a[0]-c[0])*z)/det;
 const w=1-u-v;
 if(Math.min(u,v,w)<-.0015)return;
 return u*a[1]+v*b[1]+w*c[1];
}
const max=(p:XZ,list:readonly Tri[])=>Math.max(...list.map(z=>yAt(p,z)??-Infinity));
const originalWalk="perm/kondratovo/road-10020422-0-0", originalDrive="perm/kondratovo/road-10644969-0-0";
const local=(m:GalleryMesh,parts:readonly string[])=>m.surfaces?.filter(s=>parts.some(k=>s.part==="karlmarx6a.public.footway."+k))
 .flatMap(s=>faces(m,s.firstIndex,s.indexCount))??[];

it("lowers the false step without changing either original route or the visible drive itself",()=>{
 const snapshot=JSON.stringify(survey.objects),noEvidence={...survey,sourceSha256:"unreviewed"};
 const initial=buildSurfaces(noEvidence,"streets"),result=buildSurfaces(survey,"streets");
 for(const key of [originalDrive,"perm/kondratovo/road-14280480-0-0","perm/kondratovo/road-11852634-0-0"])
  expect(result.meshes.find(m=>m.part===key)).toEqual(initial.meshes.find(m=>m.part===key));
 expect(JSON.stringify(survey.objects)).toBe(snapshot);
 const old=initial.meshes.find(m=>m.part===originalWalk)!,unchanged=result.meshes.find(m=>m.part===originalWalk)!;
 const at:XZ=[-25.4,-85.21],drive=result.meshes.find(m=>m.part===originalDrive)!;
 expect(max(at,faces(old))).toBeCloseTo(.081,4);
 expect(max(at,faces(unchanged))).toBe(-Infinity);
 expect(max(at,faces(drive))).toBeCloseTo(.026,4);
 expect(max(at,result.meshes.flatMap(m=>local(m,["walk","flushLip"])))).toBe(-Infinity);
 expect(initial.facts?.["sixAStreetLevelLipsM2"]).toBeUndefined();
});
it("joins both original lips and carries a valid walking surface across the roadway",()=>{
 const out=buildSurfaces(survey,"streets");const pts=out.meshes.flatMap(m=>local(m,["walk","flushLip"]));
 const allWithDrive=[...pts,...faces(out.meshes.find(m=>m.part===originalDrive)!),...faces(out.meshes.find(m=>m.part===originalWalk)!)];
 expect(out.facts).toMatchObject({sixAWalkingSurfaceM2:56.464,sixAStreetLevelLipsM2:7.453});
 const ends=[finishedApproach.northCut,finishedApproach.southCut];
 for(const [a,b] of ends){
  const e=(a![0]!+b![0]!)*.5,n=(a![1]!+b![1]!)*.5;
  // Each object ends at the same transverse position and walking elevation,
  // longitudinally millimetre-quantized on the newly generated surface.
  const nearBefore=pts.flat().filter(x=>Math.abs(x[2]-n)<.08&&Math.abs(x[0]-e)<1.05);
  expect(nearBefore.length).toBeGreaterThan(0);
  expect(nearBefore.every(x=>Math.abs(x[1]-.081)<.0001)).toBe(true);
  expect(max([e,n],allWithDrive)).toBeCloseTo(.081,4);
 }
 expect(sourceWalkKeeps).toHaveLength(2);
 const samples:number[]=[];
 for(let i=0;i<=320;i++){
  const n=-91.1+i*(19.8/320),e=-25.41+(n+85.151)*.049;
  const h=max([e,n],allWithDrive);
  expect(h,JSON.stringify([e,n])).toBeGreaterThanOrEqual(.02599);
  expect(h).toBeLessThanOrEqual(.08101);
  samples.push(h);
 }
 for(let i=1;i<samples.length;i++)expect(Math.abs(samples[i]!-samples[i-1]!),i+" shape discontinuity").toBeLessThan(.007);
});
it("uses the same photographed support in three LODs without duplicating benches, curb or road",()=>{
 const values:number[]=[];
 for(const lod of ["near","mid","far"] as StreetLod[]){
  const d=drawSixAPublicApproach(lod,true),props=new Survey(lod);
  expect(placeSixAPublicFixtures(props)).toMatchObject({sixAPublicBenches:2,sixAPublicBin:1});
  expect(d.meshes.flatMap(m=>m.surfaces??[]).filter(s=>s.partType==="real-cities:publicCurb")).toHaveLength(5);
  expect(d.meshes.every(m=>m.normals?.every((n,i)=>i%3!==1||n>=-1e-7))).toBe(true);
  const feet=props.model().meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.partType==="real-cities:benchFoot"||r.partType==="real-cities:binBase")
   .flatMap(r=>faces(m,r.firstIndex,r.indexCount)).flat());
  expect(feet.length).toBeGreaterThan(0);
  expect(Math.min(...feet.map(p=>p[1]))).toBeCloseTo(.081,5);
  expect(faces(d.meshes.find(m=>m.part==="realcity.roadWingTarmac")!).some(t=>t.some(p=>Math.abs(p[1]-.026)<.00001))).toBe(true);
  values.push([...d.meshes,...props.model().meshes].reduce((v,m)=>v+m.indices.length/3,0));
 }
 expect(values[0]!).toBeGreaterThan(values[1]!);expect(values[1]!).toBeGreaterThan(values[2]!);
 expect(buildSurfaces(survey,"green").facts?.["sixAPublicBenches"]).toBeUndefined();
});
