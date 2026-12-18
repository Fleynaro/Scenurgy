import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNaberezhnayaEastBlock as draw,naberezhnayaEastBlockCells as cells,naberezhnayaEastBlockHouses as houses,naberezhnayaEastBlockSource as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-east-block";
import first from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9903/naberezhnaya/source.json";
import north from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-north/source.json";
import west from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/naberezhnaya-west-link/source.json";

const tris=(s:Survey)=>s.model().meshes.reduce((a,m)=>a+m.indices.length/3,0);
function contains(tri:number[][],x:number,z:number,epsilon=.03){
 const distances=tri.map((a,i)=>{
  const b=tri[(i+1)%3]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!;
  return (dx*(z-a[1]!)-dz*(x-a[0]!))/Math.hypot(dx,dz);
 });
 return distances.every(v=>v>=-epsilon)||distances.every(v=>v<=epsilon);
}
describe("Surveyed residential block east of Naberezhnaya",()=>{
 it("ties into the existing carriageway at its original start and preserves the mapped end",()=>{
  expect(source.roadId).toBe("2563726");
  expect(source.join).toEqual([609.071536,105.144349]);
  expect(source.sourceEnd).toEqual([701.790378,121.347126]);
  expect(source.lengthM).toBeCloseTo(94.124,3);
  expect(source.noNorthThroughRoadGapM).toBeGreaterThan(82);
  expect(source.clippedPriorAreaM2).toBeCloseTo(13.60228,4);
  const old=Object.values(first.triangles).flat();
  const added=Object.values(source.triangles).flat();
  const merged=[...old,...added];
  const [a,b]=source.axes;
  for(let n=0;n<=128;n++){
   const x=(a![0]!+(b![0]!-a![0]!)*n/128)*1000,z=(a![1]!+(b![1]!-a![1]!)*n/128)*1000;
   expect(merged.some(t=>contains(t,x,z,1.3))).toBe(true);
  }
  expect(added.every(t=>!old.some(o=>contains(o,t.reduce((a,p)=>a+p[0]!,0)/3,t.reduce((a,p)=>a+p[1]!,0)/3,-1.3)))).toBe(true);
  expect(Object.values(source.triangles).flat(2).every(p=>p[0]!<=702152&&p[1]!<=123416)).toBe(true);
 });
 it("places four distinct groups once with seven measured parts, and respects archive filtering",()=>{
  const existing=new Set([...first.owners,...north.owners,...west.owners].map(o=>o.id));
  const ownerIds=source.owners.map(o=>o.id);
  expect(ownerIds).toEqual(["2241471598","2241472058","3904195600","4155242276"]);
  expect(new Set(ownerIds).size).toBe(4);
  expect(ownerIds.some(k=>existing.has(k))).toBe(false);
  expect(source.owners.filter(o=>o.kind==="urban-residential")).toHaveLength(2);
  for(const owner of Object.values(houses))expect(owner.place(new Survey("near"),"archive").inferredHeights).toBe(0);
  expect([...cells].sort()).toEqual(["x6-z1","x7-z1"]);
  const n=new Survey("near"),f=new Survey("far"),m=new Survey("mid"),hidden=new Survey("near");
  const receipt={groups:4,sourceHeights:7,footprints:0,roadTriangles:6};
  expect(draw(n)).toEqual(receipt);expect(draw(f,undefined,true)).toEqual(receipt);
  expect(draw(m,"x7-z1")).toEqual({groups:1,sourceHeights:1,footprints:0,roadTriangles:2});
  expect(draw(hidden,undefined,false,false)).toEqual({groups:0,sourceHeights:0,footprints:0,roadTriangles:6});
  expect(tris(f)).toBeLessThan(tris(n));expect(tris(hidden)).toBe(6);
 });
});