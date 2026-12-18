import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKiosk,kioskForecourt,kioskSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/kiosk-4165200289";
import {promotedAddressGroups,promotedGroups} from "../../asset-packs/real-cities/perm/kondratovo/area/district";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
describe("Karl Marx street fixture: map-backed footprint, distinct charge for actual addresses",()=>{
 it("does not turn a commercial street fixture into an extra home or leave a gray copy beneath it",()=>{
  expect(promotedAddressGroups.has(kioskSource)).toBe(false);expect(promotedGroups.has(kioskSource)).toBe(true);
  const g=areaTiles.flatMap(t=>t.buildings).find(k=>k.id===kioskSource)!;expect(g.parts).toHaveLength(1);expect(g.parts[0]!.h).toBe(3);
  expect(kioskForecourt.every(p=>p[0]<=-5&&p[1]<-40&&p[1]>-54)).toBe(true);
 });
 it("changes just the superstructure height in the photo mode; preserves island and toe coordinates in every LOD",()=>{
  for(const lod of ["near","mid","far"] as const){const make=(mode:"archive"|"panorama")=>{const d=new Survey(lod);const facts=drawKiosk(d,mode);return {facts,meshes:d.model().meshes}};
   const a=make("archive"),b=make("panorama");expect(a.facts.visualTopM).toBe(3);expect(b.facts.visualTopM).toBe(4.22);
   const xz=(m:typeof a)=>m.meshes.flatMap(s=>Array.from(s.positions).filter((_,i)=>i%3!==1));expect(xz(a)).toEqual(xz(b));
   expect(a.facts.recordedFootprintVertices).toBe(9);expect(a.meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
  }
 });
});
