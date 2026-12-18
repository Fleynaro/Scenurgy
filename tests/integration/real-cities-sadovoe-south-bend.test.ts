import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeSouthBend,sadovoeSouthBendEvidence,sadovoeSouthBendCell} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-bend";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import receipt from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-south-bend/surfaces.generated.json";
import stream from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-3.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const whole=[raw as unknown as AreaTile],cut=stream.tiles as unknown as AreaTile[];
function build(lod:LOD,src:readonly AreaTile[]=whole,cell?:string){
 const s=new Survey(lod),counts=drawSadovoeSouthBend(s,src,cell);return {counts,meshes:s.model().meshes};
}
const trimCalls=()=>whole[0]!.streets.find(f=>f.id===sadovoeSouthBendEvidence.lawn)!.polys![0]!.rings[0]!;
const tri=(o:ReturnType<typeof build>)=>o.meshes.reduce((n,m)=>n+m.indices.length/3,0);
describe("Kondratovo archived south bend at Sadovoe",()=>{
 it.each(["near","mid","far"] as const)("retains its native location in full and actual streamed views at %s",lod=>{
  const result=build(lod),clipped=build(lod,cut,sadovoeSouthBendCell);
  expect(clipped).toStrictEqual(result);
  expect(build(lod,cut,"x-2-z-2").meshes).toHaveLength(0);
  expect(result.counts).toEqual({sadovoeSouthBendCurbM:30.005,sadovoeSouthBendLawnRevealM2:11.636,sadovoeSouthBendGravelM2:26.797,sadovoeSouthBendRoadM2:11.410});
 });
 it("fits each original lawn vertex but leaves the north footway side open",()=>{
  const ring=trimCalls(),rim=receipt.curb;
  expect(rim).toStrictEqual([3,2,1,0,8,7,6,5,4].map(i=>ring[i]));
  const northWalk=whole[0]!.streets.find(f=>f.id===sadovoeSouthBendEvidence.footway);
  expect(northWalk?.lines?.[0]?.[0]).toStrictEqual([-18041,-22331]);
  // The lifted footprint is only the actual road/lawn overlap (not a whole second lawn).
  const a=ring.reduce((s,p,i)=>{const q=ring[(i+1)%ring.length]!;return s+p[0]*q[1]-p[1]*q[0];},0);
  expect(receipt.lawnMask.areaM2+receipt.lawnTransition.areaM2).toBeLessThan(Math.abs(a)/2e4*.25);
  expect(receipt.lawnMask.triangles.flat().every(p=>p[2]===34)).toBe(true);
 });
 it("keeps the distinct curb and gravel sources independently gated",()=>{
  const remove=(id:string)=>whole.map(t=>({...t,streets:t.streets.filter(f=>f.id!==id)}));
  const noLawn=build("mid",remove(receipt.park)).counts;
  const noLane=build("mid",remove(receipt.lane)).counts;
  expect(noLawn).toEqual({sadovoeSouthBendCurbM:0,sadovoeSouthBendLawnRevealM2:0,sadovoeSouthBendGravelM2:26.797,sadovoeSouthBendRoadM2:0});
  expect(noLane).toEqual({sadovoeSouthBendCurbM:30.005,sadovoeSouthBendLawnRevealM2:11.636,sadovoeSouthBendGravelM2:0,sadovoeSouthBendRoadM2:11.410});
  expect(tri(build("near"))).toBeGreaterThan(tri(build("far")));
  expect(receipt.gravel.triangles.flat().every(p=>p[2]===31&&p[1]!<-243400)).toBe(true);
 });
});
