import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNaberezhnaya,naberezhnayaCells,naberezhnayaHouses,naberezhnayaSource} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/naberezhnaya";
import before from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const meshCount=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
describe("Naberezhnaya first-pass source corridor",()=>{
 it("takes a single established exit, preserves every northbound source bend, and does not invent a shortcut",()=>{
  const s=naberezhnayaSource,[a,b]=s.axes;
  expect(s.roadId).toBe("11976381");
  expect(s.joinRoad).toBe("3495707");
  expect(s.endRoad).toBe("12000278");
  expect(a?.[0]).toEqual([660.85239,-160.99966]);
  expect(b?.at(-1)).toEqual([591.60251,184.84905]);
  expect(s.joinGapM).toBeLessThan(.05);
  expect(s.centralResidualM).toBeLessThan(.065);
  expect(s.roadLengthM).toBeCloseTo(352.732,2);
  const patches=[...Object.values(before.triangles).flat(),...Object.values(s.triangles).flat()];
  const l=[...a!,...b!];
  for(let i=1;i<l.length;i++){
   const [x0,z0]=l[i-1]!,[x1,z1]=l[i]!;
   for(let q=0;q<8;q++){
    const x=(x0!+(x1!-x0!)*q/8)*1000,z=(z0!+(z1!-z0!)*q/8)*1000;
    expect(patches.some(p=>{
     const d=p.map((a,j)=>{const b=p[(j+1)%3]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!;return (dx*(z-a[1]!)-dz*(x-a[0]!))/Math.hypot(dx,dz);});
     return d.every(n=>n> -1.3)||d.every(n=>n<1.3);
    })).toBe(true);
   }
  }
 });
 it("registers exactly 30 new original owners without repeating the earlier frontage",()=>{
  const s=naberezhnayaSource,ids=s.owners.map(o=>o.id),legacy=new Set(before.owners.map(o=>o.id));
  expect(Object.keys(naberezhnayaHouses).sort()).toEqual([...ids].sort());
  expect(new Set(ids).size).toBe(30);
  expect(ids.some(id=>legacy.has(id))).toBe(false);
  expect(s.owners.reduce((x,o)=>x+o.parts,0)).toBe(51);
  expect(s.owners.every(o=>o.parts===o.sourceHeights)).toBe(true);
  for(const [id,h] of Object.entries(naberezhnayaHouses)){
   const r=h.place(new Survey("near"),"archive"),p=s.owners.find(o=>o.id===id)!;
   expect(r.sourceHeights).toBe(p.parts);
   expect(r.inferredHeights).toBe(0);
  }
 });
 it("stream-splits across eight cells and leaves the road intact with archive buildings hidden",()=>{
  const n=new Survey("near"),o=new Survey("far"),r=new Survey("mid"),summary=drawNaberezhnaya(n);
  expect(naberezhnayaCells).toHaveLength(8);
  expect(drawNaberezhnaya(o,undefined,true)).toEqual(summary);
  expect(meshCount(o)).toBeLessThan(meshCount(n));
  const hidden=drawNaberezhnaya(r,undefined,false,false);
  expect(hidden.groups).toBe(0);expect(hidden.roadTriangles).toBe(summary.roadTriangles);
  expect(meshCount(r)).toBe(hidden.roadTriangles);
  const rows=naberezhnayaCells.map(c=>drawNaberezhnaya(new Survey("mid"),c));
  for(const k of ["groups","sourceHeights","footprints","roadTriangles"] as const)expect(rows.reduce((a,v)=>a+v[k],0)).toBe(summary[k]);
 });
});
