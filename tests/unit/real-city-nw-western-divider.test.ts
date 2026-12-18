import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawWesternDivider,dividerEvidence as e,dividerSign,dividerSection} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-western-divider/index";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import data from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x-3-z-1.json";
const tiles=data.tiles as unknown as AreaTile[];
function build(lod:"near"|"mid"|"far",cell?:string){const s=new Survey(lod),f=drawWesternDivider(s,tiles,cell);return{m:s.model(),f};}
describe("Western street frontage of 22, real separate walk and service road",()=>{
 it("takes its axes from the archive and keeps a positive gap all along both independently paved routes",()=>{
  const t=tiles.find(v=>v.key===e.tile)!;
  for(const [id,axis]of [[e.road,e.main],[e.footway,e.walk],[e.service,e.inner],[e.spur,e.cross]]as const){
   const f=t.streets.find(v=>v.id===id)!;const pp=f.lines!.flat().map(x=>[x[0]/100,x[1]/100]);
   for(const p of axis)expect(pp,id).toContainEqual(p);
  }
  for(let z=e.startZ;z<=e.endZ;z+=.18){const k=dividerSection(z);
   expect(k.fenceX-k.walkEast).toBeGreaterThan(.1);expect(k.serviceWest-k.fenceX).toBeGreaterThan(.75);}
  // The mapped ribbons really do overlap near the southern junction; the builder must not paper over this.
  expect(dividerSection(-59).walkWest).toBeLessThan(dividerSection(-59).roadEast);
  expect(dividerSection(-33).walkWest).toBeGreaterThan(dividerSection(-33).roadEast+.5);
  expect(build("near","x-3-z0").m.meshes).toHaveLength(0);
  const s=new Survey("near");drawWesternDivider(s,tiles.map(t=>({...t,streets:t.streets.filter(f=>f.id!==e.footway)})));expect(s.model().meshes).toHaveLength(0);
 });
 it("retains the original pavement, gap in the curb of the real spur, and entirely open source road clearances",()=>{
  const {m,f}=build("mid",e.cell);
  expect(f).toEqual({meters:56.7,panels:21,signs:1,crowns:2});
  const vertices=(part:string)=>m.meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(s=>s.part===part).flatMap(s=>
   Array.from(mesh.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)).map(j=>[mesh.positions[j*3]!,mesh.positions[j*3+1]!,mesh.positions[j*3+2]!]as const)));
  const curb=vertices("nw.divider6378654.curb.face");expect(curb.length).toBeGreaterThan(30);expect(curb.every(([,y,z])=>y<.12&&(z< -44.95||z> -42.47))).toBe(true);
  for(const [x,,z]of vertices("nw.divider6378654.pavementEdge")){const k=dividerSection(z);expect(x).toBeGreaterThanOrEqual(k.roadEast-.001);expect(x).toBeLessThanOrEqual(k.walkWest+.001);}
  for(const [x,,z]of vertices("nw.divider6378654.grass")){const k=dividerSection(z);expect(x).toBeGreaterThanOrEqual(k.walkEast-.001);expect(x).toBeLessThan(k.serviceWest);}
 });
 it("keeps the photographed blue hump board on the planted side, not a fictional crossing",()=>{
  expect(dividerSign.source).toHaveLength(3);expect(dividerSign.angularSeparationDeg).toBeGreaterThan(55);expect(dividerSign.crossViewResidualM).toBeLessThan(.95);
  const [x,,z]=dividerSign.position,k=dividerSection(z);expect(z).toBeGreaterThan(-37);expect(z).toBeLessThan(-33.8);
  expect(x).toBeGreaterThan(k.walkEast-.02);expect(x).toBeLessThan(k.serviceWest);
  const p=build("near").m.meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part));expect(p).toContain("nw.divider6378654.hump.humpSilhouette");
  expect(p.some(id=>id.includes("crossing")||id.includes("zebra")||id.includes("parking"))).toBe(false);
 });
 it("keeps the two independent foliage clusters, two exposed trunks, open wire and meaningful LOD levels",()=>{
  const m=(["near","mid","far"]as const).map(lod=>build(lod).m.meshes),n=m.map(a=>a.reduce((s,v)=>s+v.indices.length/3,0));
  console.log("NW public divider Near/Mid/Far:",n);expect(n[0]).toBeGreaterThan(n[1]!);expect(n[1]).toBeGreaterThan(n[2]!);expect(n[0]).toBeLessThan(11500);
  for(const meshes of m){const p=meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part));
   expect(p).toContain("nw.divider6378654.northHigh");expect(p).toContain("nw.divider6378654.northLow");expect(p).toContain("nw.divider6378654.post");
   expect(p).not.toContain("nw.divider6378654.fencePanel");}
  expect(m[2]!.flatMap(m=>m.surfaces??[]).some(s=>s.part.includes("Wire"))).toBe(false);
 });
});
