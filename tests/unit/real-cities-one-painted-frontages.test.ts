import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {houseOnePaintedEast} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/one-painted-east";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/one-painted-east.json";

const lods=["near","mid","far"] as const;
const tower="kondratovo.57228040.105882370", low="kondratovo.57228040.1580622454";
const tagsWith=(tags:readonly string[],needle:string,end="")=>new Set(tags.filter(n=>n.includes(needle)&&n.endsWith(end))).size;
function draw(lod:typeof lods[number],mode:"panorama"|"archive"="panorama"){
  const s=new Survey(lod),f=houseOnePaintedEast.place(s,mode),meshes=s.model().meshes,
    tags=meshes.flatMap(m=>(m.surfaces??[]).map(r=>String(r.part)));
  const vertices=(part:string)=>meshes.flatMap(m=>(m.surfaces??[]).filter(r=>r.part===part)
    .flatMap(r=>Array.from({length:r.indexCount},(_,i)=>{
      const v=m.indices[i+r.firstIndex]!*3;return [m.positions[v]!,m.positions[v+1]!,m.positions[v+2]!] as const;
    })));
  return {f,meshes,tags,vertices,triangles:meshes.reduce((acc,m)=>acc+m.indices.length/3,0)};
}
describe("Kondratovo 57228040 north/courtyard and bakery",()=>{
 it.each(lods)("preserves both native volumes and does not create missing map entry pins on %s",lod=>{
  const after=draw(lod),archive=draw(lod,"archive");
  expect(after.f.anchoredDoors).toBe(0);
  expect(after.f.sourceVolumes).toBe(2);
  expect(after.f.facadeObservations).toBe(6);
  expect(after.f.archiveRoofMaxM).toBe(15);
  expect(after.f.renderedRoofMaxM).toBe(15);
  expect(source.parts.map(p=>p.rings[0]!.length)).toEqual([58,19]);
  for(const p of source.parts){
   const key="kondratovo.57228040."+p.id;
   expect(after.vertices(key+".base")).toEqual(archive.vertices(key+".base"));
   expect(after.vertices(key+".roof")).toEqual(archive.vertices(key+".roof"));
   expect(after.vertices(key+".roof")).toHaveLength(p.roof.length);
   expect(after.vertices(key+".roof").every(([,y])=>y===p.height)).toBe(true);
  }
  expect(after.tags.some(t=>t.includes(".entry."))).toBe(false);
  expect(tagsWith(after.tags,".paintedOneObservedLobby.",".frame")).toBe(2);
  expect(tagsWith(archive.tags,".paintedOneObservedLobby.")).toBe(0);
 });
 it.each(lods)("retains painted field and white bay boundaries and a distinct attached bakery on %s",lod=>{
  const d=draw(lod),north=[20,24,28,32],court=[1,10,14];
  for(const e of [...north,...court]){
   expect(tagsWith(d.tags,tower+".wall.0."+e+".paintedOneGlazed.",".apron")).toBe(4);
  }
  for(const e of [12,16,18,26,34,57]){
   expect(d.tags.some(p=>p===tower+".wall.0."+e+".paintedOneRedCutField")).toBe(true);
   expect(d.tags.some(p=>p===tower+".wall.0."+e+".paintedOneGoldField")).toBe(true);
  }
  expect(tagsWith(d.tags,".wall.0.22.paintedOneStairLight.",".pane.0")).toBe(4);
  expect(d.tags.some(t=>t===tower+".wall.0.56.ochreVertical")).toBe(true);
  expect(d.tags.some(t=>t===low+".wall.0.13.paintedOneAnnexBlue")).toBe(true);
  expect(d.tags.some(t=>t===low+".wall.0.15.paintedOneAnnexBlue")).toBe(true);
  expect(tagsWith(d.tags,tower+".wall.0.13.paintedOneAnnex")).toBe(0);
  for(const token of ["paintedOneAnnexNorthText","paintedOneAnnexEastText"])
    expect(tagsWith(d.tags,token)).toBeGreaterThan(0);
 });
 it("keeps shader colors and small shop lettering separate from archive / Far detail",()=>{
   const near=draw("near"),mid=draw("mid"),far=draw("far"),archive=draw("near","archive");
   expect(near.triangles).toBeGreaterThan(mid.triangles);
   expect(mid.triangles).toBeGreaterThan(far.triangles);
   expect(far.triangles).toBeLessThan(near.triangles*.55);
   expect(tagsWith(near.tags,".ya.")).toBeGreaterThan(0);
   expect(tagsWith(far.tags,".ya.")).toBe(0);
   expect(tagsWith(archive.tags,".paintedOneAnnex")).toBe(0);
 });
});
