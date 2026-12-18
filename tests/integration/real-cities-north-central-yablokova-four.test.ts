import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawKondratovoYablokovaFour as draw,yablokovaFour as model,yablokovaFourSource as source,
 yablokovaFourCells as cells, yablokovaFourCellBounds as bounds,yablokovaFourMetrics as m,
} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northeast-expansion/yablokova-four";

describe("Yablokova 4 unique residential owner",()=>{
 it("keeps the fixed number association and all source envelope vertices from both pages",()=>{
  expect(source.fragments.map(f=>[f.tile,f.index])).toEqual([["15/21491/9901",564],["15/21492/9901",1253]]);
  expect([source.id,source.labelId,source.number,source.registeredEntrances]).toEqual(["5733085417","6013132796","4",0]);
  const s=new Survey("mid");const info=draw(s,cells[0],"archive")!;
  expect(info.archiveHeightM).toEqual(48);expect(info.renderedRoofMaxM).toEqual(48);
  const triangles=s.model().meshes.flatMap(g=>Array.from(g.positions));
  for (const f of source.fragments)for(const [x,z] of f.ring){
   expect(triangles.some((e,i)=>i%3===0&&Math.abs(e-x!)<.00008&&triangles[i+1]===48&&Math.abs(triangles[i+2]!-z!)<.00008)).toBe(true);
  }
  expect(m.signedPlanAreaM2).toBeGreaterThan(1300);
  for(const seam of m.seamWidthM){expect(seam).toBeGreaterThan(.03);expect(seam).toBeLessThan(.045);}
  expect(m.seamAreaM2).toBeGreaterThan(.6);expect(m.seamAreaM2).toBeLessThan(.8);
 });
 it("shows real distinct facades, never invents residential accesses or newer viewers of the unobserved wall",()=>{
  const s=new Survey("near"),res=draw(s)!;const parts=s.model().meshes.flatMap(g=>g.surfaces??[]).map(q=>q.part);
  expect(source.stationDate).toBe("2026-09-15");expect(source.stationIds).toHaveLength(2);
  expect(res.visibleFloorBands).toBe(16);expect(res.loggiaPanes).toBe(96);
  expect(res.renderedRoofMaxM).toBe(48.86);
  expect(parts.filter(p=>p.includes(".nw.crown."))).toHaveLength(3);
  expect(parts.some(p=>p.includes(".northwest.olive.")&&p.includes(".mural."))).toBe(true);
  expect(parts.some(p=>p.includes(".northeast.mural."))).toBe(true);
  expect(parts.some(p=>/entrance|stair|door|privateAccess/i.test(p))).toBe(false);
  expect(parts.filter(p=>p.includes(".archiveWall.5.")&&p.includes("window"))).toHaveLength(0);
 });
 it("is wholly contained in one previously allocated game cell with measurable LOD budgets",()=>{
  expect(cells).toEqual(["x9-z7"]);
  expect(draw(new Survey("near"),"x8-z7")).toBeUndefined();
  const b=bounds[cells[0]],counts=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),f=draw(s,cells[0])!;const native=s.model(f);
   for(const mesh of native.meshes)for(let i=0;i<mesh.positions.length;i+=3){
    expect(mesh.positions[i]).toBeGreaterThanOrEqual(b[0]);expect(mesh.positions[i]).toBeLessThanOrEqual(b[2]);
    expect(mesh.positions[i+2]).toBeGreaterThanOrEqual(b[1]);expect(mesh.positions[i+2]).toBeLessThanOrEqual(b[3]);
   }
   const tr=native.meshes.reduce((n,x)=>n+x.indices.length/3,0);
   expect(model.card.build({lod,heightMode:"panorama"}).meshes.reduce((n,x)=>n+x.indices.length/3,0)).toBe(tr);
   counts.push(tr);
  }
  expect(counts[0]).toBeLessThan(2600);expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(counts[2]!);expect(counts[2]).toBeLessThan(720);
 });
});
