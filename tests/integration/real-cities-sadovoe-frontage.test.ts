import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import {sadovoeFrontageCell,drawSadovoeFrontage,sadovoeFrontageParkingSlots,sadovoeArchiveWestEdge,sadovoeFrontageLamp,sadovoeFrontageEvidence as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-frontage";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import streamed from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-3.json";
const tile=raw as unknown as AreaTile;
describe("photographed Sadovoe frontage alongside the existing source road",()=>{
 it("binds the whole selection and the one clipped game cell, never a sibling or missing road",()=>{
  for(const [tiles,cell,ok] of [[[tile],undefined,true],[streamed.tiles as unknown as AreaTile[],sadovoeFrontageCell,true],
   [[tile],"x-2-z-2",false],[[{...tile,streets:[]}],sadovoeFrontageCell,false]] as const){
   const s=new Survey("mid"),t=drawSadovoeFrontage(s,tiles,cell);expect(t.sadovoeParkingPoses).toBe(ok?6:0);
   expect(t.sadovoePaint).toBe(ok?5:0);expect(s.model().meshes.length>0).toBe(ok);}
 });
 it("joins the original 4.2m ribbon without covering the road, and preserves six separate virtual poses",()=>{
  const [a,b]=e.nativeSegment,dn=b[1]-a[1],dx=b[0]-a[0],len=Math.hypot(dx,dn);
  for(const n of e.frontLimits){const x=sadovoeArchiveWestEdge(n);
   expect(((a[0]-x)*dn+(n-a[1])*dx)/len).toBeCloseTo(2.1,10);}
  for(const slot of sadovoeFrontageParkingSlots){const [x,,n]=slot.position;expect(slot.autoPlace).toBe(false);expect(slot.access).toBe("clearance-review");
   expect(x+1.93).toBeLessThan(sadovoeArchiveWestEdge(n));expect(x-1.93).toBeGreaterThan(e.rear[1][0]);
   expect("x"+Math.floor(x/96)+"-z"+Math.floor(n/96)).toBe(sadovoeFrontageCell);}
  const ns=sadovoeFrontageParkingSlots.map(p=>p.position[2]);expect(Math.min(...ns.slice(1).map((v,i)=>v-ns[i]!))).toBeGreaterThan(1.7);
 });
 it.each(["near","mid","far"] as const)("keeps all directly visible paint at %s and no vehicle or guide geometry",lod=>{
  const s=new Survey(lod);drawSadovoeFrontage(s,[tile]);const ms=s.model().meshes,names=ms.flatMap(m=>m.surfaces!.map(r=>r.part));
  expect(names).toContain("sadovoe.parking.light.mast");expect(names).toContain("sadovoe.parking.light.lens");
  const lamp=sadovoeFrontageLamp;expect(lamp.foot[0]).toBeLessThan(e.rear[0][0]-2);expect(Math.abs(lamp.head[1]-8.72)).toBeLessThan(.001);
  expect(names.filter(n=>n.includes(".paint."))).toHaveLength(5);expect(names.every(n=>n.startsWith("sadovoe.parking."))).toBe(true);
  for(const m of ms)expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);
 });
});
