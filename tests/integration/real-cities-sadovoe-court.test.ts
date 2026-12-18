import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeCourt,sadovoeCourtAreaM2,sadovoeCourtCell,sadovoeCourtProof} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-court";
import known from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/streets/sadovoe-court/source.json";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import cellEast from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-2-z-2.json";
import other from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-3-z-2.json";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";

const whole=[raw as unknown as AreaTile],east=cellEast.tiles as unknown as AreaTile[],west=other.tiles as unknown as AreaTile[];
function build(lod:"near"|"mid"|"far",src:readonly AreaTile[],cell?:string){const s=new Survey(lod),counts=drawSadovoeCourt(s,src,cell);return {counts,meshes:s.model().meshes};}
describe("Kondratovo southwestern public court",()=>{
 it.each(["near","mid","far"] as const)("uses the same one court and same independent geometry after real cell clipping at %s",lod=>{
  const a=build(lod,whole),b=build(lod,east,sadovoeCourtCell);
  expect(a).toStrictEqual(b);expect(a.counts.sadovoeCourtAreaM2).toBeCloseTo(239.279,2);
  expect(a.counts.sadovoeCourtBoards).toBe(1);expect(a.counts.sadovoeCourtRails).toBeGreaterThan(7);
  expect(a.counts.sadovoeCourtFadedLines).toBe(lod==="far"?0:8);
  expect(new Set(a.meshes.flatMap(m=>m.surfaces!.map(r=>r.part)).filter(k=>k.endsWith(".backboard"))).size).toBe(1);
 });
 it("keeps all four centimetre source corners rather than a convenient right-angle pitch",()=>{
  const {meshes}=build("near",whole);expect(sadovoeCourtProof.sourceId).toBe("1478183");
  const tops=meshes.find(m=>m.part==="realcity.pavement")!.positions;
  const e=new Set<string>();for(let i=0;i<tops.length;i+=3)e.add(Math.round(tops[i]!*100)+"/"+Math.round(tops[i+2]!*100));
  expect([...e].sort()).toEqual(known.enuCM.map(v=>v.join("/")).sort());
  expect(sadovoeCourtAreaM2).toBeCloseTo(239.279,2);
  const xpr=known.enuCM[0]![0]!-known.enuCM[1]![0]!,zpr=known.enuCM[0]![1]!-known.enuCM[1]![1]!;expect(xpr).not.toEqual(0);expect(zpr).not.toEqual(0);
 });
 it("cannot leak into a neighboring game cell or a tile without the actual adjacent green record",()=>{
  expect(build("mid",west,"x-3-z-2").meshes).toHaveLength(0);
  expect(build("mid",whole,"x-2-z-1").meshes).toHaveLength(0);
  expect(build("mid",east.map(t=>({...t,streets:t.streets.filter(f=>f.id!=="3873461")})),sadovoeCourtCell).meshes).toHaveLength(0);
 });
});
