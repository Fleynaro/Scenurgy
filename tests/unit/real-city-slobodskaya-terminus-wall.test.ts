import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawSlobodskayaBrickRow,slobodskayaBrickRowBounds,slobodskayaBrickRowSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row";
import {drawSlobodskayaTerminusWall as draw,slobodskayaTerminusWall as wall} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/slobodskaya-terraced-brick-row/terminus-wall";
const a=(s:Survey)=>s.model().meshes.flatMap(m=>m.surfaces??[]).map(q=>q.part).filter(p=>p.startsWith("kondratovo.slobTerminus."));
describe("Observed concrete closure on the south end of Slobodskaya",()=>{
 it("binds the archived wall axis to the published road endpoint, without extending it",()=>{
  expect(wall.archiveIndex).toBe(650);expect(wall.street).toBe(slobodskayaBrickRowSource.roadRef[0]);
  expect(wall.observations).toHaveLength(2);expect(wall.lengthM).toBeCloseTo(14.315,2);
  const [[ax,az],[bx,bz]]=wall.endpoints, x=bx-ax,z=bz-az;
  const [e,n]=slobodskayaBrickRowSource.southRoad.axis[1]!;
  const side=Math.abs(x*(n!-az)-z*(e!-ax))/wall.lengthM;
  expect(side).toBeLessThan(.05);
  expect(slobodskayaBrickRowBounds[wall.ownerCell]![2]).toBeGreaterThan(bx+wall.profileDepthM*.4);
  expect(wall.panels[0].from).toBe(0);expect(wall.panels.at(-1)?.to).toBe(1);
  expect(wall.panels.every((p,i)=>!i||p.from===wall.panels[i-1]?.to)).toBe(true);
 });
 it("shows a continuous static wall only in the detailed source cell, all LODs",()=>{
  const near=new Survey("near"), far=new Survey("far"),raw=new Survey("near"),neighbor=new Survey("near");
  drawSlobodskayaBrickRow(near,"x5-z0",false,true,false);
  expect(draw(far,"x5-z0")).toBe(6);expect(draw(neighbor,"x5-z1")).toBe(0);
  drawSlobodskayaBrickRow(raw,"x5-z0",false,false);
  expect(a(near).filter(p=>/\.panel\d+$/.test(p))).toHaveLength(6);
  expect(a(near).some(p=>p.includes("relief"))).toBe(true);
  expect(a(far).some(p=>p.includes("relief"))).toBe(false);
  expect(a(raw)).toHaveLength(0);
  expect(a(near).some(p=>/access|gate|route|door|player|control/i.test(p))).toBe(false);
 });
});
