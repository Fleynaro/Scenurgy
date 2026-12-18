import {describe,expect,it} from "vitest";
import {nativePoint} from "../../asset-packs/real-cities/perm/kondratovo/native-frame";
import {northParkingSlots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/parking-karl-marx";
import {districtStreetEvidence} from "../../asset-packs/real-cities/perm/kondratovo/area/street-evidence";
import {kioskForecourt} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/kiosk-forecourt-outline";
import {ownedNorthernApron} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/public-parking-apron";
import {anchorApron} from "../../asset-packs/real-cities/perm/kondratovo/reference/north-road-profile";
import {survey} from "../../asset-packs/real-cities/perm/kondratovo/reference/survey-north";
import {streetParking} from "../../asset-packs/real-cities/perm/kondratovo/parking";
import {parkingPoseGuides} from "../../asset-packs/real-cities/perm/kondratovo/parking-guides";
import type {PlanPoint as P} from "../../asset-packs/real-cities/perm/kondratovo/coords";
const contains=(ring:readonly P[],p:P)=>{let inPoly=false; for(let i=0,j=ring.length-1;i<ring.length;j=i++){
 const a=ring[i]!,b=ring[j]!;if(((a[1]>p[1])!==(b[1]>p[1]))&&(p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0]))inPoly=!inPoly;}return inPoly;};
describe("public unmarked northern apron and real virtual positions",()=>{
 it("registers the real lawn, paved island and retained continuous source street, not a guessed rectangle ending at the map preview boundary",()=>{
  const ring=anchorApron(survey.objects)!;expect(ring).toContainEqual(kioskForecourt[0]);expect(ring).toContainEqual(kioskForecourt.at(-1));
  expect(Math.min(...ring.map(p=>p[1]))).toBeGreaterThan(-41.5);expect(Math.max(...ring.map(p=>p[1]))).toBeLessThan(-14);
  const mesh=ownedNorthernApron()!;expect(mesh.material).toBe("unmarked-bay-asphalt");expect(mesh.indices.length).toBeGreaterThan(3);
  expect([...mesh.positions].every(Number.isFinite)).toBe(true);
 });
 it("fits only repeat observations, with separate geographic headings; no poses on the through-road or extraneous labels",()=>{
  expect(northParkingSlots).toHaveLength(5);const bounds=anchorApron(survey.objects)!;
  const label=districtStreetEvidence.parkingLabels.find(q=>q.id==="540457")!;
  expect(label.capacity).toBeNull();expect(label.heading).toBeNull();expect(label.surfaceIds).toEqual([]);
  expect(new Set(northParkingSlots.map(p=>p.yawDegrees.toFixed(1))).size).toBeGreaterThanOrEqual(4);
  for(const p of northParkingSlots){
   expect(p.source.length).toBeGreaterThanOrEqual(2);expect(p.angularSeparationDeg).toBeGreaterThan(55);
   if(p.source.length>2)expect(p.crossViewResidualM!).toBeLessThan(.25);else expect(p.crossViewResidualM).toBeNull();
   expect(contains(bounds,[p.position[0],p.position[2]])).toBe(true);expect(p.sourceAreaId).toBe(label.id);expect(p.yawDegrees).toBeGreaterThan(245);expect(p.yawDegrees).toBeLessThan(320);
   const [x,,n]=p.position,a=p.yawDegrees*Math.PI/180,s=Math.sin(a),c=Math.cos(a),
       corners=([-1,1] as const).flatMap(w=>([-1,1] as const).map(l=>[x+s*l*1.9+c*w*.81,n+c*l*1.9-s*w*.81] as P));
   // Do not snap the first surveyed centre south just to pass clearance: retain the observation,
   // gate automatic use, and let the user inspect its amber footprint beside the true lawn wall.
   expect(corners.every(q=>contains(bounds,q))).toBe(p.autoPlace);
  }
  expect(northParkingSlots.filter(q=>q.autoPlace)).toHaveLength(4);
 });
 it("review-only geometry partitions by real game owner and does not create physical cars or painted bays",()=>{
  const all=parkingPoseGuides(),n=parkingPoseGuides("x-1-z-1"),s=parkingPoseGuides("x-1-z-2");
  // One earlier southern observation is at N=-95.27 and correctly belongs north of the -96m game seam.
  expect([n.length,s.length]).toEqual([6,3]);
  expect(all.map(m=>m.part)).toEqual(streetParking.slots.map(p=>"diagnostic/virtual-parking/"+p.id));
  expect(new Set(all.map(m=>m.part)).size).toBe(all.length);
  expect(parkingPoseGuides("x4-z-3").map(m=>m.material)).toEqual(["review-reserved-accessible","review-reserved-accessible"]);
  expect(parkingPoseGuides("x3-z-3").map(m=>m.material)).toEqual(["review-measurement","review-measurement"]);expect(parkingPoseGuides("x20-z1")).toEqual([]);
  for(const p of streetParking.slots){
   const guide=all.find(m=>m.part.endsWith("/"+p.id))!;
   expect(guide.material).toBe(p.access==="reserved-accessible"?"review-reserved-accessible":p.access==="ordinary"?"review-pose":"review-measurement");
  }
  expect(ownedNorthernApron()!.part).not.toMatch(/diagnostic|vehicle/);
  for(const p of northParkingSlots){const m=n.find(m=>m.part.endsWith(p.id))!;
    const [E,_,N]=p.position;const xs=Array.from(m.positions).filter((_,i)=>i%3===0),zs=Array.from(m.positions).filter((_,i)=>i%3===2);
    expect(Math.min(...xs)).toBeLessThan(E);expect(Math.max(...xs)).toBeGreaterThan(E);expect(Math.min(...zs)).toBeLessThan(N);
    expect(nativePoint([E,0,N])[2]).toBe(-N);
  }
 });
});