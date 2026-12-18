import {expect,it} from "vitest";
import upper from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
import {northCentralFourParkingSlots as slots} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/parking-four";
it("reconstructs eight distinct stationary observations from independent third viewpoints, never eight automatic spaces",()=>{
 expect(slots).toHaveLength(8);expect(new Set(slots.map(x=>x.id)).size).toBe(8);let min=Infinity;
 for(const [i,p] of slots.entries()){
  expect(p.autoPlace).toBe(false);expect(p.access).toBe("clearance-review");expect(p.sourceAreaId).toBe("10660544");expect(new Set(p.source).size).toBe(3);
  expect(p.angularSeparationDeg).toBeGreaterThan(30);expect(p.crossViewResidualM).not.toBe(null);expect(p.crossViewResidualM!).toBeLessThan(.65);
  expect(p.yawDegrees).toBeGreaterThanOrEqual(0);expect(p.yawDegrees).toBeLessThan(360);
  for(const other of slots.slice(i+1))min=Math.min(min,Math.hypot(other.position[0]-p.position[0],other.position[2]-p.position[2]));
 }
 expect(min).toBeGreaterThan(5);expect(slots.filter(x=>x.registration==="road-centreline conflict")).toHaveLength(7);
 expect(slots.filter(x=>x.registration==="kerb and walkway review")).toHaveLength(1);
 expect(slots.every(x=>x.tile===upper.key)).toBe(true);
});