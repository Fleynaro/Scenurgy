import {describe,expect,it} from "vitest";
import {Survey,type LOD} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowSouthRoofs,lowSouthRoofByGroup,lowSouthRoofCards,lowSouthRoofIds}
 from "../../asset-packs/real-cities/perm/kondratovo/chunks/area-low-south-roofs";
import seventeen from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/seventeen-low-hip.json";
import eleven from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/eleven-one-brick.json";
import four from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/four-south-dormers.json";
import fortySix from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/surveyed-houses/forty-six-light-roof.json";

type Mode="panorama"|"archive";
const sources=[seventeen,eleven,four,fortySix];
const build=(id:string,lod:LOD="near",mode:Mode="panorama")=>lowSouthRoofByGroup[id]!.card.build({lod,heightMode:mode});
const points=(m:ReturnType<Survey["model"]>,suffix:string)=>m.meshes.flatMap(mesh=>
  (mesh.surfaces??[]).filter(s=>s.part.endsWith(suffix)).flatMap(part=>
    Array.from({length:part.indexCount},(_,i)=>{const k=mesh.indices[part.firstIndex+i]!*3;
      return [mesh.positions[k]!,mesh.positions[k+1]!,mesh.positions[k+2]!] as const;})));
function planArea(v:ReturnType<typeof points>){
 let a=0;
 for(let i=0;i<v.length;i+=3){const [p,q,r]=[v[i]!,v[i+1]!,v[i+2]!];
  a+=Math.abs((q[0]-p[0])*(r[2]-p[2])-(r[0]-p[0])*(q[2]-p[2]))*.5;}
 return a;
}
describe("observed low southern roofs",()=>{
 it("keeps four independent exterior-only addresses",()=>{
   expect(lowSouthRoofIds).toEqual(sources.map(x=>x.group));
   expect(lowSouthRoofCards.map(c=>c.id)).toEqual(sources.map(x=>x.id));
   expect(lowSouthRoofByGroup["1580486774"]).toBeUndefined();
   expect(lowSouthRoofByGroup["1580486064"]).toBeUndefined();
   for(const lod of ["near","mid","far"] as const){
     const d=new Survey(lod);
     expect(drawLowSouthRoofs(d)).toEqual({lowSouthBuildings:4,lowSouthVolumes:7,
       lowSouthFacadeStations:7,lowSouthResidentialDoors:0});
     expect(d.model().meshes.every(m=>m.positions.every(Number.isFinite))).toBe(true);
   }
 });
 it("makes the low hip roof continuous over the source footprint and closes its upper end",()=>{
   const roof="kondratovo."+seventeen.group+"."+seventeen.group+".roof";
   for(const lod of ["near","mid","far"] as const){
     const a=build(seventeen.group,lod,"archive"),b=build(seventeen.group,lod);
     const ar=points(a,roof),br=points(b,roof),g=points(b,".shortGable");
     expect(Math.max(...ar.map(x=>x[1]))).toBe(6);
     expect(Math.max(...br.map(x=>x[1]))).toBeCloseTo(11.9,4);
     expect(Math.min(...br.map(x=>x[1]))).toBeCloseTo(7.1,4);
     expect(planArea(br)).toBeCloseTo(planArea(ar),3);
     expect(g).not.toHaveLength(0);
     expect(Math.max(...g.map(x=>x[1]))).toBeCloseTo(11.9,4);
     expect(Math.min(...g.map(x=>x[1]))).toBeGreaterThan(9.2);
     expect(points(a,".shortGable")).toHaveLength(0);
   }
 });
 it("does not claim a new roof form from single partly screened pictures",()=>{
   for(const [source,material] of [[eleven,"realcity.weatheredGreenRoof"],[fortySix,"realcity.fadedZincRoof"]] as const){
    const m=build(source.group);
    expect(m.meshes.some(mesh=>mesh.part===material)).toBe(true);
    expect(m.facts?.renderedRoofMaxM).toBe(6);
    expect(m.facts?.elevationEvidence).toBe("archive nominal; no survey-to-roof correction");
   }
   expect(build(four.group,"mid","archive").facts?.renderedRoofMaxM).toBe(6);
   expect(build(four.group,"mid").facts?.renderedRoofMaxM).toBe(9.12);
 });
});
