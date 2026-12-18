import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastMulyankaOuter as draw,mulyankaOuterCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-outer/source.json";
import first from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/source.json";
describe("northeast Mulyanka outer archive passes",()=>{
 it("selects only new signed groups and preserves their original numbered components",()=>{
  expect(Object.keys(source.groups).length).toBe(76);
  expect(Object.values(source.groups).flat()).toHaveLength(98);
  expect(Object.keys(source.groups).some(k=>k in first.groups)).toBe(false);
  expect(source.axes).toHaveLength(88);
  expect(source.axes.some(a=>a.src.id==="7678982")).toBe(false);
 });
 it("records exact candidate seams with both matching vehicular links and outer exits",()=>{
  expect(source.joins).toHaveLength(9);
  expect(source.joins).toContainEqual(["18979914",1150,1344.55151]);
  expect(source.joins).toContainEqual(["2299957",1266.47377,1230]);
  expect(source.regionEdgeExits).toHaveLength(38);
 });
 it("renders a source owner once across cells and reports finite populated bounds",()=>{
  const keys=Object.keys(bounds);
  const a=new Survey("near");expect(draw(a)).toBe(76);
  const n=(d:Survey)=>d.model().meshes.reduce((sum,m)=>sum+m.indices.length,0);
  let faces=0,count=0;
  for(const key of keys){
   const b=new Survey("near");count+=draw(b,key);faces+=n(b);
   const v=bounds[key]!;expect(v.every(Number.isFinite)&&v[0]<=v[2]&&v[1]<=v[3]).toBe(true);
  }
  expect(count).toBe(76);expect(faces).toBe(n(a));
 });
});