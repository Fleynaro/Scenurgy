import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSadovoeFourEasternPlayCourt as draw,sadovoeFourEasternPlayLayout as geo,
 sadovoeFourEasternPlaySource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/sadovoe-four-eastern-play-court";
const tri=(m:ReturnType<Survey["model"]>)=>m.meshes.reduce((n,x)=>n+x.indices.length/3,0);
const surfaces=(m:ReturnType<Survey["model"]>,rx:RegExp)=>m.meshes.flatMap(
 x=>(x.surfaces??[]).filter(s=>rx.test(s.part)).map(s=>({m:x,s})));
describe("Kondratovo number four play court",()=>{
 it("adds only the photographed notch outside archive parking, roads and shells",()=>{
  expect(source.witnesses).toHaveLength(6);
  expect(source.archive["211205"]?.index).toBeGreaterThan(0);
  expect(geo.bounds).toEqual([357,-326.38,382.88,-302.92]);
  expect(geo.areasM2.ground).toBeGreaterThan(440);
  expect(geo.areasM2.beds).toBeGreaterThan(80);
  expect(geo.parkingOverlapM2).toBe(0);
  expect(geo.laneOverlapM2).toBe(0);
  expect(geo.shellOverlapM2).toBe(0);
 });
 it("emits identical detail from the full district and certified game cell",()=>{
  const all=new Survey("near"), cell=new Survey("near"), none=new Survey("near");
  const proof=draw(all);
  expect(draw(cell,"x3-z-4")).toEqual(proof);
  expect(cell.model().meshes).toEqual(all.model().meshes);
  expect(proof.sadovoeFourPlayFixtures).toBe(2);
  expect(proof.sadovoeFourPlayRailPanels).toBeGreaterThan(8);
  expect(proof.sadovoeFourPlayPlantMasses).toBe(5);
  draw(none,"x4-z-4");
  expect(none.model().meshes).toHaveLength(0);
 });
 it("anchors real fence and play-frame ends to the terrain while simplifying Far",()=>{
  const models=["near","mid","far"].map(l=>{
   const s=new Survey(l as "near"|"mid"|"far");draw(s,source.cell);return s.model();
  });
  for(const m of models){
   expect(surfaces(m,/witnessedHoopStandard/)).toHaveLength(1);
   expect(surfaces(m,/paintedClimbStandard/)).toHaveLength(4);
   for(const {m:mesh,s:seg} of surfaces(m,/witnessedHoopStandard|paintedClimbStandard/)){
    const pos=Array.from(mesh.indices.slice(seg.firstIndex,seg.firstIndex+seg.indexCount)).map(i=>mesh.positions[i*3+1]!);
    expect(Math.min(...pos)).toBeLessThan(.027);
    expect(Math.max(...pos)).toBeGreaterThan(2);
   }
  }
  expect(tri(models[0]!)).toBeGreaterThan(tri(models[1]!));
  expect(tri(models[1]!)).toBeGreaterThan(tri(models[2]!));
  expect(tri(models[2]!)).toBeLessThan(2600);
 });
});
