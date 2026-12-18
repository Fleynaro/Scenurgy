import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNortheastMulyankaFirstBlock as draw,mulyankaFirstBlockCellBounds as bounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block";
import {modelReceipts,ownerCell,type Owner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/geometry";
import source from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/northeast-mulyanka-first-block/source.json";

describe("northeast Mulyanka source block",()=>{
 it("copies five archive groups and ten physical parts at the measured heights without rebasing",()=>{
  expect(Object.keys(modelReceipts)).toHaveLength(5);
  const parts=Object.values(modelReceipts).flat();
  expect(parts).toHaveLength(10);
  expect([...new Set(parts.map(p=>p.h))].sort((a,b)=>a-b)).toEqual([3,36,42,45,48]);
  expect(source.axes).toHaveLength(24);
  expect(parts.flatMap(p=>p.rings).flat().every(p=>p[0]!>1031&&p[0]!<1559&&p[1]!>1143&&p[1]!<1660)).toBe(true);
 });
 it("draws every building once across stream cells and preserves the whole unstreamed block",()=>{
  const keys=Object.keys(bounds);
  const all=new Survey("near");expect(draw(all)).toBe(5);
  const n=(d:Survey)=>d.model().meshes.reduce((sum,m)=>sum+m.indices.length,0);
  let faces=0,owners=0;
  for(const key of keys){const s=new Survey("near");owners+=draw(s,key);faces+=n(s);}
  expect(owners).toBe(5);expect(faces).toBe(n(all));expect(n(all)).toBeGreaterThan(1500);
  expect(draw(new Survey("near"),"x0-z0")).toBe(0);
  for(const id of Object.keys(modelReceipts) as Owner[])expect(keys).toContain(ownerCell(id));
 });
});