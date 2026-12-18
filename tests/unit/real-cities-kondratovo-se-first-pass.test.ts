import {darkPavilionEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/dark-pitched-pavilion";
import {describe, expect, it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {southeastDraftOwners} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass";
import {southeastDraftLoads} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/loads";
import evidence from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/southeast-first-pass/review.json";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/archive-inventory.json";
describe("Kondratovo southeast first pass: atlas ownership, true envelopes and visible public surfaces",()=>{
 it("binds one independently loadable card to each of the seven archive groups",async()=>{
  const keys=southeastDraftOwners.map(o=>o.id).sort();
  expect(keys).toEqual(["105861557","1580506084","3095703761","3904628370","4164973759","4320688758","6986000330"].sort());
  expect(Object.keys(southeastDraftLoads).sort()).toEqual(keys);
  for(const owner of southeastDraftOwners)expect(await southeastDraftLoads[owner.id]!()).toBe(owner.place);
 });
 it.each(["near","mid","far"] as const)("preserves map position, silhouette envelope, heights and finite geometry on %s",lod=>{
  for(const owner of southeastDraftOwners){
   const src=tile.buildings.find(o=>o.id===owner.id)!;
   const corners=src.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat())).map(p=>[p[0]!/100,p[1]!/100]);
   for(const mode of ["panorama","archive"] as const){const s=new Survey(lod),f=owner.place(s,mode); const mesh=s.model().meshes;
    expect(f.archivedParts).toBe(src.parts.length);
    const archiveRoof=Math.max(...src.parts.map(p=>p.h??0));expect(f.archiveRoofMaxM).toBe(archiveRoof);
    expect(f.displayedRoofMaxM).toBe(owner.id==="3904628370"&&mode==="panorama"?darkPavilionEvidence.ridgeM:archiveRoof);
    let highest=-Infinity;const bounds=[Infinity,-Infinity,Infinity,-Infinity];for(const m of mesh){
     expect(m.indices.length%3).toBe(0);expect(m.positions.every(Number.isFinite)).toBe(true);expect(m.normals?.every(Number.isFinite)).toBe(true);
     for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,z=m.positions[i+2]!;highest=Math.max(highest,m.positions[i+1]!);bounds[0]=Math.min(bounds[0]!,x);bounds[1]=Math.max(bounds[1]!,x);bounds[2]=Math.min(bounds[2]!,z);bounds[3]=Math.max(bounds[3]!,z);}
    }
    expect(highest).toBeCloseTo(f.displayedRoofMaxM,4);
    const original=[Math.min(...corners.map(p=>p[0]!)),Math.max(...corners.map(p=>p[0]!)),Math.min(...corners.map(p=>p[1]!)),Math.max(...corners.map(p=>p[1]!))];
    for(let i=0;i<4;i++)expect(Math.abs(original[i]!-bounds[i]!)).toBeLessThan(.25);
   }
  }
 });
 it("keeps all six native residential entry markers and does not invent an entrance where the street view is blocked",()=>{
  for(const owner of southeastDraftOwners){const s=new Survey("near");owner.place(s);const surfaces=s.model().meshes.flatMap(m=>m.surfaces??[]);
   expect(surfaces.filter(p=>String(p.part).includes(".mappedEntrance")).length).toBe(owner.id==="105861557"?6:0);
   const item=evidence.find(f=>f.id===owner.id)!;expect(new Set(item.reviewedStations).size).toBe(2);
   if(item.kind==="archive-only"){expect(item.witnesses).toHaveLength(0);expect(surfaces.some(s=>String(s.part).includes("glazing"))).toBe(false);}
  }
 });
 it("keeps the two witnessed loggia stacks and public porch in their own measured facade bays",()=>{
  const owner=southeastDraftOwners.find(o=>o.id==="105861557")!,s=new Survey("mid");owner.place(s);const meshes=s.model().meshes,ids=meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  const walls=meshes.find(m=>(m.surfaces??[]).some(r=>String(r.part).endsWith(".wall")));expect(walls?.stock).toBe("plaster");
  for(const e of [73,79])expect(ids.filter(x=>x.includes(".edge0."+e+".observedLoggiaApron"))).toHaveLength(4);
  expect(ids.filter(x=>x.endsWith(".observedPorchCap"))).toHaveLength(2);
 });
 it.each(["near","mid","far"] as const)("keeps the Suvorova storefront parts separate and doesn't copy the north-west cladding onto the main row on %s",lod=>{
  const owner=southeastDraftOwners.find(o=>o.id==="3095703761")!,s=new Survey(lod);owner.place(s);
  const ids=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  const orange=ids.filter(id=>id.includes(".orangeCompositeSkin"));
  expect(orange).toHaveLength(4);expect(orange.every(id=>id.includes(".5961131397."))).toBe(true);
  expect(ids.filter(id=>id.includes(".edge0.2.pavilionRecess"))).toHaveLength(1);
  expect(ids.some(id=>id.includes(".2626850994.")&&id.includes(".edge0.0.closedPanel"))).toBe(true);
  expect(ids.filter(id=>id.includes(".display")).every(id=>id.includes(".2626850994.")&&id.includes(".edge0.0."))).toBe(true);
  expect(ids.some(id=>id.includes(".5961131397.")&&id.includes(".visibleMarketWord"))).toBe(false);
  const archive=new Survey(lod);owner.place(archive,"archive");
  expect(archive.model().meshes.flatMap(m=>m.surfaces??[]).every(r=>!String(r.part).includes(".orangeCompositeSkin"))).toBe(true);
 });
 it("shows distinct blue panel partitions only on the two witnessed brick faces and retains six original public entrance markers on the residential neighbor",()=>{
  const ann=southeastDraftOwners.find(o=>o.id==="1580506084")!,home=southeastDraftOwners.find(o=>o.id==="105861557")!;
  const s=new Survey("near");ann.place(s);home.place(s);const ids=s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  expect(ids.filter(x=>x.includes(".1580506084.")&&x.includes("LouverShadow"))).toHaveLength(2);
  expect(ids.filter(x=>x.includes(".1580506084.")&&x.includes("Blue")).every(x=>x.includes(".edge0.1.")||x.includes(".edge0.2."))).toBe(true);
  expect(ids.filter(x=>x.endsWith(".mappedEntrance"))).toHaveLength(6);
  expect(ids.filter(x=>x.endsWith(".observedTread"))).toHaveLength(2);
  expect(ids.filter(x=>x.endsWith(".observedLoggiaInfill"))).toHaveLength(1);
 });
});
