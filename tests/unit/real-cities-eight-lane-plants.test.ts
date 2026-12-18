import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEightLanePlants,eightLanePlantEvidence as ev} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/number-eight-public-verge";
import {greenContains} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/kama-public-planting";
import type {AreaTile,CM} from "../../asset-packs/real-cities/perm/kondratovo/area/types";
import data from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/archive-inventory.json";
import forkCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z-4.json";
import shrubCell from "../../asset-packs/real-cities/perm/kondratovo/stream-data/cells/x2-z-3.json";
const tiles=[data] as unknown as readonly AreaTile[];
function nearest(e:number,z:number,a:CM,b:CM){
 const ax=a[0]/100,az=a[1]/100,x=b[0]/100-ax,n=b[1]/100-az;
 const j=Math.max(0,Math.min(1,((e-ax)*x+(z-az)*n)/(x*x+n*n||1)));
 return Math.hypot(e-ax-j*x,z-az-j*n);
}
describe("Two verified woody forms by Number Eight's east lane",()=>{
 it("binds two fixed roots to their independent cells and does not depend on camera order",()=>{
  const all=new Survey("mid"),a=new Survey("mid"),b=new Survey("mid"),none=new Survey("mid");
  expect(drawEightLanePlants(all,tiles)).toEqual({verifiedForkedStreetTrees:1,verifiedRoundedGardenShrubs:1});
  expect(drawEightLanePlants(a,forkCell.tiles as unknown as AreaTile[],ev.fork.cell)).toEqual({verifiedForkedStreetTrees:1,verifiedRoundedGardenShrubs:0});
  expect(drawEightLanePlants(b,shrubCell.tiles as unknown as AreaTile[],ev.shrub.cell)).toEqual({verifiedForkedStreetTrees:0,verifiedRoundedGardenShrubs:1});
  expect(drawEightLanePlants(none,tiles,"x2-z-2")).toEqual({verifiedForkedStreetTrees:0,verifiedRoundedGardenShrubs:0});
  expect(all.model().meshes.reduce((n,m)=>n+m.indices.length,0)).toEqual([...a.model().meshes,...b.model().meshes].reduce((n,m)=>n+m.indices.length,0));
 });
 it.each(["near","mid","far"] as const)("uses grounded actual geometry, keeps #8's wall and drive free in %s",lod=>{
  const s=new Survey(lod);drawEightLanePlants(s,tiles);
  const road=tiles[0]!.streets.find(f=>f.id===ev.road)!.lines!;
  const wall=tiles[0]!.buildings.find(b=>b.id==="57227805")!.parts.flatMap(p=>p.polys);
  let nearestRoad=Infinity,top=-Infinity;
  for(const m of s.model().meshes){
   expect(m.positions.every(Number.isFinite)).toBe(true);
   for(let i=0;i<m.positions.length;i+=3){
    const x=m.positions[i]!,y=m.positions[i+1]!,z=m.positions[i+2]!;
    if(y<3.35)for(const l of road)for(let k=1;k<l.length;k++)nearestRoad=Math.min(nearestRoad,nearest(x,z,l[k-1]!,l[k]!));
    expect(wall.some(w=>greenContains(w.rings,x,z))).toBe(false);top=Math.max(top,y);
   }
  }
  expect(nearestRoad).toBeGreaterThan(2.1);expect(top).toBeGreaterThan(8.7);expect(top).toBeLessThan(9.8);
 });
});
