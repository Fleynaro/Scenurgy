import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawNorthwestHousing,northwestHousing} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing";
import {paintKrasavinskayaCourtFace} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9900/northwest-source-housing/krasavinskaya-court-facades";
import {krasavinskayaSilverRow,paintKrasavinskayaSilverRow} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-silver-row";

const id="1562720955",prefix="kondratovo.krasavinskaya.silverRow.",indices=[10,12,24,32];
const get=(i:number)=>northwestHousing[id]!.walls[i]! as [number,number,number,number,number,number];

describe("Krasavinskaya silver paneled row, original signed planes",()=>{
 it.each(["near","mid"] as const)("tiles each selected wall exactly once and never exceeds the archive outline, %s",lod=>{
  expect(Object.keys(krasavinskayaSilverRow)).toEqual(indices.map(String));
  for(const k of indices){
   const w=get(k);
   expect(w).toEqual(krasavinskayaSilverRow[k]!.wall);
   const [lo,hi,x,z,X,Z]=w,dx=X-x,dz=Z-z,L=Math.hypot(dx,dz),s=new Survey(lod),spy=vi.spyOn(s,"tri");
   const T=[x-6,z+7] as const;
   expect(paintKrasavinskayaCourtFace(s,id,k,w,T)).toBe(true);
   const calls=spy.mock.calls;
   let area=0,reveals=0;
   expect(calls.length).toBeGreaterThan(16);
   for(const [tag,kind,,p,v,r] of calls){
    expect(tag.startsWith(prefix+id+".w"+k)).toBe(true);
    expect(kind).not.toMatch(/entrance|door/i);
    const q=[p,v,r].map(([x0,y,z0])=>{
     const u=x0+T[0]-x,N=z0+T[1]-z,d=(u*dz-N*dx)/L,at=(u*dx+N*dz)/L;
     expect(d).toBeGreaterThanOrEqual(-.08201);expect(d).toBeLessThan(1e-8);
     expect(at).toBeGreaterThanOrEqual(-1e-7);expect(at).toBeLessThanOrEqual(L+1e-7);
     expect(y).toBeGreaterThanOrEqual(lo);expect(y).toBeLessThanOrEqual(hi);
     return [at,y];
    });
    const [a,b,c]=q,zarea=Math.abs((b![0]!-a![0]!)*(c![1]!-a![1]!)-(b![1]!-a![1]!)*(c![0]!-a![0]!))*.5;
    area+=zarea;
    if(kind==="silverRowReveal"){reveals++;expect(zarea).toBeLessThan(1e-7);}
   }
   expect(area).toBeCloseTo((hi-lo)*L,7);
   expect(reveals>0).toBe(k!==32&&lod==="near");
   if(k===32)expect(calls.some(t=>t[1]==="silverRowGlazing")).toBe(false);
  }
 });
 it("keeps all roof vertices, signed owner and older faces across streamed levels",()=>{
  expect(northwestHousing[id]!.owner).toBe("x9-z12");
  const bad=get(10).slice() as ReturnType<typeof get>;bad[4]+=.2;
  expect(paintKrasavinskayaSilverRow(new Survey("near"),id,10,bad,[0,0])).toBe(false);
  expect(paintKrasavinskayaSilverRow(new Survey("near","far"),id,10,get(10),[0,0])).toBe(false);
  expect(paintKrasavinskayaSilverRow(new Survey("near","near",true),id,10,get(10),[0,0])).toBe(false);
  const ts:number[]=[],roofs:unknown[]=[];
  for(const lod of ["near","mid","far"] as const){
   const s=new Survey(lod),calls=vi.spyOn(s,"tri");
   drawNorthwestHousing(s,"x9-z12");
   expect(calls.mock.calls.some(t=>t[0].startsWith("kondratovo.krasavinskaya.b"+id+".w30."))).toBe(true);
   roofs.push(calls.mock.calls.filter(t=>t[0]==="kondratovo.archive.northwest.b"+id+".roof").map(t=>[t[3],t[4],t[5]]));
   ts.push(calls.mock.calls.filter(t=>t[0].startsWith(prefix)).length);
  }
  expect(roofs[0]).toEqual(roofs[1]);expect(roofs[1]).toEqual(roofs[2]);
  expect(ts[0]).toBeGreaterThan(ts[1]!);expect(ts[1]).toBeGreaterThan(0);expect(ts[2]).toBe(0);
 });
});
