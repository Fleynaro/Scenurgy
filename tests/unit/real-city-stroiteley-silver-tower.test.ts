import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {northwestHousing,drawNorthwestHousing} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {paintStroiteleySilverTower,stroiteleySilverTower as r} from
 "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9900/north-stroiteley-streetfront/silver-tower";

const owner=northwestHousing[r.owner]!;
const render=(lod:"near"|"mid"|"far",budget=lod)=>{
 const s=new Survey(lod,budget);
 for(let i=0;i<owner.walls.length;i++){
  const ok=paintStroiteleySilverTower(s,r.owner,i,owner.walls[i]!,[0,0]);
  expect(ok).toBe(i===14||i===23);
 }
 return s.model().meshes;
};
describe("Stable-ID filtered Stroiteley tower face",()=>{
 it("ties exactly two coplanar halves to the same physical wall from the archive",()=>{
  expect(owner.source).toContainEqual([r.tile,r.record,r.part,36]);
  expect(owner.walls[14]!.slice(0,2)).toEqual([0,18]);
  expect(owner.walls[23]!.slice(0,2)).toEqual([18,36]);
  expect(owner.walls[14]!.slice(2)).toEqual(owner.walls[23]!.slice(2));
  expect(paintStroiteleySilverTower(new Survey("near"),r.owner,14,[0,18,0,0,1,1],[0,0])).toBe(false);
  const views=render("near").flatMap(m=>m.surfaces??[]);
  expect(views.some(s=>s.part.includes(".face14."))).toBe(true);
  expect(views.some(s=>s.part.includes(".face23."))).toBe(true);
  expect(views.every(s=>!/entrance|door|curb|parking/i.test(s.part))).toBe(true);
 });
 it("keeps all new geometry within the signed surface; LODs remove small panes",()=>{
  const meshes=render("near"),[[a,b],[c,e]]=r.edges,dx=c-a,dz=e-b,L=Math.hypot(dx,dz);
  let min=0,yMax=0;
  for(const m of meshes)for(let k=0;k<m.positions.length;k+=3){
   const [x,y,z]=m.positions.slice(k,k+3),normal=((x!-a)*dz-(z!-b)*dx)/L,u=((x!-a)*dx+(z!-b)*dz)/L;
   expect(normal).toBeLessThan(.0002); expect(u).toBeGreaterThanOrEqual(-.0002);
   expect(u).toBeLessThanOrEqual(L+.0002);
   min=Math.min(min,normal);yMax=Math.max(yMax,y!);
  }
  expect(min).toBeCloseTo(-.041,3); expect(yMax).toBe(36);
  const tris=(l:"near"|"mid"|"far",b=l)=>render(l,b).reduce((n,m)=>n+m.indices.length/3,0);
  expect(tris("near")).toBeGreaterThan(tris("mid"));expect(tris("mid")).toBeGreaterThan(tris("far"));
  expect(tris("near","far")).toEqual(tris("far"));
  const d=new Survey("near");drawNorthwestHousing(d,owner.owner);
  const ss=d.model().meshes.flatMap(m=>m.surfaces??[]);
  expect(ss.some(s=>s.part.includes("silverTower.face23"))).toBe(true);
  expect(ss.some(s=>s.part.endsWith("b2030118336.roof"))).toBe(true);
  expect(ss.some(s=>s.part.endsWith("door.3092180"))).toBe(true);
 });
});
