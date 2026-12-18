import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northCentralDraftIds as ids,northCentralDraftByGroup as by,northCentralDraftCards} from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-north-central-draft";
import {northCentralDraftLoads} from "../../asset-packs/real-cities/perm/kondratovo/chunks/north-central-draft-loaders";
import {entranceSurvey} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/photo-seven";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
describe("Kondratovo north-central draft owners",()=>{
 it("binds exactly one independent, loadable card per formerly unowned source group",async()=>{
   expect(ids.length).toBe(12);expect(new Set(northCentralDraftCards.map(c=>c.id)).size).toBe(12);
   for(const id of ids){const place=await northCentralDraftLoads[id]();expect(place).toBe(by[id].place);}
 });
 it("keeps every source footprint and archive height in registered global frame",()=>{
  for(const id of ids){const src=tile.buildings.find(b=>b.id===id)!;
   const d=new Survey("far");by[id].place(d,"archive");const m=d.model(),xyz=m.meshes.flatMap(m=>Array.from(m.positions));
   expect(xyz.every(Number.isFinite)).toBe(true);
   const coords=new Set<string>();for(let i=0;i<xyz.length;i+=3)coords.add([Math.round(xyz[i]!*100),Math.round(xyz[i+2]!*100)].join(","));
   for(const p of src.parts)for(const poly of p.polys)for(const ring of poly.rings)for(const pt of ring)expect(coords.has(pt.join(","))).toBe(true);
   const y=xyz.filter((_,i)=>i%3===1);expect(Math.max(...y)).toBeCloseTo(Math.max(...src.parts.map(p=>p.h??.013)),4);
  }
 });
 it("does not promote obscured roof or invent an archive height",async()=>{
  for(const mode of ["panorama","archive"]){const m=await by["1580456504"].card.build({heightMode:mode,lod:"near"});expect(m.facts?.footprintsOnly).toBe(1);expect(m.facts?.maxHeightM).toBe(.013);}
 });
 it("retains four mapped residential doorway stations and eight visible loggias across LODs",async()=>{
   for(const lod of ["near","mid","far"]){const m=await by["105870552"].card.build({lod});const parts=m.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);
    expect(m.facts?.roundedLoggiaStacks).toBe(8);expect(m.facts?.observedStoreys).toBe(5);
    expect(m.facts?.sourceDoorAnchors).toBe(4);
    for(const [id] of entranceSurvey){expect(parts.some(s=>s==="nc7.door."+id)).toBe(true);expect(parts.some(s=>s==="nc7.porch."+id+".outer.rail.1.0")).toBe(true);} expect(m.facts?.publicEntryPorches).toBe(4);
    for(let i=0;i<8;i++)expect(parts.some(s=>s.startsWith("nc7.bay."+i+"."))).toBe(true);
   }
 });
 it("keeps the working roof profiles separate from raw archive mode",async()=>{
   for(const id of ["105867818","1962756978"] as const){
    const working=await by[id].card.build({lod:"mid",heightMode:"panorama"}),raw=await by[id].card.build({lod:"mid",heightMode:"archive"});
    expect(working.meshes.some(m=>m.surfaces?.some(r=>r.part.includes("nc7a.")||r.part.includes("nc2.")))).toBe(true);
    expect(raw.meshes.some(m=>m.surfaces?.some(r=>r.part.includes("nc7a.")||r.part.includes("nc2.")))).toBe(false);
   }
 });
 it("keeps the six-metre church baseline while the visible upper masses are explicitly estimates",async()=>{
  for(const lod of ["near","mid","far"]){const owner=by["105867818"],raw=await owner.card.build({lod,heightMode:"archive"}),working=await owner.card.build({lod,heightMode:"panorama"});
   const maxY=(m:typeof raw)=>Math.max(...m.meshes.flatMap(q=>Array.from(q.positions).filter((_,i)=>i%3===1)));
   expect(maxY(raw)).toBeCloseTo(6,5);expect(working.facts?.estimatedRoofTipM).toBeCloseTo(22.72,2);
   expect(working.facts?.reviewedStreetCameras).toBe(6);expect(maxY(working)).toBeCloseTo(22.72,2);
   expect(working.facts?.northBelfryOpenArches).toBe(3);expect(working.facts?.observedUpperLanterns).toBe(2);
   const p=working.meshes.flatMap(m=>m.surfaces??[]).map(r=>r.part);for(let n=0;n<3;n++)expect(p.includes("nc7a.arc.north."+n+".soffit")).toBe(true);
      const mids=working.meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part==="nc7a.small.roof.band.1").map(r=>{let low=Infinity;for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++)low=Math.min(low,m.positions[m.indices[i]!*3+1]!);return low;}));expect(Math.min(...mids)).toBeCloseTo(6,4);
   const metal=working.meshes.find(m=>m.material==="real-cities:gildedCopper");expect(metal?.stock).toBe("metal");expect(metal?.metallic).toBeGreaterThan(.7);
   expect(raw.meshes.some(m=>m.material==="real-cities:gildedCopper")).toBe(false);
  }
 });
});