import {describe,it,expect} from "vitest";
import {cameraFromSurvey,nativeHeading,nativeMesh,nativePoint} from "../../asset-packs/real-cities/perm/kondratovo/native-frame";
import {fixedPoints} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/street-observations";
import {streetParking} from "../../asset-packs/real-cities/perm/kondratovo/parking";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
describe("Perm survey -> native right-handed Babylon, including the actual B/E cameras",()=>{
 it("north-facing B puts the recorded western and eastern crossing posts on the matching screen sides",()=>{
  const b=cameraFromSurvey(-6.745377,2.2,-119.394621,0,0,90,480/306);
  expect(b[5]).toBeLessThan(b[2]);expect(b[4]).toEqual(b[1]);
  // The actual screenshot looks due north, so camera-right is east in Babylons right-handed lookAt.
  const side=(p:typeof fixedPoints.crossingEast)=>{const a=nativePoint([p.x,0,p.z]);return -(b[5]-b[2])*(a[0]-b[0])+(b[3]-b[0])*(a[2]-b[2]);};
  expect(side(fixedPoints.crossingWest)).toBeLessThan(0);expect(side(fixedPoints.crossingEast)).toBeGreaterThan(0);
  expect(2*Math.atan(Math.tan(b[6]/2)*480/306)).toBeCloseTo(Math.PI/2,10);
 });
 it("west-facing E puts northern landmarks to the right, with an upward pitch",()=>{
  const c=cameraFromSurvey(17.59,2.2,-129.089,267,6,77,480/306);
  expect(c[3]).toBeLessThan(c[0]);expect(c[4]).toBeGreaterThan(c[1]);expect(c[5]).toBeGreaterThan(c[2]);
  const q=nativePoint([17.59,0,-128.089]);
  expect(-(c[5]-c[2])*(q[0]-c[0])+(c[3]-c[0])*(q[2]-c[2])).toBeGreaterThan(0);
  expect(2*Math.atan(Math.tan(c[6]/2)*480/306)*180/Math.PI).toBeCloseTo(77,8);
 });
 it("reflects position, normal, winding together, retaining per-triangle selection ranges",()=>{
  const m:GalleryMesh={part:"test",material:"test",color:[1,1,1],positions:new Float32Array([0,0,2,1,0,2,0,1,2]),normals:new Float32Array([0,0,1,0,0,1,0,0,1]),indices:new Uint16Array([0,1,2])};
  const n=nativeMesh(m);expect([...n.indices]).toEqual([0,2,1]);expect(n.positions[2]).toBe(-2);expect(n.normals![2]).toBe(-1);
  const p=n.positions,a=n.indices[0]!*3,b=n.indices[1]!*3,c=n.indices[2]!*3;
  const nz=(p[b]!-p[a]!)*(p[c+1]!-p[a+1]!)-(p[b+1]!-p[a+1]!)*(p[c]!-p[a]!);expect(nz).toBeLessThan(0);
  expect([...m.indices]).toEqual([0,1,2]);expect(m.positions[2]).toBe(2);
 });
 it("preserves source parking bearings and exposes native positions without inventing stalls for point labels",()=>{
  expect(new Set(streetParking.slots.map(s=>s.id)).size).toBe(streetParking.slots.length);
  const east=streetParking.slots.filter(s=>s.id.startsWith("sadovoe-east-observed-"));
  expect(east).toHaveLength(8);
  expect(east.every(s=>s.access==="clearance-review"&&"autoPlace" in s&&s.autoPlace===false)).toBe(true);
  const court=streetParking.slots.filter(s=>s.id.startsWith("kondratovo-court-645729-"));
  expect(court).toHaveLength(3);
  expect(court.every(s=>s.access==="clearance-review"&&"autoPlace" in s&&s.autoPlace===false)).toBe(true);
  const northwest=streetParking.slots.filter(s=>s.id.startsWith("kondratovo-nw-verge-"));
  expect(northwest).toHaveLength(2);
  expect(northwest.every(s=>s.access==="not-surveyed"&&"autoPlace" in s&&s.autoPlace===false)).toBe(true);
  const apron=streetParking.slots.filter(s=>s.id.startsWith("kondratovo-seven-apron-"));
  expect(apron).toHaveLength(12);
  expect(apron.every(s=>s.access==="clearance-review"&&"autoPlace" in s&&s.autoPlace===false)).toBe(true);
  const drafts=streetParking.slots.filter(s=>s.id.startsWith("sadovoe-frontage-"));
  expect(drafts).toHaveLength(6);
  expect(drafts.every(s=>s.access==="clearance-review"&&"autoPlace" in s&&s.autoPlace===false)).toBe(true);expect(streetParking.areas.length).toBeGreaterThan(0);
  for(const s of streetParking.slots){expect(s.rendererPosition).toEqual(nativePoint(s.position));expect(s.rendererForward).toEqual(nativeHeading(s.yawDegrees));}
  expect(Math.hypot(...nativeHeading(0))).toBeCloseTo(1);expect(nativeHeading(0)[2]).toBe(-1);
 });
});
