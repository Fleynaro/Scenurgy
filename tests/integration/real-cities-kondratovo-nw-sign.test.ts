import {expect,it} from "vitest";
import {drawNorthwestPairedSign,northWestPairedSign as g} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/northwest-public-roadside";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import tile from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
const lineDistance=(coordinates:readonly number[][],x:number,z:number)=>{
 let d=Infinity;for(let i=1;i<coordinates.length;i++){const a=coordinates[i-1]!,b=coordinates[i]!,ax=a[0]!/100,az=a[1]!/100,dx=b[0]!/100-ax,dz=b[1]!/100-az;
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));d=Math.min(d,Math.hypot(x-ax-t*dx,z-az-t*dz));}return d;};
it("places a single three-view roadside post, both native boards on the correct heading, clear of the actual traffic lanes",()=>{
 expect(new Set(g.source).size).toBe(3);expect(g.angularSeparationDeg).toBeGreaterThan(30);expect(g.crossViewResidualM!).toBeLessThan(.45);
 const distance=Math.min(...tile.streets.filter(f=>f.id===g.adjoiningStreet).flatMap(f=>(f.lines??[]).map(l=>lineDistance(l,g.position[0],g.position[2]))));
 expect(distance).toBeGreaterThan(3.25+.7);expect(distance).toBeLessThan(5.5);
 const n=new Survey("near"),absent=new Survey("near");expect(drawNorthwestPairedSign(n,g.cell)).toEqual({posts:1,boards:2});
 expect(drawNorthwestPairedSign(absent,"x-2-z1")).toEqual({posts:0,boards:0});expect(absent.model().meshes).toHaveLength(0);
 const parts=n.model().meshes.flatMap(m=>m.surfaces?.map(a=>a.part)??[]);
 expect(parts.some(x=>x?.includes("priority.field"))).toBe(true);expect(parts.some(x=>x?.includes("hump-board.humpSilhouette"))).toBe(true);
 expect(g.upperCentre-.46*.82).toBeGreaterThan(g.lowerCentre+.635*.88/2);expect(g.faceYaw).toBeGreaterThan(20);expect(g.faceYaw).toBeLessThan(50);
});