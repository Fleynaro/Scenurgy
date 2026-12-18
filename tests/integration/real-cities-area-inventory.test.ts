import {describe,expect,it} from "vitest";
import {checkedGalleryValues} from "@scenurgy/asset-sdk";
import {areaTiles} from "../../asset-packs/real-cities/perm/kondratovo/area/catalog.generated";
import {archiveDistrict} from "../../asset-packs/real-cities/perm/kondratovo/area/draw";
import {promotedGroups} from "../../asset-packs/real-cities/perm/kondratovo/area/district";
import meta from "../../asset-packs/real-cities/perm/kondratovo/area/manifest.json";
import cards from "../../asset-packs/real-cities/gallery";
import type {AreaTile} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
describe("One registered location, four independent source owners",()=>{
 it("matches the independently surveyed red area and indexes all 342 true intersections exactly once",()=>{
  expect(areaTiles.map(t=>t.key).sort()).toEqual(["15/21490/9902","15/21490/9903","15/21491/9902","15/21491/9903"]);
  expect(meta.extentM2).toBeGreaterThan(516000);expect(meta.extentM2).toBeLessThan(519000);
  expect(meta.borderUncertaintyM).toBe(13);
  const gs=areaTiles.flatMap(t=>t.buildings);expect(gs.length).toBe(342);
  expect(new Set(gs.map(g=>g.id)).size).toBe(gs.length);
  for(const id of promotedGroups)expect(gs.some(g=>g.id===id)).toBe(true);
  expect(gs.find(g=>g.id==="105887111")?.refs).toEqual(["15/21490/9902","15/21490/9903"]);
  expect(gs.some(g=>g.refs.includes("15/21491/9903")&&g.refs.includes("15/21490/9903"))).toBe(true);
  expect(gs.flatMap(g=>g.parts).every(p=>p.h===null||p.h>0)).toBe(true);
  for(const t of areaTiles)expect(t.streets.some(f=>f.kind==="road")).toBe(true);
  expect(areaTiles.flatMap(t=>t.streets).filter(f=>f.kind==="parking")).toHaveLength(17);
 });
 it("batches archived volumes without duplicating promoted houses or incurring one draw per roof",()=>{
  const x=archiveDistrict(areaTiles,promotedGroups,false),ids=x.meshes.flatMap(m=>(m.surfaces??[]).map(s=>s.part));
  expect(x.facts?.["Unverified gray source buildings"]).toBe(342-promotedGroups.size);
  expect(x.meshes.length).toBeLessThanOrEqual(32);
  expect(x.meshes.reduce((n,m)=>n+m.positions.byteLength+(m.normals?.byteLength??0)+m.indices.byteLength,0)).toBeLessThan(10_000_000);
  for(const id of promotedGroups)expect(ids.some(k=>k.startsWith("source.g"+id+"."))).toBe(false);
  for(const m of x.meshes){expect(m.positions.every(Number.isFinite)).toBe(true);expect(m.indices.length%3).toBe(0);}
  expect(archiveDistrict([...areaTiles].reverse(),promotedGroups,false).facts).toMatchObject(x.facts??{});
 });
 it("keeps uncertain heights flat, missing cells absent, and an inherited source-geometry hole open",()=>{
  const tile:AreaTile={key:"15/1/1",available:true,sourceCount:1,streets:[],
   buildings:[{id:"9",refs:["15/1/1"],parts:[{id:"8",h:null,polys:[{rings:[[[0,0],[400,0],[400,400],[0,400]],[[100,100],[100,300],[300,300],[300,100]]],
   roof:[0,1,7,0,7,4,1,2,6,1,6,7,2,3,5,2,5,6,3,0,4,3,4,5]}]}]}]};
  const m=archiveDistrict([tile,{...tile,key:"15/1/2",available:false}],new Set(),false);
  expect(m.meshes).toHaveLength(1);expect(m.facts?.["Parts with unknown height (flat only)"]).toBe(1);
  const mesh=m.meshes[0]!;let total=0;
  for(let i=0;i<mesh.indices.length;i+=3){const a=mesh.indices[i]!*3,b=mesh.indices[i+1]!*3,c=mesh.indices[i+2]!*3,p=mesh.positions;
    total+=Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[c]!-p[a]!)*(p[b+2]!-p[a+2]!))/2;
  }expect(total).toBe(12);
 });
 it("keeps the exact legacy gallery id as the whole selected district, with calibrated presets independent of selection",async()=>{
  const c=cards.find(x=>x.id==="perm-kondratovo-karl-marx")!,preset=c.presets[0]!;
  expect(preset.values.view).toBe("overview");const m=await c.build(checkedGalleryValues(c,preset.values));
  expect(m.facts?.["Исходных чанков"]).toBe(4);expect(m.facts?.["Зданий / групп по карте"]).toBe(342);
  const less=await c.build(checkedGalleryValues(c,{...preset.values,archiveBuildings:"off"}));
  expect(less.facts?.["Unverified gray source buildings"]).toBe(0);
  expect(m.meshes.reduce((s,row)=>s+row.indices.length,0)).toBeGreaterThan(less.meshes.reduce((s,row)=>s+row.indices.length,0));
  expect(c.presets.filter(p=>p.values.view==="original")).toHaveLength(2);
 });
});
