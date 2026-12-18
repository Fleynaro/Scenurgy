import {scCourtParkingSlots,courtDriveEdge} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-court-parking";
import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSouthCentralCourt,scCourtAssets,scCourtEvidence,southCentralCourtCells} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/drafts-south-central/streets/public-playground";
import lot from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
describe("South-central public courtyard | photo bounds and original driveways",()=>{
 it("ties a marked playground, not a dot on each piece, to ten archived witnesses; keeps photographed equipment clear of the two drives",()=>{
  expect(scCourtEvidence.stations.length).toBe(10);expect(scCourtEvidence.marker).toBe("2047304150");expect(Object.keys(scCourtAssets)).toHaveLength(7);
  const roadLines=lot.streets.filter(f=>scCourtEvidence.roadIds.some(id=>id===f.id)).flatMap(f=>f.lines??[]);
  const dist=(x:number,z:number,a:number[],b:number[])=>{const ax=a[0]!/100,az=a[1]!/100,dx=b[0]!/100-ax,dz=b[1]!/100-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-ax-t*dx,z-az-t*dz);};
  for(const [x,z] of Object.values(scCourtAssets)){expect(Math.min(...roadLines.flatMap(l=>l.slice(1).map((b,i)=>dist(x,z,l[i]!,b))))).toBeGreaterThan(3.55);}
  expect(Math.hypot(scCourtAssets.swing[0]-scCourtAssets.sand[0],scCourtAssets.swing[1]-scCourtAssets.sand[1])).toBeGreaterThan(6);
 });
 it("keeps all virtual parked envelopes between the ORIGINAL lane and the actual play fence; does not spawn cars",()=>{
  expect(new Set(scCourtParkingSlots.map(p=>p.id)).size).toBe(3);
  for(const p of scCourtParkingSlots){const [x,,z]=p.position;
   expect(p.source.length).toBeGreaterThanOrEqual(3);
   expect(p.sourceAreaId).toBe("645729");expect(p.autoPlace).toBe(false);expect(p.yawDegrees).toBe(90);
   for(const dz of [-.81,.81]){expect(x-1.9).toBeGreaterThan(courtDriveEdge(z+dz));expect(x+1.9).toBeLessThan(26.9+(z+dz+303)*.057-.12);}
  }
  expect(Math.min(...scCourtParkingSlots.slice(1).map((p,i)=>p.position[2]-scCourtParkingSlots[i]!.position[2]))).toBeGreaterThan(4);
 });
 it("assigns every triangle to one 96m game cell and keeps low-detail silhouettes on the street",()=>{
  const size=(lod:"near"|"mid"|"far",cell?:string)=>{const s=new Survey(lod);drawSouthCentralCourt(s,cell);const {meshes}=s.model();
   for(const m of meshes)expect(m.positions.every(Number.isFinite)).toBe(true);
   return meshes.reduce((n,m)=>n+m.indices.length/3,0);};
  for(const lod of ["near","mid","far"] as const){expect(size(lod)).toBe(southCentralCourtCells.reduce((n,cell)=>n+size(lod,cell),0));expect(size(lod,"x1-z-3")).toBe(0);}
  expect(size("far")).toBeLessThan(size("near")*.4);expect(size("near")).toBeLessThan(11000);
 });
});