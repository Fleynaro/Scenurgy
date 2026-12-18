import {describe,it,expect} from "vitest";
import {districtStreetEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/area/street-evidence";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {geoPoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
describe("regional public street evidence, distinct from vehicle poses",()=>{
 it("contains only actual unique labels and signal location records in the chosen 4 tiles",()=>{
  expect(e.parkingLabels).toHaveLength(110);expect(new Set(e.parkingLabels.map(p=>p.id)).size).toBe(110);
  expect(e.trafficControlPoints.map(p=>p.id).sort()).toEqual(["12504","24284","42847"]);
  expect(Object.keys(e.sourceDigests)).toHaveLength(4);
  const p=e.parkingLabels.find(q=>q.id==="159381")!;const [east,north]=geoPoint(56.09958842396736,57.977797451382656);
  expect(Math.hypot(p.position[0]-east,p.position[2]-north)).toBeLessThan(.008);
  expect(p.rendererPosition).toEqual([p.position[0],0,-p.position[2]]);
  expect(e.parkingLabels.every(q=>q.capacity===null&&q.heading===null)).toBe(true);
  expect(e.trafficControlPoints.every(q=>q.headHeading===null&&q.physicalMastPosition===null)).toBe(true);
 });
 it("uses real polygon owners, distinct source IDs and cross-tile pieces rather than counting roads or labels",()=>{
  const originals=areaTiles.flatMap(t=>t.streets.filter(f=>f.kind==="parking").map(f=>({tile:t.key,f})));
  expect(originals).toHaveLength(17);
  expect([...new Set(originals.map(o=>o.f.id))].sort()).toEqual(e.parkingSurfaces.map(l=>l.id).sort());
  expect(e.parkingSurfaces).toHaveLength(16);expect(e.parkingSurfaces.flatMap(l=>l.pieces)).toHaveLength(18);
  for(const l of e.parkingSurfaces)for(const p of l.pieces){
   expect(originals.some(o=>o.tile===p.sourceTile&&o.f.id===l.id&&o.f.ref===p.phase)).toBe(true);
   expect(p.boundsMetres[2]!).toBeGreaterThan(p.boundsMetres[0]!);expect(p.boundsMetres[3]!).toBeGreaterThan(p.boundsMetres[1]!);
  }
  expect(e.parkingLabels.filter(p=>p.surfaceIds?.length)).toHaveLength(14);
 });
});