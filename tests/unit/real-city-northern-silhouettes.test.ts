import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthernSilhouettes,northernSilhouetteByGroup,northernSilhouetteCards,northernSilhouetteIds}
  from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-northern-silhouettes";
import blue from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/two-two-blue-tower.json";
import steps from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/surveyed-houses/two-four-stepped.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/surveyed-houses/three-north-tower.json";
import gable from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eleven-low-gable.json";
import yellow from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/surveyed-houses/two-a-brick-loggias.json";
const sources=[blue,steps,north,gable,yellow];
const build=(g:string,lod:LOD="near",mode:"archive"|"panorama"="panorama")=>
  northernSilhouetteByGroup[g]!.card.build({lod,heightMode:mode});
const parts=(m:ReturnType<Survey["model"]>)=>m.meshes.flatMap(mesh=>(mesh.surfaces??[]).map(x=>x.part));
function xyz(m:ReturnType<Survey["model"]>,suffix:string){
 return m.meshes.flatMap(mesh=>(mesh.surfaces??[]).filter(s=>s.part.endsWith(suffix)).flatMap(s=>
   Array.from({length:s.indexCount},(_,i)=>{const n=mesh.indices[s.firstIndex+i]!*3;
    return [mesh.positions[n]!,mesh.positions[n+1]!,mesh.positions[n+2]!] as const;})));
}

describe("northern silhouette extensions",()=>{
 it("ships only five selected owners and the original integral volumes",()=>{
   expect(northernSilhouetteIds).toEqual(sources.map(x=>x.group));
   expect(northernSilhouetteCards.map(c=>c.id)).toEqual(sources.map(x=>x.id));
   expect(northernSilhouetteByGroup["6151909149"]).toBeUndefined();
   const sizes=[];
   for(const lod of ["near","mid","far"] as const){
     const d=new Survey(lod);
     expect(drawNorthernSilhouettes(d)).toEqual({silhouetteBuildings:5,silhouetteVolumes:14,
       silhouetteFacadeStations:15,silhouetteResidentialDoors:1}); // the verified south 2A wall adds three distinct views
     const m=d.model();
     expect(m.meshes.every(mesh=>mesh.positions.every(Number.isFinite))).toBe(true);
     sizes.push(m.meshes.reduce((s,x)=>s+x.indices.length/3,0));
   }
   expect(sizes[2]).toBeLessThan(sizes[1]!);
 });
 it("drops hidden roof-cap foundations, keeping exact archive roof heights",()=>{
   for(const [owner,base,top,capIds] of [
     [blue.group,48,51,["6986036290"]],
     [steps.group,27,30,["6986036070","6986036170"]],
   ] as const){
     const m=build(owner,"mid");
     for(const cap of capIds){
       const prefix="kondratovo."+owner+"."+cap;
       expect(parts(m)).not.toContain(prefix+".base");
       const foot=xyz(m,prefix+".wall.0.0.foot");
       expect(foot.length).toBeGreaterThan(0);
       expect(Math.min(...foot.map(x=>x[1]))).toBe(base);
       expect(xyz(m,prefix+".roof").every(x=>x[1]===top)).toBe(true);
     }
   }
 });
 it("keeps the actual stitched blue outline physical, not an extra seam wall",()=>{
   expect(blue.parts[0]!.source.length).toBe(2);
   for(const tileAxis of [0,1] as const){
     const r=blue.parts[0]!.rings[0]!;
     const cut=r.some(q=>q[tileAxis]!<16384)&&r.some(q=>q[tileAxis]!>16384);
     if(cut)expect(r.some((q,i)=>q[tileAxis]===16384&&r[(i+1)%r.length]![tileAxis]===16384)).toBe(false);
   }
   expect(parts(build(blue.group,"mid")).some(s=>s.includes(".deepBlueVertical"))).toBe(true);
   expect(parts(build(steps.group,"mid")).some(s=>s.includes(".segmentedPatch."))).toBe(true);
 });
 it("preserves the 9 metre roof peak while shaping the observed slopes",()=>{
   const key="kondratovo."+gable.group+".1580487894.roof",
     archive=build(gable.group,"near","archive"), photo=build(gable.group,"near","panorama");
   const a=xyz(archive,key),p=xyz(photo,key);
   expect(a.every(x=>x[1]===9)).toBe(true);
   expect(p.some(x=>x[1]<7.1)).toBe(true);
   expect(Math.max(...p.map(x=>x[1]))).toBe(9);
   expect(archive.facts?.sourceDoorAnchors).toBe(0);
   expect(parts(photo).some(s=>s.includes(".woodenVeranda"))).toBe(true);
 });
 it("applies observed brick only to the two fresh 2A pieces and leaves the one vector door",()=>{
   const m=build(yellow.group,"near"),look=parts(m).filter(s=>s.includes(".buffSilicateWall"));
   expect(look.some(s=>s.includes(".772955885."))).toBe(true);
   expect(look.some(s=>s.includes(".3303110995."))).toBe(true);
   expect(look.every(s=>s.includes(".772955885.")||s.includes(".3303110995."))).toBe(true);
   expect(m.facts?.anchoredDoors).toBe(1);
   expect(build(north.group).facts?.renderedRoofMaxM).toBe(27);
 });
});
