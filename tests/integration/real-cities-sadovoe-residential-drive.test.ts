import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeResidentialDrive,sadovoeResidentialDriveEvidence,sadovoeResidentialDriveCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-residential-drive";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-residential-drive/surfaces.generated.json";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import stream from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-2.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const whole=[raw as unknown as AreaTile],cut=stream.tiles as unknown as AreaTile[];
function build(lod:LOD,src:readonly AreaTile[]=whole,cell?:string){
 const s=new Survey(lod),counts=drawSadovoeResidentialDrive(s,src,cell);return {counts,meshes:s.model().meshes};
}
function lampCoordinates(variant:ReturnType<typeof build>){
 const stem=variant.meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part.endsWith(".lampMast")).map(r=>({m,r})));
 return stem.flatMap(({m,r})=>Array.from({length:r.indexCount},(_,i)=>{const j=m.indices[r.firstIndex+i]!*3;return[m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const;}));
}
const tri=(o:ReturnType<typeof build>)=>o.meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Kondratovo observed east Sadovoe drive",()=>{
 it.each(["near","mid","far"] as const)("replays the same frontage with the real cell-clipped input at %s",lod=>{
  const result=build(lod),streamed=build(lod,cut,sadovoeResidentialDriveCell);
  expect(streamed).toStrictEqual(result);
  expect(result.counts).toEqual({sadovoeDriveCurbM:22.284,sadovoeDriveAsphaltM2:73.505,sadovoeDriveAggregateM2:22.757,sadovoeDriveWalkM2:1.201,sadovoeDriveLamps:1});
  expect(build(lod,cut,"x-2-z-3").meshes).toHaveLength(0);
  expect(build(lod,whole.map(t=>({...t,streets:[]}))).meshes).toHaveLength(0);
 });
 it("does not rebuild or cut across the source's preserved pedestrian access",()=>{
  expect(sadovoeResidentialDriveEvidence.sourceRoad).toBe("10663828");
  const crossings=whole[0]!.streets.filter(o=>sadovoeResidentialDriveEvidence.crossWalks.includes(o.id as never));
  expect(crossings).toHaveLength(3);
  const check=(v:number[],a:readonly [number,number],b:readonly [number,number])=>{
   const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz;
   const o=Math.max(0,Math.min(1,((v[0]!/10-a[0])*dx+(v[1]!/10-a[1])*dz)/l));
   return Math.hypot(v[0]!/10-a[0]-dx*o,v[1]!/10-a[1]-dz*o)/100;
  };
  for(const path of data.curb)for(const p of path)for(const crossing of crossings){
   for(const line of crossing.lines??[])for(let i=1;i<line.length;i++)expect(check(p,line[i-1]!,line[i]!)).toBeGreaterThan(.86);
  }
  expect(data.profile[0]![0]).toBeGreaterThan(-160.15); // remains north of the older apron
  // At this irregular corner, the curb must meet the real grass boundary;
  // the raw imagery estimates stood ~0.5 m inside the original lawn.
  expect(data.curb.flat().find(p=>p[1]===-137750)).toStrictEqual([-156112,-137750]);
 });
 it("leaves one grounded pole outside the travelling ribbon and keeps the lower LODs lighter",()=>{
  const mid=build("mid"),far=build("far"),pole=lampCoordinates(mid);
  expect(pole.length).toBeGreaterThan(20);
  expect(Math.min(...pole.map(p=>p[1]))).toBeCloseTo(.025,3);
  expect(Math.max(...pole.map(p=>p[1]))).toBeCloseTo(8.48,2);
  expect(Math.max(...pole.map(p=>p[0]))).toBeLessThan(-155.34);
  expect(tri(build("near"))).toBeGreaterThan(tri(mid));expect(tri(mid)).toBeGreaterThan(tri(far));
 });
});
