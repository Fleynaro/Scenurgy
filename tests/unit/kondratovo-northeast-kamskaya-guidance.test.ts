import {describe,expect,it} from "vitest";
import {Survey,type XYZ} from "../../asset-packs/real-cities/construction/observed-model";
import {trafficCrossingPole} from "../../asset-packs/real-cities/signs/public-signal";
import {drawNortheastKamskayaGuidance as draw,kamskayaGuidanceRoad as road,kamskayaGuidancePoles as poles,kamskayaGuidanceRuns as runs,guidanceWitness as witness,northeastKamskayaGuidanceCells as cells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-kamskaya-guidance";
import {northeastCrossings} from "../../asset-packs/real-cities/perm/kondratovo/chunks/northeast-kamskaya-crossings";
import {kamskayaSpeedTable} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northeast-kamskaya-hump";
import {northeastTrafficPost} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/northeast-tower-street";
import low from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z1.json";
import high from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z2.json";

type Source={kind:string;id:string;cls:string;lines?:number[][][]};
const features=[...low.tiles,...high.tiles].flatMap(t=>t.streets as unknown as Source[]);
const source=features.filter(f=>f.id===road&&f.kind==="road");
const segs=source.flatMap(f=>(f.lines??[]).flatMap(l=>l.slice(1).map((b,j)=>{
 const a=l[j]!;return {a:a.map(n=>n/100),b:b.map(n=>n/100)};
})));
function laneDistance(x:number,z:number){
 return Math.min(...segs.map(({a,b})=>{
  const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=dx*dx+dz*dz;
  if(l<1e-5)return Infinity;
  const u=Math.max(0,Math.min(1,((x-a[0]!)*dx+(z-a[1]!)*dz)/l));
  return Math.hypot(x-a[0]!-u*dx,z-a[1]!-u*dz);
 }));
}
const tagged=(d:Survey,part:string,each?:(x:number,y:number,z:number,id:string)=>void)=>{
 const names=new Set<string>();let tris=0;
 for(const m of d.model().meshes)for(const r of m.surfaces??[]){
  if(!r.part.includes(part))continue;
  names.add(r.part);tris+=r.indexCount/3;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
   const j=m.indices[i]!*3;each?.(m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!,r.part);
  }
 }
 return {names:[...names].sort(),tris};
};
const present=(m:Survey,id:string)=>tagged(m,id).names.length>0;
const table=kamskayaSpeedTable;
function touchesTable(x:number,z:number){
 const [dx,dz]=table.direction,a=x-table.center[0],b=z-table.center[1];
 return Math.abs(a*dx+b*dz)<table.depthM/2+.18&&Math.abs(a*dz-b*dx)<table.widthM/2+.1;
}
function touchesCrossing(x:number,z:number){
 return northeastCrossings.some(p=>{
  const [a,b]=p.axis,L=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/L,dz=(b[1]-a[1])/L;
  const px=x-p.centre[0],pz=z-p.centre[1];
  return Math.abs(px*dx+pz*dz)<p.width/2+.08&&Math.abs(-px*dz+pz*dx)<p.depth/2+.13;
 });
}
describe("Kamskaya observed public lane guidance",()=>{
 it("binds two pairs of crossing poles and each paint span to independently viewable exterior archive evidence",()=>{
  expect([...cells]).toEqual(["x2-z1","x2-z2"]);
  expect(new Set(Object.values(witness)).size).toBe(8);expect(source.length).toBeGreaterThan(1);
  expect(source.every(f=>f.cls==="6")).toBe(true);
  for(const p of poles){
   expect(p.views.length).toBeGreaterThanOrEqual(2);
   expect(p.cell).toBe("x2-z"+Math.floor(p.enu[1]/96));
   expect(features.some(x=>x.id===p.nearWalk&&x.kind==="walk")).toBe(true);
   expect(laneDistance(p.enu[0],p.enu[1])).toBeGreaterThan(5);
   expect(Math.hypot(p.enu[0]-northeastTrafficPost.enu[0],p.enu[1]-northeastTrafficPost.enu[1])).toBeGreaterThan(8);
  }
  expect(poles.filter(p=>p.crossing==="4954355")).toHaveLength(2);
  expect(poles.filter(p=>p.crossing==="4948630")).toHaveLength(2);
  for(const run of runs){
   expect(new Set(run.witnesses).size).toBeGreaterThanOrEqual(2);
   for(const [a,b] of run.ranges){expect(Math.floor(a/96)).toBe(Math.floor(b/96));expect(a).toBeLessThan(b);}
  }
 });
 it("keeps paint entirely on the carriageway and out of old transverse stripes, the hump and photo gaps",()=>{
  const d=new Survey("near");expect(draw(d).whiteSpans).toBeGreaterThan(45);
  const c=tagged(d,".white.",(x,y,z)=>{
   expect(laneDistance(x,z)).toBeLessThan(1.46);expect(laneDistance(x,z)).toBeGreaterThan(.60);
   expect(y).toBeCloseTo(.039,6);
   expect(touchesCrossing(x,z)||touchesTable(x,z)).toBe(false);
   expect(z>166&&z<176).toBe(false);
  });
  expect(c.names.length).toBe(draw(new Survey("mid")).whiteSpans);
  expect(c.tris).toBeGreaterThan(110);
 });
 it("emits exactly one named mast per pole and the same part union across the two game cells at each LOD",()=>{
  let last=Infinity;
  for(const lod of ["near","mid","far"] as const){
   const all=new Survey(lod),n=new Survey(lod),s=new Survey(lod),other=new Survey(lod);
   const full=draw(all),north=draw(n,"x2-z2"),south=draw(s,"x2-z1");
   expect(full.poles).toBe(4);expect(north.poles+south.poles).toBe(4);expect(north.whiteSpans+south.whiteSpans).toBe(full.whiteSpans);
   expect(draw(other,"x3-z1")).toEqual({whiteSpans:0,poles:0});
   const a=tagged(all,""),b=tagged(n,""),c=tagged(s,"");
   expect([...b.names,...c.names].sort()).toEqual(a.names);
   expect(a.tris).toBeLessThan(last);last=a.tris;
   expect(a.names.filter(p=>p.endsWith(".mast"))).toHaveLength(4);
   for(const p of poles){
    const tag=".pole."+p.id;
    expect(present(all,tag+".reverseVehicles.2.lens")).toBe(true);
    expect(present(all,tag+".pedestrians.0.lens")).toBe(true);
    expect(present(all,tag+".sign.inbound.triangle")).toBe(true);
    const points:XYZ[]=[];
    tagged(all,tag+".footing",(x,y,z)=>points.push([x,y,z]));
    expect(Math.min(...points.map(q=>q[1]))).toBeLessThan(-.10);
    expect(Math.max(...points.map(q=>q[1]))).toBeGreaterThan(.01);
   }
  }
 });
 it("leaves all default public signal cards single-bank; the added reverse head is opt-in and reuses the same mast",()=>{
  const s=new Survey("near"),d=new Survey("near"),pose={east:0,north:0,vehicleYaw:38,pedestrianYaw:128,signHeight:4.20,greenHeight:3.0,pedRedHeight:2.6};
  trafficCrossingPole(s,"example",pose);trafficCrossingPole(d,"example",pose,false,{reverseVehicle:true});
  expect(present(s,"reverseVehicles")).toBe(false);expect(present(d,"reverseVehicles")).toBe(true);
  expect(tagged(s,".mast")).toEqual(tagged(d,".mast"));expect(tagged(s,".sign")).toEqual(tagged(d,".sign"));
 });
});
