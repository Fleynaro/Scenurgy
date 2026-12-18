import {describe,expect,it} from "vitest";
import {Survey} from "../../asset-packs/real-cities/construction/observed-model";
import {westMulyankaTrackSource as old} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-public-track";
import {southMulyankaTrackSource as south} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-southern-track";
import {drawWestMulyankaLoopCompletion as draw,westMulyankaLoopBounds as owners,westMulyankaLoopMetrics as metrics,westMulyankaLoopSource as src} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21492-9901/river-west-loop-completion";

describe("The original west Mulyanka loop",()=>{
 it("covers the missing ranges without duplicating the earlier archive centreline ownership",()=>{
  expect(src.source.id).toBe("11437415");expect(old.tie.id).toBe("11437415");
  const ranges=[south.trunk.vertexRange, ...old.tie.vertexRanges,...src.range];
  const edges=ranges.flatMap(([a,b])=>Array.from({length:b!-a!},(_,i)=>a!+i));
  expect(edges.sort((a,b)=>a-b)).toEqual(Array.from({length:src.sourceVertexCount-1},(_,i)=>i));
  expect(src.loop[0]).toEqual(old.tie.lines[0]!.at(-1));
  expect(src.loop.at(-1)).toEqual(old.tie.lines[1]![0]);
  expect(src.tail[0]).toEqual(old.tie.lines[1]!.at(-1));
  expect(metrics.capM).toBeCloseTo(12.6,6);
  expect(metrics.loopM+metrics.tailM).toBeCloseTo(532.258,2);
  expect(metrics.waterClearanceM).toBeGreaterThan(6.10);
 });
 it.each(["near","mid","far"] as const)("keeps its footprint and triangle partition identical across streamed cells (%s)",lod=>{
  const all=new Survey(lod),n=draw(all);
  const pts=[];
  let count=0,tileArea=0;
  for(const [id,b] of Object.entries(owners)){
   const tile=new Survey(lod);count+=draw(tile,id);
   for(const g of tile.model().meshes){
    expect(g.material).toBe("real-cities:vergeDirtTread");
    const v=g.positions;pts.push(...v);
    for(let i=0;i<v.length;i+=9){
     const x=v[i]!,z=v[i+2]!,a=v[i+3]!-x,c=v[i+5]!-z,d=v[i+6]!-x,f=v[i+8]!-z;
     tileArea+=Math.abs(a*f-c*d)/2;
     for(let j=0;j<9;j+=3){
      expect(v[i+j]!).toBeGreaterThanOrEqual(b[0]!-.0002);
      expect(v[i+j+2]!).toBeGreaterThanOrEqual(b[1]!-.0002);
      expect(v[i+j]!).toBeLessThanOrEqual(b[2]!+.0002);
      expect(v[i+j+2]!).toBeLessThanOrEqual(b[3]!+.0002);
     }
    }
   }
  }
  expect(all.model().meshes.flatMap(g=>Array.from(g.positions))).toEqual(pts);
  expect(Math.abs(tileArea-metrics.planAreaM2)).toBeLessThan(.17);
  expect(count).toBe(n);
  expect(draw(new Survey(lod),"x10-z10")).toBe(0);
 });
});
