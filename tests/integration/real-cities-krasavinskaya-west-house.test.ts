import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {g1562720968} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/g1562720968";
import {krasavinskayaWestHouseProfiles} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-west-house";
const active=(k:string)=>k.includes(".westCourt.");
type V=readonly [number,number,number];
const area=(a:V,b:V,c:V)=>{
 const u=b.map((p,i)=>p-a[i]!),v=c.map((p,i)=>p-a[i]!);
 return Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)*.5;
};
const subset=(call:readonly unknown[])=>String(call[0]).split(".").slice(0,6).join(".");
describe("Krasavinskaya house No. 2 original courtyard planes",()=>{
 it.each(["near","mid"] as const)("fills the four exact source walls once per owner, %s",lod=>{
  const d=new Survey(lod),spy=vi.spyOn(d,"tri"),o=g1562720968;
  expect(o.cell).toBe("x9-z11");
  expect(o.placeBase(d,"x8-z11")).toBeUndefined();
  const result=o.placeBase(d,o.cell)!;
  expect(result.observedWalls).toBe(5); // four new and one older signed street frontage
  expect(result.maxM).toBe(27);
  const old=new Survey(lod),oldSpy=vi.spyOn(old,"tri"),oldResult=o.placeCoarse(old,o.cell)!;
  expect(result.modeledEntrances).toBe(oldResult.modeledEntrances);
  const roof=(rows:typeof spy.mock.calls)=>rows.filter(f=>f[1]==="archiveRoof").map(f=>[f[3],f[4],f[5]]);
  expect(roof(spy.mock.calls)).toEqual(roof(oldSpy.mock.calls));
  const selected=spy.mock.calls.filter(t=>active(t[0]));
  const fragile=o.source.parts[0]!.fragments[1]!;
  expect(o.source.id).toBe("1562720968");
  expect(fragile.index).toBe(1301);
  expect(new Set(selected.map(subset)).size).toBe(4);
  for(const key of Object.keys(krasavinskayaWestHouseProfiles)){
   const [,,,j,k]=key.split("."),run=fragile.physicalWallRuns[Number(j)]!,a=run[Number(k)-1]!,b=run[Number(k)]!,
    dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz),match=selected.filter(t=>subset(t)==="kondratovo.1562720968.p0.f1.w"+j+"."+k);
   expect(match.length).toBeGreaterThan(20);
   let painted=0;
   for(const [,, ,p,q,r,n] of match){
    expect(n![0]).toBeCloseTo(dz/L,8);expect(n![2]).toBeCloseTo(-dx/L,8);
    for(const [x,y,z] of [p,q,r]){
      const e=x-a[0]!,N=z-a[1]!;
      expect(Math.abs((e*dz-N*dx)/L)).toBeLessThan(1e-8);
      expect(y).toBeGreaterThanOrEqual(0);expect(y).toBeLessThanOrEqual(27);
    }
    painted+=area(p,q,r);
   }
   expect(painted).toBeCloseTo(L*27,7);
   if(k==="2"&&j==="0")expect(match.some(z=>z[1]==="courtyardSilverLoggiaGlass")).toBe(false);
  }
 });
 it("keeps fewer panes at Mid, no new work at Far or in archive rendering",()=>{
  const counts:number[]=[];
  for(const lod of ["near","mid","far"] as const){
    const d=new Survey(lod),spy=vi.spyOn(d,"tri");
    g1562720968.placeBase(d);
    counts.push(spy.mock.calls.filter(r=>active(r[0])&&r[1]==="courtyardSilverLoggiaGlass").length);
  }
  expect(counts[0]).toBeGreaterThan(counts[1]!);
  expect(counts[1]).toBeGreaterThan(0);expect(counts[2]).toBe(0);
  const s=new Survey("near"),spy=vi.spyOn(s,"tri");g1562720968.place(s);
  expect(spy.mock.calls.some(t=>active(t[0]))).toBe(false);
 });
});
