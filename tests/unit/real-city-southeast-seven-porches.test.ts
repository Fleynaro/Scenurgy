import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {houseSevenEdge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/seven-edge";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/seven-edge.json";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";

const footprint=source.parts[0]!.rings[0]!;
const rawPoint=(a:number[])=>sourcePoint(source.anchorTile[1]!,a[0]!/source.units,a[1]!/source.units,source.anchorTile[0]!);
const ring=footprint.map(rawPoint);
const root="kondratovo."+source.group+"."+source.parts[0]!.id;
function draw(lod:"near"|"mid"|"far",mode:"panorama"|"archive"){
 const s=new Survey(lod),facts=houseSevenEdge.place(s,mode),m=s.model();
 const refs=m.meshes.flatMap(mesh=>(mesh.surfaces??[]).map(r=>({mesh,r})));
 const points=(key:string)=>refs.filter(x=>x.r.part===key).flatMap(({mesh,r})=>Array.from({length:r.indexCount},(_,ix)=>{
  const t=mesh.indices[r.firstIndex+ix]!*3;return [mesh.positions[t]!,mesh.positions[t+1]!,mesh.positions[t+2]!] as const;
 }));
 return {facts,m,points,refs};
}
function bbox(a:ReadonlyArray<readonly [number,number,number]>,axis:0|1|2){return [Math.min(...a.map(v=>v[axis])),Math.max(...a.map(v=>v[axis]))];}
function pointIn(x:number,z:number) {
 let yes=false; for(const [i,a] of ring.entries()){
  const b=ring[(i+1)%ring.length]!;
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;
 } return yes;
}
describe("SE No. 7, three photographed covered entrances",()=>{
 it("keeps all 42 archive walls, roof peak, and the sole documented locations for three entries",()=>{
  expect(footprint).toHaveLength(42);
  for(const mode of ["archive","panorama"] as const){
   const {facts,points,refs}=draw("near",mode);
   expect(facts.renderedRoofMaxM).toBe(12);
   expect(facts.archiveRoofMaxM).toBe(12);
   expect(facts.sourceDoorAnchors).toBe(3);
   expect(facts.anchoredDoors).toBe(3);
   expect(refs.filter(x=>/\.entry\.\d+\.leaf$/.test(x.r.part))).toHaveLength(3);
   for(const entry of source.doors){
    const leaf=points(root+".wall.0."+entry.edge+".entry."+entry.source[2]+".leaf");
    const a=ring[entry.edge]!,b=ring[(entry.edge+1)%ring.length]!,ex=b[0]-a[0],nz=b[1]-a[1],length=Math.hypot(ex,nz);
    const pin=rawPoint(entry.point),x=bbox(leaf,0),z=bbox(leaf,2);
    expect(leaf).toHaveLength(6);
    expect(Math.abs((((x[0]!+x[1]!)*.5-pin[0])*ex+((z[0]!+z[1]!)*.5-pin[1])*nz)/length)).toBeLessThan(.00005);
   }
   for(const [x,y,z] of points(root+".base")){
    expect(y).toBe(0);
    expect(ring.some(([e,n])=>Math.hypot(e-x,n-z)<.00004)).toBe(true);
   }
  }
 });
 it("supports each veranda at its actual door, legs against the deck, a ramp of stairsteps and two sloped roof planes",()=>{
  const {points,refs}=draw("near","panorama");
  for(const entry of source.doors){
   const id=root+".wall.0."+entry.edge+".entry."+entry.source[2];
   const p=(n:string)=>points(id+"."+n);
   const deck=bbox(p("landing"),1)[1]!;
   expect(deck).toBeGreaterThan(.50);
   expect(Math.min(...p("leaf").map(v=>v[1]))).toBeGreaterThan(deck);
   for(const s of [-1,1]){
    expect(bbox(p("post."+s),1)[0]).toBeCloseTo(deck,5);
    const [bottom,top]=bbox(p("roofPlane."+s),1);
    expect(top!-bottom!).toBeCloseTo(.53,5);
   }
   const steps=Array.from({length:5},(_,i)=>bbox(p("stair."+i),1)[1]!);
   expect(new Set(steps).size).toBe(5);expect(steps[0]).toBeLessThan(deck);
   expect(steps[4]).toBeGreaterThan(.08);expect(steps.every((v,i)=>!i||v<steps[i-1]!)).toBe(true);
   expect(refs.some(r=>r.r.part===id+".shelter")).toBe(false);
  }
 });


 it("builds only one narrow northern window stack and closes the matching zinc gable at the original wall",()=>{
  const north=root+".wall.0.6.",gable=root+".northGable.",a=ring[6]!,b=ring[7]!,t=(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]);
  const native=draw("near","panorama"),mid=draw("mid","panorama"),far=draw("far","panorama"),archive=draw("near","archive");
  for(const model of [native,mid,far]){
   expect(model.facts.facadeObservations).toBe(7);
   expect(model.refs.filter(o=>o.r.part.startsWith(north)&&o.r.part.endsWith(".casing"))).toHaveLength(3);
   expect(model.refs.filter(o=>o.r.part.startsWith(north)&&o.r.part.includes(".entry."))).toHaveLength(0);
   expect(model.points(gable+"atticVent")).toHaveLength(6);
   for(const i of [0,1]){
    const p=model.points(gable+"sheet."+i),rim=model.points(gable+"fascia."+i),soffit=model.points(gable+"soffit."+i);
    expect(bbox(p,1)[1]).toBe(12);
    expect(bbox(rim,1)[1]).toBe(12);
    expect(bbox(soffit,1)[1]).toBeCloseTo(11.915,5);
    for(const [x,,z] of p){
     const n=(x-a[0])*(-(b[1]-a[1])/(b[0]-a[0])*t)+(z-a[1])*t;
     expect(n).toBeCloseTo(.013,4);
    }
   }
  }
  expect(native.refs.filter(o=>o.r.part.startsWith(gable+"fold.")).length).toBeGreaterThan(20);
  expect(far.refs.some(o=>o.r.part.startsWith(gable+"fold."))).toBe(false);
  expect(archive.refs.some(o=>o.r.part.startsWith(gable)||o.r.part.startsWith(north+"northSash"))).toBe(false);
 });

 it("adds only three grounded dormers in the footprint and retains them at inexpensive Far",()=>{
  const types=["near","mid","far"] as const, tris=[];
  for(const lod of types){
   const {points,m}=draw(lod,"panorama");
   for(let i=0;i<3;i++){
    const q=points(root+".dormer."+i+".upright");expect(q).toHaveLength(6);
    for(const [x,y,z] of q){
     expect(pointIn(x,z)).toBe(true);
     expect(y).toBeGreaterThan(10);expect(y).toBeLessThan(12);
    }
    const p=points(root+".dormer."+i+".roof.1");expect(p).toHaveLength(6);
    expect(Math.max(...p.map(a=>a[1]))).toBeLessThan(12);
   }
   expect(points(root+".eastEave")).toHaveLength(6);
   for(const side of [0,1]){
    const rim=points(root+".southBargeboard."+side);expect(rim).toHaveLength(6);
    expect(Math.max(...rim.map(p=>p[1]))).toBe(12);
    expect(rim.some(([x,,z])=>!pointIn(x,z))).toBe(true);
   }
   const c=houseSevenEdge.card.build({lod,heightMode:"panorama"});
   expect(c.facts?.anchoredDoors).toBe(3);
   expect(c.meshes.some(u=>u.surfaces?.some(v=>v.part===root+".dormer.2.upright"))).toBe(true);
   tris.push(m.meshes.reduce((n,x)=>n+x.indices.length/3,0));
  }
  const a=draw("far","archive");expect(a.points(root+".dormer.0.upright")).toHaveLength(0);
  expect(tris[0]).toBeGreaterThan(tris[1]!);expect(tris[1]).toBeGreaterThan(tris[2]!);expect(tris[2]).toBeLessThan(1350);
 });
});
