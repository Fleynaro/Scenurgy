import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthNaberezhnaya,northNaberezhnayaCells,northNaberezhnayaHouses,northNaberezhnayaSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north";
import old from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/naberezhnaya/source.json";
import core from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const triangles=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Northern Naberezhnaya source growth",()=>{
 it("continues at the exact prior node, fits two observed junctions and leaves the unrelated north road disconnected",()=>{
  const s=northNaberezhnayaSource,a=s.axes;
  expect(s.join).toEqual(old.axes.at(-1)?.at(-1));
  expect(a["11976381"][0]).toEqual(a["11207563"][0]);
  expect(s.lateralJoin).toEqual(a["11976381"][1]);
  expect(s.lateralJoin).toEqual(a["15358605"][0]);
  expect(s.roadIds).toEqual(["11976381","11207563","15358605"]);
  expect(Object.values(s.roadLengthsM).reduce((a,b)=>a+b,0)).toBeCloseTo(321.541,2);
  expect(s.unconnectedRoute).toBe("19168465");expect(s.unconnectedRouteGapM).toBeGreaterThan(5.7);
  const ts=[...Object.values(old.triangles).flat(),...Object.values(s.triangles).flat()];
  for(const l of Object.values(a))for(let i=1;i<l.length;i++){
   const [x0,z0]=l[i-1]!,[x1,z1]=l[i]!;
   for(let q=0;q<8;q++){
    const [x,z]=[1000*(x0!+(x1!-x0!)*q/8),1000*(z0!+(z1!-z0!)*q/8)];
    expect(ts.some(p=>{
     const d=p.map((a,j)=>{const b=p[(j+1)%3]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!;return (dx*(z-a[1]!)-dz*(x-a[0]!))/Math.hypot(dx,dz);});
     return d.every(n=>n> -1.3)||d.every(n=>n<1.3);
    })).toBe(true);
   }
  }
 });
 it("adds twenty independent original owners without repeating the central or preceding neighborhood",()=>{
  const s=northNaberezhnayaSource,ids=s.owners.map(o=>o.id),legacy=new Set([...old.owners,...core.owners].map(o=>o.id));
  expect(Object.keys(northNaberezhnayaHouses).sort()).toEqual([...ids].sort());
  expect(new Set(ids).size).toBe(20);expect(ids.some(id=>legacy.has(id))).toBe(false);
  expect(s.owners.reduce((a,o)=>a+o.parts,0)).toBe(29);
  for(const [id,b] of Object.entries(northNaberezhnayaHouses)){
   const r=b.place(new Survey("near"),"archive"),p=s.owners.find(o=>o.id===id)!;
   expect(r.sourceHeights).toBe(p.parts);expect(r.inferredHeights).toBe(0);
  }
 });
 it("splits by owner cell, keeps caps in overview and roads visible with archived structures hidden",()=>{
  const n=new Survey("near"),f=new Survey("far"),r=new Survey("mid"),summary=drawNorthNaberezhnaya(n);
  expect(northNaberezhnayaCells).toHaveLength(7);
  expect(drawNorthNaberezhnaya(f,undefined,true)).toEqual(summary);expect(triangles(f)).toBeLessThan(triangles(n));
  const hide=drawNorthNaberezhnaya(r,undefined,false,false);
  expect(hide.groups).toBe(0);expect(hide.roadTriangles).toBe(summary.roadTriangles);expect(triangles(r)).toBe(hide.roadTriangles);
  const by=northNaberezhnayaCells.map(c=>drawNorthNaberezhnaya(new Survey("mid"),c));
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(by.reduce((n,r)=>n+r[k],0)).toBe(summary[k]);
 });
});
