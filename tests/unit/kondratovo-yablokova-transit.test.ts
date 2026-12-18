import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {eastStreetfrontBounds,drawEastStreetfront} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront";
import {drawTransitEdge,transitEdgeBounds,transitMetrics,transitSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-streetfront/transit";

const capture=(lod:"near"|"mid"|"far",cell?:string,base=lod)=>{
 const s=new Survey(lod,base);
 drawTransitEdge(s,cell);
 return s.model({});
};
describe("Kondratovo public Yablokova transit loop",()=>{
 it("keeps the original source road/footway chain and protected island",()=>{
  const {features:f}=transitSource;
  expect(f["13014616"].geometry).toHaveLength(13);
  expect(f["731967"].geometry[0]).toEqual(f["1793104"].geometry[0]);
  expect(f["731967"].geometry[1]).toEqual(f["6013005"].geometry[0]);
  expect(f["4945797"].geometry[1]).toEqual(f["1793104"].geometry[1]);
  expect(transitMetrics.axisM).toBeCloseTo(58.301,2);
  expect(transitMetrics.stripes).toBe(17);
  expect(transitMetrics.roadIslandContactM).toBeGreaterThan(20);
  expect(transitMetrics.roadIslandOverlapM2).toBe(0);
  expect(transitMetrics.roadParkOverlapM2).toBe(0);
  expect(transitMetrics.roadArterialOverlapM2).toBe(0);
 });
 it("apportions authored surface to the two already registered streamed cells",()=>{
  expect(Object.keys(transitEdgeBounds).sort()).toEqual(["x11-z10","x12-z10"]);
  for(const [cell,b] of Object.entries(transitEdgeBounds)){
   const t=eastStreetfrontBounds[cell]!;
   expect(t[0]).toBeLessThanOrEqual(b[0]!);expect(t[1]).toBeLessThanOrEqual(b[1]!);
   expect(t[2]).toBeGreaterThanOrEqual(b[2]!);expect(t[3]).toBeGreaterThanOrEqual(b[3]!);
   const p=new Survey("near");drawEastStreetfront(p,cell);
   const r=p.model({}).meshes.flatMap(m=>m.surfaces??[]).some(a=>a.part.includes("transitTurnaround"));
   expect(r).toBe(true);
  }
  expect(capture("near","x12-z11").meshes).toHaveLength(0);
 });
 it("keeps complete asphalt and sidewalk in Far, with only street poles deferred",()=>{
  const near=measure(capture("near")).triangles,mid=measure(capture("mid")).triangles,far=measure(capture("far")).triangles;
  const full=measure(capture("near",undefined,"far")).triangles;
  console.info("Transit Near/Mid/Far/full triangles",near,mid,far,full);
  expect(near).toBeGreaterThan(mid);expect(mid).toBeGreaterThan(far);expect(full).toBe(far);
  expect(near).toBeLessThan(800);
  expect(Object.keys(transitMetrics.areas).sort()).toEqual(["curb","platform","road","stripe"]);
 });
});
