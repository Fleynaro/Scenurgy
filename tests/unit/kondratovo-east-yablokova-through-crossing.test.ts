import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEastStreetfront,eastStreetfrontBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront";
import {drawEastThroughCrossing,eastThroughCrossingBounds,eastThroughCrossingSource,eastThroughCrossingMetrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/east-through-crossing";

const build=(lod:"near"|"mid"|"far",cell?:string)=>{
 const s=new Survey(lod);drawEastThroughCrossing(s,cell);return s.model({});
};
describe("separate surveyed through-street zebra at Yablokova",()=>{
 it("takes its two approaches and crossing from the unchanged, exactly joined public axes",()=>{
  const {sourceLines:v,arterial}=eastThroughCrossingSource;
  expect(arterial).toBe("7678982");
  expect(v["10060412"].at(-1)).toEqual(v["4923255"][0]);
  expect(v["18853536"][0]).toEqual(v["4923255"][1]);
  expect(eastThroughCrossingMetrics.approachesM).toBeCloseTo(22.5016,3);
  expect(eastThroughCrossingMetrics.axisM).toBeCloseTo(6.7913,3);
  expect(eastThroughCrossingMetrics.roadContactM).toBeGreaterThan(3);
  expect(eastThroughCrossingMetrics.roadOverlapM2).toBe(0);
  expect(eastThroughCrossingMetrics.lawnOverlapM2).toBe(0);
 });
 it("registers on the existing expansion cell without re-owning either transit crossing",()=>{
  const k="x12-z10",bounds=eastThroughCrossingBounds[k],parent=eastStreetfrontBounds[k]!;
  expect(Object.keys(eastThroughCrossingBounds)).toEqual([k]);
  expect(bounds[1]).toBeGreaterThan(1004);
  expect(parent[0]).toBeLessThanOrEqual(bounds[0]!);
  expect(parent[1]).toBeLessThanOrEqual(bounds[1]!);
  expect(parent[2]).toBeGreaterThanOrEqual(bounds[2]!);
  expect(parent[3]).toBeGreaterThanOrEqual(bounds[3]!);
  expect(build("near","x11-z10").meshes).toHaveLength(0);
  const a=new Survey("near");drawEastStreetfront(a,k);
  const parts=a.model({}).meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
  expect(parts.some(p=>p.includes(".transitTurnaround."))).toBe(true);
  expect(parts.some(p=>p.includes(".throughCrossing.4923255."))).toBe(true);
 });
 it("has the documented bands, two crossing signs and one lower plate, never a new roadway layer",()=>{
  expect(eastThroughCrossingMetrics.stripeCount).toBe(7);
  const m=build("near"),parts=m.meshes.flatMap(v=>v.surfaces??[]).map(r=>r.part);
  expect(parts.filter(p=>p.endsWith(".raisedFeatureBoard.plate"))).toHaveLength(1);
  expect(parts.filter(p=>p.endsWith(".plate"))).toHaveLength(3);
  expect(parts.some(p=>p.includes(".white."))).toBe(true);expect(parts.some(p=>p.includes(".yellow."))).toBe(true);
  expect(parts.every(p=>!p.includes(".road."))).toBe(true);
  const t=["near","mid","far"].map(l=>measure(build(l as "near"|"mid"|"far")).triangles);
  console.info("Yablokova through-crossing Near/Mid/Far triangles",t);
  expect(t[0]!).toBeGreaterThan(t[1]!);expect(t[1]!).toBeGreaterThan(t[2]!);
  expect(t[0]).toBeLessThan(360);
 });
});
