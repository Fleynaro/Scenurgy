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
       silhouetteFacadeStations:31,silhouetteResidentialDoors:1}); // Per-owner counts: 2/2 (7), 2/4 (5), №3 (9), №11 (3), 2A (7).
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
 it("keeps all three archive caps and models the visible zinc step on the original plan",()=>{
   const base="kondratovo."+gable.group+".1580487894",key=base+".roof";
   for(const lod of ["near","mid","far"] as const){
     const archive=build(gable.group,lod,"archive"),photo=build(gable.group,lod,"panorama");
     const area=(t:ReturnType<typeof xyz>)=>t.reduce((s,p,i)=>{
      if(i%3)return s;
      const q=t[i+1]!,r=t[i+2]!;
      return s+Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))*.5;
     },0);
     const a=xyz(archive,key),b=xyz(photo,key);
     expect(a.every(x=>x[1]===9)).toBe(true);
     expect(Math.min(...b.map(x=>x[1]))).toBeCloseTo(6.7,4);
     expect(Math.max(...b.map(x=>x[1]))).toBeCloseTo(11.55,4);
     expect(b.some(x=>Math.abs(x[1]-9.35)<.00001)).toBe(true);
     expect(area(b)).toBeCloseTo(area(a),3);
     for(const p of gable.parts.slice(1)){
       const id="kondratovo."+gable.group+"."+p.id+".roof";
       expect(xyz(photo,id)).toEqual(xyz(archive,id));
       expect(xyz(photo,id).every(x=>x[1]===3)).toBe(true);
     }
     expect(xyz(photo,base+".base")).toEqual(xyz(archive,base+".base"));
     expect(archive.facts?.sourceDoorAnchors).toBe(0);
     expect(photo.facts?.anchoredDoors).toBe(0);
     const join=xyz(photo,base+".gableRiser"),unique=new Set();
     expect(join.length).toBe(6); // One complete supported quad, not two copies.
     for(let i=0;i<join.length;i+=3){
      // Source triangles meet exactly on the raised step line here.
      // Neither side may emit a duplicate, perfectly coplanar closure.
      const k=join.slice(i,i+3).map(p=>p.join(",")).sort().join(";");
      expect(unique.has(k)).toBe(false);unique.add(k);
     }
   }
 });
 it("places the veranda only on the west wall and keeps the separate north windows above the screened base",()=>{
   const base="kondratovo."+gable.group+".1580487894.wall.0.";
   for(const lod of ["near","mid","far"] as const){
    const m=build(gable.group,lod),p=parts(m),s=p.filter(k=>k.includes(".observedWestVeranda."));
    expect(m.meshes.some(b=>b.part==="realcity.creamSlat"&&b.stock==="timber")).toBe(true);
    expect(new Set(s.map(k=>k.split(".observedWestVeranda.")[1]?.split(".")[0])).size).toBe(3);
    expect(s.every(k=>k.startsWith(base+"1."))).toBe(true);
    const n=p.filter(k=>k.includes(".observedNorthSeparateLight."));
    expect(new Set(n.map(k=>k.split(".observedNorthSeparateLight.")[1]?.split(".")[0])).size).toBe(3);
    expect(n.every(k=>k.startsWith(base+"2."))).toBe(true);
    expect(p.some(k=>k.startsWith(base)&&(/entry|plainLowerLight|woodenVeranda/).test(k))).toBe(false);
   }
 });
 it("applies observed brick only to the two fresh 2A pieces and leaves the one vector door",()=>{
   const m=build(yellow.group,"near"),look=parts(m).filter(s=>s.includes(".buffSilicateWall"));
   expect(look.some(s=>s.includes(".772955885."))).toBe(true);
   expect(look.some(s=>s.includes(".3303110995."))).toBe(true);
   expect(look.every(s=>s.includes(".772955885.")||s.includes(".3303110995."))).toBe(true);
   expect(m.facts?.anchoredDoors).toBe(1);
   expect(build(north.group,"near","archive").facts?.renderedRoofMaxM).toBe(27);
   expect(build(north.group,"near","panorama").facts?.renderedRoofMaxM).toBe(32.1);
 });
});
