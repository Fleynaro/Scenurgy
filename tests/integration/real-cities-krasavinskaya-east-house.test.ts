import {describe,expect,it,vi} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {g1562720972} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/yablokova-housing-strip/g1562720972";
import {krasavinskayaEastHouseProfiles} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/observed-krasavinskaya-east-house";

const selected=(x:string)=>x.includes(".eastCourt.");
describe("Krasavinskaya No. 1 source-bound elevations",()=>{
 it.each(["near","mid"] as const)("preserves the original 21m shell and tiles four photographed spans in %s",lod=>{
  const owner=g1562720972,d=new Survey(lod),old=new Survey(lod);
  const a=vi.spyOn(d,"tri"),archive=vi.spyOn(old,"tri");
  expect(owner.cell).toBe("x10-z11");
  expect(owner.placeBase(d,"x9-z11")).toBeUndefined();
  const result=owner.placeBase(d,owner.cell)!;
  const prior=owner.placeCoarse(old,owner.cell)!;
  expect(result.observedWalls).toBe(5);
  expect(result.maxM).toBe(21);
  expect(result.modeledEntrances).toBe(prior.modeledEntrances);
  const signatures=(calls:typeof a.mock.calls)=>calls.filter(r=>r[1]==="archiveRoof").map(r=>[r[3],r[4],r[5]]);
  expect(signatures(a.mock.calls)).toEqual(signatures(archive.mock.calls));
  const rows=a.mock.calls.filter(r=>selected(r[0]));
  const source=owner.source.parts[0]!.fragments[0]!;
  expect(source.index).toBe(1298);
  expect(Object.keys(krasavinskayaEastHouseProfiles)).toHaveLength(4);
  for(const key of Object.keys(krasavinskayaEastHouseProfiles)){
   const j=Number(key.split(".")[3]),[a,b]=source.physicalWallRuns[j]!,dx=b![0]!-a![0]!,dz=b![1]!-a![1]!,L=Math.hypot(dx,dz);
   const v=rows.filter(t=>t[0].includes(".w"+j+".1.eastCourt."));let surface=0,reveals=0;
   expect(v.length).toBeGreaterThan(20);
   for(const [,kind,,p,q,r] of v){
    if(kind==="eastHouseInnerReveal")reveals++;
    const uv=[p,q,r].map(([x,y,z])=>{
      const E=x-a![0]!,N=z-a![1]!,w=(E*(-dz)+N*dx)/L,u=(E*dx+N*dz)/L;
      expect(y).toBeGreaterThanOrEqual(0);expect(y).toBeLessThanOrEqual(21);
      expect(u).toBeGreaterThanOrEqual(-1e-8);expect(u).toBeLessThanOrEqual(L+1e-8);
      expect(w).toBeGreaterThanOrEqual(-.105);expect(w).toBeLessThan(1e-8);
      return [u,y];
    });
    const [P,Q,R]=uv;
    const projected=Math.abs((Q![0]!-P![0]!)*(R![1]!-P![1]!)-(Q![1]!-P![1]!)*(R![0]!-P![0]!))*.5;
    surface+=projected;
    if(kind==="eastHouseInnerReveal")expect(projected).toBeLessThan(1e-7);
   }
   expect(surface).toBeCloseTo(L*21,7);
   expect(reveals>0).toBe(lod==="near"&&(j===5||j===7));
  }
 });
 it("does not add observations in the raw layout, overview, or Far",()=>{
  for(const [d,read] of [[new Survey("far"),"base"],[new Survey("near","near",true),"base"],[new Survey("near"),"source"]] as const){
   const t=vi.spyOn(d,"tri");
   if(read==="base")g1562720972.placeBase(d);
   else g1562720972.place(d);
   expect(t.mock.calls.some(r=>selected(r[0]))).toBe(false);
  }
 });
});
