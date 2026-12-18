import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {sourcePoint} from "../../asset-packs/real-cities/perm/kondratovo/coords";
import {houseThreeNorthTower} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/three-north-tower";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/three-north-tower.json";
const id="kondratovo.772956065.772956065.";
const sourceRing=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const list=(s:Survey)=>s.model().meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part));
const lods=["near","mid","far"] as const;
describe("Kondratovo north tower 3",()=>{
 it("keeps all 12 archival outer corners and single source volume with its original roof at 27 metres",()=>{
  expect(sourceRing).toHaveLength(12);
  for(const lod of lods)for(const mode of ["panorama","archive"] as const){
   const d=new Survey(lod),f=houseThreeNorthTower.place(d,mode);
   expect([f.sourceVolumes,f.anchoredDoors,f.archiveRoofMaxM,f.renderedRoofMaxM]).toEqual([1,0,27,mode==="archive"?27:32.1]);
   const got=new Set<string>();
   for(const a of d.model().meshes)for(const s of a.surfaces??[]){
    if(s.part!==id+"roof")continue;
    for(const i of a.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)){
     expect(a.positions[i*3+1]!).toBeCloseTo(mode==="archive"?27:29.4,4);
     got.add([a.positions[i*3]!,a.positions[i*3+2]!].join(":"));
    }
   }
   expect(got).toEqual(new Set(sourceRing.map(p=>p.map(Math.fround).join(":"))));
   expect(list(d).some(s=>s===id+"northRoofStep")).toBe(mode==="panorama");
  }
 });
 it("shows a mostly blank east end, two independent upper southern stacks and the paired rear window bands at every LOD",()=>{
  for(const lod of lods){
   const d=new Survey(lod);houseThreeNorthTower.place(d);
   const p=list(d),east=p.filter(s=>s.startsWith(id+"wall.0.0.")),street=p.filter(s=>s.startsWith(id+"wall.0.3.")),
     rear=p.filter(s=>s.startsWith(id+"wall.0.11."));
   expect(east.some(s=>s.includes("pane")||s.includes(".glass.")||s.includes(".casing"))).toBe(false);
   expect(east.filter(s=>s.includes(".eastStackJoint."))).toHaveLength(8);
   for(let f=1;f<=8;f++)for(const g of ["wideSouthLoggia.","narrowWestLoggia."])
    expect(street.some(s=>s.endsWith(g+f+".apron"))).toBe(true);
   for(let f=2;f<=8;f++)for(const g of [0,1])
    expect(rear.some(s=>s.endsWith("northWindowRibbon."+g+"."+f+".casing"))).toBe(true);
   expect(rear.some(s=>s.includes("wideSouthLoggia"))).toBe(false);
  }
  const b=lods.map(lod=>houseThreeNorthTower.card.build({lod}).meshes.reduce((n,m)=>n+m.indices.length/3,0));
  expect(b[0]!).toBeGreaterThan(b[1]!);expect(b[1]!).toBeGreaterThan(b[2]!);
 });
});
