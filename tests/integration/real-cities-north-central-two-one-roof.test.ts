import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseTwoOne} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-one";
import {twoOneEaveM,twoOneRidgeM,twoOneMaxM} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-one-roof";
import archived from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/two-one.json";

const ring=archived.parts[0]!.rings[0]!.map(p=>sourcePoint(archived.anchorTile[1]!,p[0]!/archived.units,p[1]!/archived.units,archived.anchorTile[0]!));
const prefix="kondratovo.3303596845.3303596845.", ed=prefix+"eastRoof.";
const lods=["near","mid","far"] as const;
function onPlan(x:number,z:number){
 let hit=false;
 for(let i=0;i<ring.length;i++){
  const a=ring[i]!,b=ring[(i+1)%ring.length]!,dx=b[0]-a[0],dz=b[1]-a[1],t=((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz);
  if(t>-.0002&&t<1.0002&&Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<.0002)return true;
  if((a[1]>z)!==(b[1]>z)&&x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]))hit=!hit;
 }
 return hit;
}
describe("Kondratovo №2/1: the source plan and the photograph-derived red wing stay independent",()=>{
 it("preserves 32 plan corners, six original entrances and the raw 15 metre roof for every LOD",()=>{
  expect(ring).toHaveLength(32);
  for(const lod of lods)for(const mode of ["archive","panorama"] as const){
   const d=new Survey(lod),f=houseTwoOne.place(d,mode),roof=new Set<string>(),doors=new Set<string>();
   expect([f.sourceVolumes,f.anchoredDoors,f.archiveRoofMaxM,f.renderedRoofMaxM]).toEqual([1,6,15,mode==="archive"?15:twoOneMaxM]);
   for(const a of d.model().meshes)for(const r of a.surfaces??[]){
    if(r.part.includes(".entry.")&&r.part.endsWith(".leaf"))doors.add(r.part.split(".entry.")[1]!.split(".")[0]!);
    if(mode==="archive")expect(r.part.startsWith(ed)).toBe(false);
    if(r.part!==prefix+"roof")continue;
    for(const i of a.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)){
     expect(a.positions[i*3+1]!).toBeCloseTo(mode==="archive"?15:twoOneEaveM,4);
     roof.add([a.positions[i*3]!,a.positions[i*3+2]!].join(":"));
    }
   }
   expect(roof).toEqual(new Set(ring.map(q=>q.map(v=>Math.fround(v)).join(":"))));
   expect(doors).toEqual(new Set(archived.doors.map(a=>String(a.source[2]))));
  }
 });
 it("restricts the extra roof to the red third, with no detached cap or a full-length false ridge",()=>{
  for(const lod of lods){
   const d=new Survey(lod);houseTwoOne.place(d);
   const maxYs:number[]=[], dormers=new Set<string>(), body=new Set<string>();
   for(const m of d.model().meshes)for(const r of m.surfaces??[]){
    if(r.part.endsWith(".rustWing"))body.add(r.part);
    if(!r.part.startsWith(ed))continue;
    if(r.part.includes(".dormer.")&&r.part.endsWith(".front"))dormers.add(r.part);
    for(const i of m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount)){
     const [x,y,z]=m.positions.slice(i*3,i*3+3) as unknown as [number,number,number];
     expect(y).toBeGreaterThan(twoOneEaveM-.0001);expect(x).toBeGreaterThan(104);
     if(r.part===ed+"roof"||r.part.startsWith(ed+"roofEnd"))expect(onPlan(x,z)).toBe(true);
     if(r.part===ed+"roof")expect(y).toBeLessThan(twoOneRidgeM+.0001);
     maxYs.push(y);
    }
   }
   expect(dormers.size).toBe(6);expect(body.size).toBe(13);
   expect(Math.min(...maxYs)).toBeCloseTo(twoOneEaveM,4);expect(Math.max(...maxYs)).toBeCloseTo(twoOneMaxM,4);
  }
  const b=lods.map(lod=>houseTwoOne.card.build({lod}).meshes.reduce((n,m)=>n+m.indices.length/3,0));
  expect(b[0]!).toBeGreaterThan(b[1]!);expect(b[1]!).toBeGreaterThan(b[2]!);
 });
});
