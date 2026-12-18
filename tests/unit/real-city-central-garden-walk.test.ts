import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {centralGardenWalkCells,centralGardenWalkSource,drawCentralGardenWalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-garden-walk";
import central from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const points=(s:Survey)=>s.model().meshes.flatMap(m=>Array.from({length:m.positions.length/3},(_,i)=>m.positions.slice(i*3,i*3+3)));
describe("Mapped Centralnaya garden footway",()=>{
 it("retains all junctions with exact shared original coordinates",()=>{
  const {axisM:a,lengthM:length}=centralGardenWalkSource;
  expect(a["16017387"][1]).toEqual(a["1701616"].at(-1));
  expect(a["1701616"][0]).toEqual(a["13784521"].at(-1));
  expect(a["14224149"][0]).toEqual(a["13784521"][0]);
  expect(a["16017385"]).toContainEqual(a["14224149"].at(-1));
  expect(a["17941743"].at(-1)).toEqual(a["9630464"][4]);
  expect(a["17941742"][0]).toEqual(a["13784521"][4]);
  expect(a["17941742"].at(-1)).toEqual(a["18381974"][0]);
  expect(Object.values(length).reduce((a,b)=>a+b,0)-length["16017387"]-length["16017385"]).toBeCloseTo(105.007,2);
 });
 it("keeps all new road and walk vertices outside the interiors of the original traffic polygon",()=>{
  const s=new Survey("near");drawCentralGardenWalk(s);
  const old=Object.values(central.triangles).flat();
  for(const [x0,,z0] of points(s)){
   const x=x0!*1000,z=z0!*1000;
   expect(old.some(t=>{
    const d=t.map((a,i)=>{const b=t[(i+1)%3]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!;
      return (dx*(z-a[1]!)-dz*(x-a[0]!))/Math.hypot(dx,dz);});
    return d.every(n=>n>1.3)||d.every(n=>n< -1.3);
   })).toBe(false);
  }
 });
 it("emits split LOD geometry once per cell and no walk overlay in the overview",()=>{
  const all=drawCentralGardenWalk(new Survey("near"));
  const each=centralGardenWalkCells.map(c=>drawCentralGardenWalk(new Survey("mid"),c));
  expect(centralGardenWalkCells.sort()).toEqual(["x4-z-1","x4-z-2","x5-z-1","x5-z-2"]);
  expect(each.reduce((n,r)=>n+r.walkTriangles,0)).toBe(all.walkTriangles);
  expect(each.reduce((n,r)=>n+r.roadTriangles,0)).toBe(all.roadTriangles);
  expect(drawCentralGardenWalk(new Survey("far"),undefined,true)).toEqual({roadTriangles:all.roadTriangles,walkTriangles:0});
 });
});
