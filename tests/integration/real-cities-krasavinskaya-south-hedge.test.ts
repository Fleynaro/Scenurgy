import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawShkolnayaObservedGround,shkolnayaObservedGroundBounds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/shkolnaya-observed-ground";
import {drawKrasavinskayaSouthHedge,krasavinskayaSouthHedgeBounds,krasavinskayaSouthHedgeEvidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-south-hedge";
import g from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-south-hedge/generated.json";
import s from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-south-hedge/source.json";
const pre="kondratovo.krasavinskaya.southHedge.",cell="x9-z12";
const lods=["near","mid","far"] as const;
describe("Krasavinskaya landscape hedge",()=>{
 it("ties 40 approximate clumps to three signed supports, without double drawing retained lawn",()=>{
  const e=krasavinskayaSouthHedgeEvidence;
  expect(s.rows.map(x=>x.id)).toEqual(["3569946","3155425","4320374"]);
  expect(e.retained).toEqual(["3155425"]);
  expect(Object.keys(e.newM2)).toEqual(["3569946","4320374"]);
  expect(Object.values(e.newM2).reduce((a,b)=>a+b)).toBeCloseTo(307.57639,4);
  expect(e.plantCount).toBe(40);
  expect(e.noNewAccess).toBe(true);
  expect(Object.keys(krasavinskayaSouthHedgeBounds)).toEqual([cell]);
  const [a,b,A,B]=krasavinskayaSouthHedgeBounds[cell]!;
  const [c,d,C,D]=shkolnayaObservedGroundBounds[cell]!;
  expect(c).toBeLessThanOrEqual(a);expect(d).toBeLessThanOrEqual(b);expect(C).toBeGreaterThanOrEqual(A);expect(D).toBeGreaterThanOrEqual(B);
  expect(drawKrasavinskayaSouthHedge(new Survey("near"),"x8-z12")).toEqual({ground:0,plants:0});
 });
 it.each(lods)("%s keeps every crown inside its baked contact clearance, with supports in close detail",(lod)=>{
  const d=new Survey(lod),spy=vi.spyOn(d,"tri");
  expect(drawKrasavinskayaSouthHedge(d,cell).plants).toBe(40);
  const patches=g.plant as Readonly<Record<string,{at:readonly number[];reach:number;h:number;clearanceM:number}>>;
  const reached=new Set<string>(),grounded=new Set<string>();
  for(const [key,kind,,p,q,r] of spy.mock.calls){
   if(kind==="signedHedgeLawn"){expect(p[1]).toBe(.018);continue;}
   const owner=key.slice(pre.length).split(".")[0]!,a=patches[owner]!;
   reached.add(owner);
   expect(a).toBeDefined();
   expect(a.clearanceM).toBeGreaterThan(a.reach);
   for(const v of [p,q,r]){
    expect(Math.hypot(v[0]-a.at[0]!,v[2]-a.at[1]!)).toBeLessThanOrEqual(a.reach+.0001);
    expect(v[1]).toBeGreaterThanOrEqual(-.03);
    expect(v[1]).toBeLessThanOrEqual(a.h+.06);
    if(kind==="hedgeRootStem"&&v[1]<.04)grounded.add(owner);
   }
  }
  expect(reached.size).toBe(40);
  expect(grounded.size).toBe(lod==="far"?0:40);
 });
 it("reuses the detailed ground entry point with the same strip at cheap far cost",()=>{
  const size=[];
  for(const l of lods){
   const d=new Survey(l),spy=vi.spyOn(d,"tri");
   drawShkolnayaObservedGround(d,cell);
   size.push(spy.mock.calls.filter(t=>t[0].startsWith(pre)).length);
  }
  expect(size[0]).toBeGreaterThan(size[1]!);
  expect(size[1]).toBeGreaterThan(size[2]!);
  expect(size[2]).toBeLessThan(1600);
 });
});