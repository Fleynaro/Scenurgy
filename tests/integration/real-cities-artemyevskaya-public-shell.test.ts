import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawArtemyevskayaPublicShell as draw,artemyevskayaPublicSource as s,artemyevskayaPublicShell as house} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/artemyevskaya-public-shell/index";

describe("The independent public source shell beside Artemyevskaya",()=>{
 it("copies the exact signed six metre envelope without fictional openings",()=>{
  expect([s.id,s.sourceKind,s.archiveEntranceCount,s.parts.length]).toEqual(["4555975471","urban-public",0,1]);
  const part=s.parts[0]!,f=part.fragments[0]!,p=f.polygons[0]!;
  expect([f.tile,f.index,part.heightM,f.minHeightM,p.ring.length,p.top.length]).toEqual(["15/21492/9901",1296,6,0,7,5]);
  const d=new Survey("near");draw(d);const model=d.model(),v=model.meshes.flatMap(m=>Array.from(m.positions));
  for(const [x,z] of p.ring)expect(v.some((a,i)=>i%3===0&&Math.abs(a-x!)<.00014&&v[i+1]===6&&Math.abs(v[i+2]!-z!)<.00014)).toBe(true);
  expect(model.meshes.flatMap(m=>m.surfaces??[]).some(a=>/entrance|door|window/i.test(a.part))).toBe(false);
 });
 it("assigns the whole group to one cell and does not clip the true contours at game-cell edges",async()=>{
  expect(house.cell).toBe("x10-z10");expect(house.bounds[3]).toBeGreaterThan(1056);
  expect(draw(new Survey("near"),"x10-z11")).toBeUndefined();
  const d=new Survey("near");expect(draw(d,house.cell)?.sourceGroup).toBe(s.id);
  const local=await house.card.build({lod:"near"});expect(local.meshes.reduce((a,m)=>a+m.indices.length/3,0)).toBe(19);
 });
});