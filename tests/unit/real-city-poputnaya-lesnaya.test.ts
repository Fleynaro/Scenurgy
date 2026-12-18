import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawPoputnayaLesnaya as draw,poputnayaLesnayaSource as src,poputnayaLesnayaCells as cells,poputnayaLesnayaHouses as houses} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21488-9901/poputnaya-lesnaya";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/raduzhnaya-northwest/source.json";
import taezhnaya from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/taezhnaya-raduzhnaya/source.json";
import kirova from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21489-9902/kirova-taezhnaya/source.json";
import original from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/second-dalnyaya-west/source.json";
import existing from "../../asset-packs/real-cities/perm/kondratovo/area/owners.json";

describe("West source road connects the Poputnaya turn to 10th Lesnaya",()=>{
 it("continues the exact 11852078 endpoint and turns at a shared archive node",()=>{
  const [approach,branch]=src.segments;
  expect(approach!.id).toBe("11852078");
  expect(branch!.id).toBe("11982577");
  expect(approach!.points[0]).toEqual(before.segments.at(-1)!.points.at(-1));
  expect(approach!.points.at(-1)).toEqual(branch!.points[0]);
  expect(branch!.points.at(-1)).toEqual([-1480.40188,1171.2318]);
  expect(src.junctions.map(j=>j.label)).toEqual([null,"2887325","2922203"]);
  expect(src.roadLengthM).toBe(419.978);
 });
 it("keeps the original source parts intact and introduces no duplicate owners",()=>{
  const previous=new Set([...Object.keys(existing),...before.owners.map(o=>o.id),...taezhnaya.owners.map(o=>o.id),...kirova.owners.map(o=>o.id),...original.owners.map(o=>o.id)]);
  expect(src.owners.some(item=>previous.has(item.id))).toBe(false);
  expect(Object.keys(houses).sort()).toEqual(src.owners.map(o=>o.id).sort());
  expect(src.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(5);
  const a=draw(new Survey("near"));
  expect(a.groups).toBe(8);expect(a.sourceHeights).toBe(9);expect(a.footprints).toBe(0);
 });
 it("retains the same built and road coverage in express and streamed LOD",()=>{
  const full=draw(new Survey("near")), chunks=cells.map(cid=>draw(new Survey("far"),cid));
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(chunks.reduce((n,r)=>n+r[k],0)).toBe(full[k]);
  expect(draw(new Survey("near"),"x50-z50")).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:0});
  expect(full.roadTriangles).toBeGreaterThan(10);
 });
});
