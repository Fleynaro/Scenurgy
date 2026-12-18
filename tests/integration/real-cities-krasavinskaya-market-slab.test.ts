import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {paintShkolnayaCorner} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/shkolnaya-corner-frontages";
import {krasavinskayaMarketSlabEvidence,paintKrasavinskayaMarketSlab} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/observed-krasavinskaya-market-slab";
const prefix="kondratovo.krasavinskaya.marketSlab.";
type V=readonly [number,number,number];
const area=(a:V,b:V,c:V)=>{
 const u=b.map((p,i)=>p-a[i]!),v=c.map((p,i)=>p-a[i]!);
 return Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)*.5;
};
function getWall(i:number){return northwestHousing["1580105934"]!.walls[i]! as [number,number,number,number,number,number];}

describe("Observed market-side Krasavinskaya slab",()=>{
 it("selects only the same three native signed 18m wall planes and never changes neighboring builds",()=>{
   const owner=northwestHousing["1580105934"]!;
   expect(owner.owner).toBe("x9-z11");
   expect(Object.keys(krasavinskayaMarketSlabEvidence)).toEqual(["3","5","8"]);
   for(const [i,p] of Object.entries(krasavinskayaMarketSlabEvidence)){
    expect(getWall(Number(i))).toEqual(p.wall);
    expect(new Set(p.sources).size).toBe(2);
   }
   expect(paintKrasavinskayaMarketSlab(new Survey("near"),"1580105934",1,getWall(1))).toBe(false);
   const invalid=getWall(5).slice() as ReturnType<typeof getWall>;invalid[3]+=.02;
   expect(paintKrasavinskayaMarketSlab(new Survey("near"),"1580105934",5,invalid)).toBe(false);
   expect(paintShkolnayaCorner(new Survey("near"),"1580105934",16,getWall(16))).toBe(true);
 });

 it.each(["near","mid"] as const)("tiles each signed wall exactly once in %s, without stepping outside its original plane",lod=>{
  for(const k of [3,5,8]){
   const [lo,hi,x,z,X,Z]=getWall(k),dx=X-x,dz=Z-z,L=Math.hypot(dx,dz),s=new Survey(lod),spy=vi.spyOn(s,"tri");
   const T=[x-10,z+3] as const;
   expect(paintShkolnayaCorner(s,"1580105934",k,getWall(k),T)).toBe(true);
   const calls=spy.mock.calls;
   let A=0;
   expect(calls.length).toBeGreaterThan(35);
   for(const [tag,kind,,a,b,c,n] of calls){
    expect(tag.startsWith(prefix+"1580105934.w"+k)).toBe(true);
    expect(kind).not.toMatch(/entrance|door/i);
    expect(n).toEqual([dz/L,0,-dx/L]);
    for(const [u,y,v] of [a,b,c]){
      const e=u+T[0]-x,N=v+T[1]-z;
      expect(Math.abs((e*dz-N*dx)/L)).toBeLessThan(1e-8);
      expect((e*dx+N*dz)/L).toBeGreaterThanOrEqual(-1e-7);
      expect((e*dx+N*dz)/L).toBeLessThanOrEqual(L+1e-7);
      expect(y).toBeGreaterThanOrEqual(lo);expect(y).toBeLessThanOrEqual(hi);
    }
    A+=area(a,b,c);
   }
   expect(A).toBeCloseTo((hi-lo)*L,7);
   expect(calls.some(t=>t[1]==="slabGlazing")).toBe(true);
   expect(calls.some(t=>t[1]===(k===3?"upperOchreReturn":"silverLoggiaSkirt"))).toBe(true);
  }
 });
 it("keeps the production owner, roof and overview independent of façade finish",()=>{
  const counts:string[][]=[],roofs:number[][]=[];
  for(const lod of ["near","mid","far"] as const){
    const g=new Survey(lod),t=vi.spyOn(g,"tri");
    drawNorthwestHousing(g,"x9-z11");
    counts.push(t.mock.calls.filter(row=>row[0].startsWith(prefix)).map(row=>row[0]));
    roofs.push(t.mock.calls.filter(row=>row[0]==="kondratovo.archive.northwest.b1580105934.roof").flatMap(row=>[...row[3],...row[4],...row[5]]));
  }
  expect(counts[0]!.length).toBeGreaterThan(counts[1]!.length);
  expect(counts[2]).toHaveLength(0);
  expect(roofs[0]!.length).toBeGreaterThan(30);expect(roofs[0]).toEqual(roofs[1]);expect(roofs[1]).toEqual(roofs[2]);
 });
});
