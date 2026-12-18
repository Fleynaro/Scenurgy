import {expect,it} from "vitest";
import {cell} from "../../asset-packs/real-cities/perm/kondratovo/stream/provider";
import gallery from "../../asset-packs/real-cities/gallery-full";
import type {GalleryModel} from "@scenurgy/asset-sdk";
const district=gallery.find(g=>g.id==="perm-kondratovo-karl-marx")!;
const on={...district.presets[0]!.values,archiveBuildings:"on"} as const;
const off={...on,archiveBuildings:"off"} as const;
const parts=(m:GalleryModel)=>m.meshes.flatMap(v=>(v.surfaces??[]).map(r=>r.part));
function has(m:GalleryModel,k:string){return parts(m).some(p=>p.includes(k));}
function geometry(m:GalleryModel,key:string){
 return m.meshes.flatMap(v=>(v.surfaces??[]).filter(r=>r.part.includes(key)).map(r=>[
  r.part,Array.from(v.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>Array.from(v.positions.subarray(i*3,i*3+3))),
 ]));
}
function unchanged(a:GalleryModel,b:GalleryModel,key:string){
 const positions=geometry(a,key);
 expect(positions.length).toBeGreaterThan(0);
 expect(geometry(b,key)).toEqual(positions);
}

it("turns off archive-only western buildings in the live stream cell without moving the road",async()=>{
 const [all,reviewed]=await Promise.all([cell!(on,"x-17-z11","near"),cell!(off,"x-17-z11","near")]);
 expect(has(all,"105861917")).toBe(true);
 expect(has(reviewed,"105861917")).toBe(false);
 unchanged(all,reviewed,"lesnayaWestBlock.");
});

it("turns off the eastern archive owner in a detailed cell but retains the original streets",async()=>{
 const [all,reviewed]=await Promise.all([cell!(on,"x13-z13","near"),cell!(off,"x13-z13","near")]);
 expect(has(all,"5413008086")).toBe(true);
 expect(has(reviewed,"5413008086")).toBe(false);
 unchanged(all,reviewed,"kondratovo.mulyanka.outer.x13-z13.lane");
});

it("skips archive parts in the overview and full build, without hiding surveyed Yablokova or the river",async()=>{
 const [yes,no,full]=await Promise.all([cell!(on,"overview","far"),cell!(off,"overview","far"),district.build({...off,lod:"mid"})]);
 for(const m of [no,full]){
  expect(has(m,"rough1580379904.")).toBe(false);
  expect(has(m,"centralSlobodskaya.")).toBe(true);
  expect(has(m,"105861917")).toBe(false);
  expect(has(m,"5413008086")).toBe(false);
  expect(has(m,"4555975471")).toBe(false);
  expect(has(m,"kondratovo.5733085417.")).toBe(true);
  expect(has(m,"kondratovo.6013131836.")).toBe(true);
  expect(has(m,"mulyankaNorth.")).toBe(true);
  expect(has(m,"lesnayaWestBlock.")).toBe(true);
 }
 expect(has(yes,"rough1580379904.")).toBe(true);
 unchanged(yes,no,"centralSlobodskaya.");
 expect(has(yes,"105861917")).toBe(true);
 expect(has(yes,"5413008086")).toBe(true);
 unchanged(yes,no,"mulyankaNorth.");
 unchanged(yes,no,"lesnayaWestBlock.");
},40000);