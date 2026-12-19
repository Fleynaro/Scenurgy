import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawLowerSlobodskayaVerge,lowerSlobodskayaVergeBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-verge";
import {drawVodDirt19168465 as draw,vodDirt19168465Point as at,vodDirt19168465Source as source} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/lower-slobodskaya-verge/vod-19168465-open";
import {drawTerminalFrontWalk,terminalFrontSidewalk} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9902/vodoprovodnaya-end-front/walk";
function points(s:Survey,part:string){
 const result:number[][]=[];
 for(const m of s.model().meshes)for(const r of m.surfaces??[]){
  if(!r.part.includes(part))continue;
  for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
   const j=m.indices[i]!*3;result.push([m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!]);
  }
 }
 return result;
}
describe("Visible public-side dirt trace 19168465",()=>{
 it("uses only the confirmed west interval, with no outside connection or road graph",()=>{
  expect(source.ref).toBe("15/21491/9902#146");
  expect(source.coverage).toEqual([6.189,29.3]);
  expect(source.evidence).toMatchObject({selected:3,usable:3,firstRank:1});
  expect(source.noNewNavigation).toBe(true);
  const q=new Survey("near");draw(q,"x4-z3");
  const vertices=points(q,".wornDirtTrace.");expect(vertices.length).toBeGreaterThan(35);
  const a=source.a,b=source.b,dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);
  for(const [x,,z] of vertices){
    const t=((x!-a[0])*dx+(z!-a[1])*dz)/L;expect(t).toBeGreaterThanOrEqual(source.coverage[0]-.0001);expect(t).toBeLessThanOrEqual(source.coverage[1]+.0001);
  }
  expect(at(source.coverage[1])[0]).toBeLessThan(460.43);
 });
 it("touches only the far edge of the existing walk while keeping both surfaces disjoint",()=>{
  const trail=new Survey("near"),walk=new Survey("near");draw(trail,"x4-z3");drawTerminalFrontWalk(walk,"x4-z3");
  const [a,b]=terminalFrontSidewalk.axis,dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz);
  const off=(p:number[])=>((p[0]!-a[0])*dz-(p[2]!-a[1])*dx)/d;
  const old=points(walk,"terminal-walk"),fresh=points(trail,"19168465.").filter(p=>p[1]!<.0115);
  expect(old.length).toBeGreaterThan(0);expect(fresh.length).toBeGreaterThan(0);
  // Only the first live sidewalk ribbon is adjacent. The second bends
  // eastwards beyond this area; taking its global maximum is not a seam test.
  const edge=(q:readonly [number,number])=>old.filter(p=>Math.hypot(p[0]!-q[0],p[2]!-q[1])<.90)
    .sort((a,b)=>off(b)-off(a))[0]!;
  const A=edge(a),B=edge(b),mx=B[0]!-A[0]!,mz=B[2]!-A[2]!,D=Math.hypot(mx,mz);
  const min=Math.min(...fresh.map(p=>((p[0]!-A[0]!)*mz-(p[2]!-A[2]!)*mx)/D));
  expect(min).toBeGreaterThan(0);expect(min).toBeLessThan(.045);
 });
 it("streams one bounded patch and retains geometry while dropping close plants at distance",()=>{
  const near=new Survey("near"),far=new Survey("far"),neighbor=new Survey("near");
  expect(draw(near,"x4-z3").tuftCount).toBeGreaterThan(120);
  expect(draw(far,"x4-z3")).toEqual({surfaceTriangles:80,tuftCount:0});
  expect(draw(neighbor,"x5-z3").surfaceTriangles).toBe(0);
  const q=new Survey("near");drawLowerSlobodskayaVerge(q,"x4-z3");
  expect(points(q,".wornDirtTrace.").length).toBe(points(near,".wornDirtTrace.").length);
  expect(lowerSlobodskayaVergeBounds["x4-z3"]![2]).toBeGreaterThan(457.1);
 });
});
