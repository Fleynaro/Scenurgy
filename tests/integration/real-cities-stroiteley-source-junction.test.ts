import {describe,it,expect} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawStroiteleyJunction,stroiteleyJunctionBounds,stroiteleyJunctionEvidence as evidence} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21491-9901/stroiteley-source-junction";
describe("Stroiteley source junction",()=>{
 it("keeps the historic source IDs, 4 source fragments, native endpoints and both page-cap nodes",()=>{
   const [main,approach]=evidence.paths;
   expect(main?.id).toBe("20180145");expect(approach?.id).toBe("352128");
   expect(main?.original.map(r=>r.index)).toEqual([109,49]);
   expect(approach?.original.map(r=>r.index)).toEqual([108,41]);
   expect(main?.axis[0]).toEqual([670.823,1189.101]);expect(main?.axis.at(-1)).toEqual([893.302,1368.068]);
   expect(evidence.junctionGapM).toBeLessThan(.10);
   expect((main?.lengthM??0)+(approach?.lengthM??0)).toBeCloseTo(440.327,2);
 });
 it("dissolves the original overlaps exactly once and stays inside each owner cell",()=>{
   let area=0,all=0;
   for(const [id,tris] of Object.entries(evidence.cells)){
     const [,x,z]=/^x(-?\d+)-z(-?\d+)$/u.exec(id)!;
     const xx=96*Number(x),zz=96*Number(z);
     const [lo,bot,hi,top]=stroiteleyJunctionBounds[id]!;
     for(const [a,b,c] of tris as [number[],number[],number[]][]){
       for(const [e,n] of [a,b,c] as [number,number][]){
         expect(e).toBeGreaterThanOrEqual(Math.max(lo,xx)-.001);expect(e).toBeLessThanOrEqual(Math.min(hi,xx+96)+.001);
         expect(n).toBeGreaterThanOrEqual(Math.max(bot,zz)-.001);expect(n).toBeLessThanOrEqual(Math.min(top,zz+96)+.001);
       }
       area+=Math.abs((b[0]!-a[0]!)*(c[1]!-a[1]!)-(b[1]!-a[1]!)*(c[0]!-a[0]!))*.5;
     }
     all+=drawStroiteleyJunction(new Survey("near"),id);
   }
   expect(Math.abs(area-evidence.areaM2)).toBeLessThan(.22);
   expect(all).toBe(drawStroiteleyJunction(new Survey("far")));
   expect(all).toBe(40);
 });
});
