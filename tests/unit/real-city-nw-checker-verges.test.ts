import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestCheckerVerges as draw,northwestCheckerVerges as e} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-checker-verges";
import original from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
const mesh=(lod:"near"|"mid"|"far",cell?:string)=>{const s=new Survey(lod);draw(s,cell);return s.model().meshes};
describe("Kondratovo NW: three photographed public aspects and an unchanged road",()=>{
 it("binds the whole span to the original centreline, keeping the side-road mouth free",()=>{
  const road=original.streets.find(s=>s.id===e.street&&s.kind==="road");expect(road?.cls).toBe("7");
  for(const [x,z]of e.axis)expect(road?.lines?.some(l=>l.some(([a,b])=>Math.abs(a!/100-x)<1e-8&&Math.abs(b!/100-z)<1e-8))).toBe(true);
  expect(new Set(e.witnesses.map(v=>v.station)).size).toBe(3);
  const x=e.axis[0][0],z=e.axis[0][1];for(const m of mesh("near"))for(let i=0;i<m.positions.length;i+=3)expect(Math.hypot(m.positions[i]!-x,m.positions[i+2]!-z)).toBeGreaterThan(7.5);
 });
 it("keeps the footway on the public east side, puts grass across the road, conserves surface through streaming seams",()=>{
  const A=(ms:ReturnType<typeof mesh>)=>{let total=0;for(const m of ms)for(let j=0;j<m.indices.length;j+=3){const p=m.positions,a=m.indices[j]!*3,b=m.indices[j+1]!*3,c=m.indices[j+2]!*3;total+=Math.abs((p[b]!-p[a]!)*(p[c+2]!-p[a+2]!)-(p[c]!-p[a]!)*(p[b+2]!-p[a+2]!))*.5;}return total;};
  for(const lod of ["near","mid","far"] as const){
   const all=mesh(lod);const tags=new Set(all.flatMap(m=>m.surfaces?.map(s=>s.part)??[]));expect([...tags].some(p=>p.startsWith("nw.checkerStreet.east.outside"))).toBe(true);expect([...tags].some(p=>p.startsWith("nw.checkerStreet.west.lowEarth"))).toBe(true);
   const shoulder=all.find(m=>m.material.endsWith(":roadWingTarmac"))!;expect(shoulder.stock).toBe("asphalt");expect(shoulder.stockStrength).toBe(.37);expect(shoulder.color![0]).toBeCloseTo(.423,2);expect(all.some(m=>m.material.endsWith(":footwayLinkPaving"))).toBe(true);expect(all.some(m=>m.material.endsWith(":roadsideTurf"))).toBe(true);
   const triangles=all.reduce((a,m)=>a+m.indices.length/3,0);
   expect(triangles).toBeLessThan(800);expect(mesh(lod,"x0-z0")).toEqual([]);
   let split=0;for(const id of e.cells){const ms=mesh(lod,id);split+=A(ms);const [,sx,sz]=/^x(-?\d+)-z(-?\d+)$/.exec(id)!;for(const m of ms)for(let i=0;i<m.positions.length;i+=3){const x=m.positions[i]!,z=m.positions[i+2]!;expect(x).toBeGreaterThanOrEqual(Number(sx)*96-.00005);expect(x).toBeLessThanOrEqual((Number(sx)+1)*96+.00005);expect(z).toBeGreaterThanOrEqual(Number(sz)*96-.00005);expect(z).toBeLessThanOrEqual((Number(sz)+1)*96+.00005);}}
   expect(split).toBeCloseTo(A(all),2);expect(A(all)).toBeGreaterThan(85);
  }
  expect(mesh("far").flatMap(m=>m.surfaces??[]).some(t=>t.part.includes(".growth."))).toBe(false);
 });
});
