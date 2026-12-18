import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {centralPublicVergesSource as source,centralPublicVergeCells as cells,centralPublicVergeCellBounds as bounds,drawCentralPublicVerges as draw} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-public-verges";
import archive from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/central-slobodskaya/source.json";
const norm=(e:unknown)=>JSON.stringify(e);
const faces=(s:Survey)=>s.model().meshes.reduce((n,m)=>n+m.indices.length/3,0);
const triangles=Object.values(archive.triangles).flat();
const inRoad=(x:number,z:number)=>triangles.some(t=>{
 const signs=t.map((a,i)=>{const b=t[(i+1)%3]!;return (b[0]!-a[0]!)*(z*1000-a[1]!)-(b[1]!-a[1]!)*(x*1000-a[0]!);});
 return signs.every(v=>v>0)||signs.every(v=>v<0);
});
describe("Centralnaya public-facing verges",()=>{
 it("keeps chainage proven and positions outside the existing road independently of house rendering",()=>{
  expect(archive.segments[0]!.id).toBe(source.roadId);
  expect(source.frame).toBe("perm-kondratovo-enu-v1");
  for(const a of source.anchors){expect(a.pano).toHaveLength(2);expect(a.basis).toBe("two-panorama-bearings-approx");expect(inRoad(a.x,a.z)).toBe(false);}
  for(const p of Object.values(source.blocks).flat()){
   expect(p.height>0?p.basis.startsWith(`${source.tile}:fence_a:`):p.basis==="panorama-approximation").toBe(true);
   for(const v of p.rings.flat())expect(inRoad(v[0]!/100,v[1]!/100)).toBe(false);
  }
 });
 it("owns each visible shape once and leaves the cap-only stage empty",()=>{
  const scene=new Survey("near"),all=draw(scene);
  expect(all).toMatchObject({trees:2,lamps:2,verges:2});expect(all.fences).toBeGreaterThanOrEqual(5);
  expect(Object.keys(bounds).sort()).toEqual([...cells].sort());
  let count=0;
  for(const cell of cells){const only=new Survey("near");draw(only,cell);count+=faces(only);}
  expect(count).toBe(faces(scene));
  const overview=new Survey("far");expect(draw(overview,undefined,true)).toEqual({fences:0,trees:0,lamps:0,verges:0});expect(faces(overview)).toBe(0);
  const model=scene.model();
  for(const mesh of model.meshes){expect([...mesh.positions].every(Number.isFinite)).toBe(true);expect(mesh.positions.every((v,k)=>k%3!==1||v>=0)).toBe(true);}
  expect(norm(model.meshes.flatMap(m=>m.surfaces))).not.toMatch(/car|pedestrian|people|photoTexture/i);
 });
 it("retains verges, fences and lights in all active LODs with falling geometry counts",()=>{
  const n=new Survey("near"),m=new Survey("mid"),f=new Survey("far");
  const a=draw(n);expect(draw(m)).toEqual(a);expect(draw(f)).toEqual(a);
  expect(faces(f)).toBeLessThan(faces(m));expect(faces(m)).toBeLessThan(faces(n));
  expect(faces(n)).toBeLessThan(4000);
 });
});
