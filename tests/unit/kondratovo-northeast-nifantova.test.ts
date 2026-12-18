import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastNifantovaConnector as draw,nifantovaConnectorEvidence as source,northeastNifantovaCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-nifantova-connector";
describe("Nifantova source road in the northeast",()=>{
 it("continues the exact two source pages northwards while retaining the unbuilt south gap",()=>{
  expect(source.sources.map(r=>[r.src.tile,r.src.index,r.src.id])).toEqual([["15/21492/9901",345,"7678982"],["15/21492/9900",191,"7678982"]]);
  expect(source.sources[0]?.axis[0]).toEqual([1282.60019,1103.5738]);
  expect(source.northStopLatitude).toBe(57.99239);
  expect(source.contacts.pageCentrelineGapM).toBeCloseTo(.03966);
  expect(source.contacts.unbuiltYablokovaLengthM).toBeCloseTo(308.16098);
  expect(source.contacts.nifantovaAxisDistanceM).toBeLessThan(.04);
  expect(source.metrics.buildingOverlapM2).toEqual([]);
  expect(source.metrics.rawCentrelineLengthM).toBeGreaterThan(720);
 });
 it("allocates each surface once, clipped to one of the thirteen registered ENU cells",()=>{
  const keys=Object.keys(bounds);expect(keys).toHaveLength(13);
  const a=new Survey("near");const total=draw(a);
  expect(a.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toBe(total*3);
  const all=keys.reduce((n,id)=>n+draw(new Survey("near"),id),0);
  expect(total).toBe(all);expect(all).toBeGreaterThan(60);
  expect(draw(new Survey("near"),"x0-z0")).toBe(0);
  for(const [cell,b] of Object.entries(bounds)){
   const [e,z]=cell.slice(1).split("-z").map(Number);
   expect(b[0]).toBeGreaterThanOrEqual(e!*96);expect(b[2]).toBeLessThanOrEqual((e!+1)*96);
   expect(b[1]).toBeGreaterThanOrEqual(z!*96);expect(b[3]).toBeLessThanOrEqual((z!+1)*96);
  }
  expect(source.metrics.drawnAreaM2+source.metrics.sharedOldAreaM2).toBeCloseTo(source.metrics.roadAreaBeforeExistingMasksM2,2);
 });
});