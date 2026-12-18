import {expect,it} from "vitest";
import receipts from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-exterior-receipts.json";
import triage from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-public-photo-triage.json";
import inventory from "../../asset-packs/real-cities/perm/kondratovo/source/northwest-rough-inventory.json";
import {northwestRoughOwners} from "../../asset-packs/real-cities/perm/kondratovo/stream/rough-nw";
it("reconciles all 53 northwest draft owners without loading a house for counting or promoting unseen walls",()=>{
 const current=new Set(Object.keys(northwestRoughOwners));expect([...Object.keys(receipts)].sort()).toEqual([...triage.positiveOwners].sort());
 expect([...current].sort()).toEqual(inventory.drafts.map(d=>d.id).sort());
 expect(current.size-Object.keys(receipts).length).toBe(42);
 for(const [id,r] of Object.entries(receipts)){expect(current.has(id)).toBe(true);expect(r.coverage).toBe("partial");
  expect(r.visibleParts.length).toBeGreaterThan(0);expect(r.notes.length).toBeGreaterThan(20);
  expect(new Set(r.stationIds).size).toBe(r.stationIds.length);expect(r.stationIds.length).toBeGreaterThanOrEqual(1);
  expect(r.stationIds.every(s=>/^\d+_\d+_\d+_\d+$/.test(s))).toBe(true);}
});
