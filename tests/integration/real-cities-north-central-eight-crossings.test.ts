import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {drawEightWestCrossings,eightWestCrossings,eightWestCrossingIds} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/north-central-draft/eight-west-crossings";
import raw from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9902/archive-inventory.json";
describe("Kondratovo north-central street, two original axes with individually surveyed paint",()=>{
 it("locates paint at the corresponding source axes and uses a different observed pattern for each",()=>{
  for(const lod of ["near","mid","far"] as const){
   const d=new Survey(lod),f=drawEightWestCrossings(d,[raw]);expect(f).toEqual({crossings:2,bands:20,postCount:6,checkerSquares:32});
   const m=d.model(),surf=m.meshes.flatMap(h=>h.surfaces??[]);for(const e of eightWestCrossings){
    const src=raw.streets.find(s=>s.id===e.id&&s.kind==="crossing")!;
    expect(src.lines![0]!.map(p=>p.map(v=>v/100))).toEqual(e.axis);
    const prefix="nc8.westCross."+e.id;const bars=new Set(surf.filter(r=>r.part.startsWith(prefix+".bar.")).map(r=>r.part));
    expect(bars.size).toBe(e.paint==="white"?8:12);
    expect(surf.filter(r=>r.part.startsWith(prefix+".checker.")).length>0).toBe(e.paint==="alternate");
    for(const n of [0,1]){expect(surf.some(r=>r.part===prefix+".crossingPost."+n+".front.post")).toBe(true);
     expect(surf.some(r=>r.part===prefix+".crossingPost."+n+".reverse.plate")).toBe(true);
     expect(surf.some(r=>r.part===prefix+".crossingPost."+n+".reverse.post")).toBe(false);}
    const l=Math.hypot(e.axis[1][0]-e.axis[0][0],e.axis[1][1]-e.axis[0][1]),cx=(e.axis[0][0]+e.axis[1][0])/2,cz=(e.axis[0][1]+e.axis[1][1])/2;
    const dx=(e.axis[1][0]-e.axis[0][0])/l,dz=(e.axis[1][1]-e.axis[0][1])/l;
    const vs=m.meshes.flatMap(h=>(h.surfaces??[]).filter(s=>bars.has(s.part)).flatMap(s=>Array.from(h.indices.slice(s.firstIndex,s.firstIndex+s.indexCount)).map(i=>[h.positions[i*3]!-cx,h.positions[i*3+1]!,h.positions[i*3+2]!-cz])));
    for(const [x,y,z] of vs){expect(y!).toBeCloseTo(.048,5);expect(Math.abs(x!*dx+z!*dz)).toBeLessThanOrEqual(e.width*.5+.0001);expect(Math.abs(z!*dx-x!*dz)).toBeLessThanOrEqual(e.run*.5+.0001);}
   }
  }
 });
 it("splits the two sites between different 96m gameplay cells, leaves archive-only axes untouched and skips missing tiles",()=>{
  const length=(s:Survey)=>s.model().meshes.reduce((n,h)=>n+h.indices.length,0);
  const a=new Survey("near"),b=new Survey("near"),full=new Survey("near"),empty=new Survey("near");
  expect(drawEightWestCrossings(a,[raw],"x0-z1").bands).toBe(12);expect(drawEightWestCrossings(b,[raw],"x0-z2").bands).toBe(8);
  drawEightWestCrossings(full,[raw]);expect(length(a)+length(b)).toBe(length(full));
  drawEightWestCrossings(empty,[raw],"x1-z2");drawEightWestCrossings(empty,[{...raw,available:false}]);drawEightWestCrossings(empty,[{...raw,streets:raw.streets.filter(s=>!eightWestCrossingIds.has(s.id))}]);
  expect(length(empty)).toBe(0);
 });
});
