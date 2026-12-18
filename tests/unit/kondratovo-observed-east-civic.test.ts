import {describe,expect,it} from "vitest";
import {measure} from "../../apps/client/gallery/catalog";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/g5170196486";
import {eastCivicEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/observed-school";
import {eastCivicApproachBounds,eastCivicApproachMetrics} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/east-mid-supplement/school-approach";
import {drawWestMulyankaNeighborhood,westMulyankaNeighborhoodCellBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-neighborhood";

function model(lod:"near"|"mid"|"far",mode:"panorama"|"archive",base=lod){
 const s=new Survey(lod,base),meta=owner.place(s,mode);return s.model(meta);
}
const roof=(m:ReturnType<typeof model>)=>m.meshes.flatMap(v=>(v.surfaces??[]).filter(r=>r.part.endsWith(".0.roof")).flatMap(r=>
 Array.from(v.indices.subarray(r.firstIndex,r.firstIndex+r.indexCount)).flatMap(i=>Array.from(v.positions.slice(3*i,3*i+3)))));
describe("east civic courtyard and real approach",()=>{
 it("takes the exact perforated roof and 12m height from the original cadastral envelope",()=>{
  const shell=roof(model("near","archive"));
  expect(shell).toHaveLength(8*3*3);
  for(const lod of ["near","mid","far"] as const)expect(roof(model(lod,"panorama"))).toEqual(shell);
  expect(shell.filter((_,i)=>i%3===1).every(y=>y===12)).toBe(true);
 });
 it("only details two photographed external elevations and retains a cheaper full model",()=>{
  expect(eastCivicEvidence.stations).toHaveLength(4);
  const a=model("near","panorama"),b=model("mid","panorama"),c=model("far","panorama"),d=model("near","panorama","far");
  const stats=[a,b,c,d].map(m=>measure(m).triangles);
  console.info("East civic Near/Mid/Far/full triangles",stats);
  expect(stats[0]!).toBeGreaterThan(stats[1]!);
  expect(stats[1]!).toBeGreaterThan(stats[2]!);
  expect(stats[3]).toBe(stats[2]);
  expect(stats[0]).toBeLessThan(800);
  const labels=a.meshes.flatMap(g=>g.surfaces??[]).map(r=>r.part);
  expect(labels.filter(x=>x.includes("civicWindowGlass")).every(x=>x.includes("wall0.2")||x.includes("wall0.3"))).toBe(true);
  expect(labels.filter(x=>x.includes("entryCap"))).toHaveLength(1);
 });
 it("connects a single pavement piece to the existing road without overlaps in its own cell",()=>{
  const tag="x13-z10",bounds=eastCivicApproachBounds[tag];
  const district=westMulyankaNeighborhoodCellBounds[tag]!;
  expect(district[0]).toBeLessThanOrEqual(bounds[0]!);
  expect(district[1]).toBeLessThanOrEqual(bounds[1]!);
  expect(district[2]).toBeGreaterThanOrEqual(bounds[2]!);
  expect(district[3]).toBeGreaterThanOrEqual(bounds[3]!);
  expect(eastCivicApproachMetrics.source).toBe("19236528");
  expect(eastCivicApproachMetrics.roadContactM).toBeGreaterThan(4);
  expect(eastCivicApproachMetrics.roadOverlapM2).toBe(0);
  expect(eastCivicApproachMetrics.lawnOverlapM2).toBe(0);
  for(const label of [tag,"x12-z10"]){
   const s=new Survey("near");drawWestMulyankaNeighborhood(s,label);
   expect(s.model({}).meshes.some(m=>m.surfaces?.some(v=>v.part.includes("eastCivic.approach")))).toBe(label===tag);
  }
 });
});
