import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {
 drawYablokovaFirstPublicBlock as draw,yablokovaFirstPublicBlockSource as source,yablokovaFirstPublicBlockCells as cells,
 yablokovaFirstPublicBlockCellBounds as bounds,yablokovaFirstPublicBlockMetrics as metrics,
} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/northeast-expansion/first-public-block";
import {yablokovaApproachSource,drawKondratovoYablokovaApproach} from "../../asset-packs/real-cities/perm/kondratovo/chunks/yablokova-approach";

const check=(g?:string,lod:"near"|"mid"|"far"="mid")=>{
 const d=new Survey(lod),f=draw(d,g),m=d.model();
 return {f,m,tris:m.meshes.reduce((s,j)=>s+j.indices.length/3,0)};
};

describe("Yablokova first public block",()=>{
 it("selects independent exact features and joins their unchanged archive endpoints",()=>{
  expect(source.features.map(a=>[a.id,a.index,a.sourceVertexRange])).toEqual([
   ["11855555",132,[0,5]],["740488",182,[0,1]],["10548035",192,[0,7]],["1681789",195,[6,16]],
  ]);
  const [side,cross,north,south]=source.features;
  expect(side!.points[0]).toEqual(yablokovaApproachSource[1].verifiedFork.point);
  expect(cross!.points).toEqual([south!.points.at(-1),north!.points[0]]);
  expect(source.stations).toHaveLength(4);
  expect(source.withheld).toEqual(["1580368204","6798906744","6798906754"]);
 });
 it("adds only road shoulder area outside the established approach and one small paint overlay",()=>{
  const base=new Survey("mid"),original=drawKondratovoYablokovaApproach(base);
  const local=check();
  expect(original.planArea).toBeCloseTo(4955.86925,4);
  expect(metrics.baseDuplicatedArea).toBe(0);
  expect(metrics.quantizedBaseOverlap).toBeLessThan(.005);
  expect(metrics.baseJointM).toBeGreaterThan(7.5);
  expect(metrics.sideStreet).toBeGreaterThan(170);
  expect(metrics.allPaint).toBeGreaterThan(6);expect(metrics.allPaint).toBeLessThan(9);
  expect(local.f.groundTriangles).toBeGreaterThan(40);expect(local.f.postCount).toBe(2);
  expect(local.f.paintTriangles).toBe(20);expect(local.f.curbFaces).toBeGreaterThan(12);
  for(const a of local.m.meshes)for(const p of a.surfaces??[]){
   expect(p.part).not.toContain("7678982");
   expect(source.withheld.some(id=>p.part.includes(id))).toBe(false);
  }
  const faces=local.m.meshes.flatMap(a=>a.surfaces??[]).filter(p=>p.part.endsWith(".field"));
  expect(faces).toHaveLength(4);
  const paint=local.m.meshes.find(a=>a.material==="real-cities:roadPaintFadedWhite")!;
  for(let i=1;i<paint.positions.length;i+=3)expect(paint.positions[i]).toBeCloseTo(.032,5);
 });
 it("cuts only the new geometry into its three exact physical cells, without duplicating any LOD",()=>{
  expect(cells).toEqual(["x8-z7","x9-z7","x9-z8"]);
  expect(check("x7-z7").tris).toBe(0);
  expect(Object.keys(bounds)).toEqual(cells);
  const costs=(["far","mid","near"] as const).map(lod=>{
   const full=check(undefined,lod),parts=cells.map(id=>check(id,lod));
   expect(parts.reduce((v,r)=>v+r.tris,0)).toEqual(full.tris);
   expect(parts.reduce((v,r)=>v+r.f.postCount,0)).toBe(2);
   return full.tris;
  });
  expect(costs[0]).toBeLessThan(costs[1]!);
  expect(costs[1]).toBeLessThan(costs[2]!);
  expect(costs[2]).toBeLessThan(650);
 });
});
