import { describe, expect, it, vi } from "vitest";
import { localStormtrooper } from "../../asset-packs/star-wars/characters/stormtrooper/gallery";
import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { reduceStormDraw,retainStormAppearance } from "../../asset-packs/star-wars/characters/stormtrooper/lod";

/** A synthetic lattice only; no redistribution of private source topology.
 * @param slot - Authored visual part retained under its original identity.
 * @returns A square plane with 1.8 cm internal edges, perimeter anchors, and
 * a single rigid bone. Shader winding is right-handed.
 */
function square(slot:string):GeometryBatch{
  const size=8,p:number[]=[],n:number[]=[],ix:number[]=[];
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){p.push(.018*x,.018*y,0);n.push(0,0,1)}
  for(let y=0;y<size-1;y++)for(let x=0;x<size-1;x++){
    const a=y*size+x; ix.push(a,a+1,a+size,a+1,a+1+size,a+size);
  }
  const weights=new Float32Array(4*size*size);
  for(let i=0;i<weights.length;i+=4) weights[i]=1;
  return {id:parseLocalId("plate","/storm-lod-test"),positions:Float32Array.from(p),normals:Float32Array.from(n),
    indices:Uint16Array.from(ix),surfaces:[{slot:parseLocalId(slot,"/storm-lod-test"),firstIndex:0,indexCount:ix.length}],
    mapping:{kind:"triplanar",metresPerUnit:.1},skin:{indices:new Float32Array(weights.length),weights,morphs:[]}};
}
describe("local storm armor LOD asset boundaries",()=>{
  it("reduces rigid closed-neighbour topology while keeping authored edge coordinates",()=>{
    const near=square("torso-plates.chest");
    const mid=reduceStormDraw(near,"mid"),far=reduceStormDraw(near,"far");
    expect(mid.draw.indices.length).toBeLessThan(near.indices.length);
    expect(far.draw.indices.length).toBeLessThan(mid.draw.indices.length);
    expect(far.deviation).toBeLessThanOrEqual(.049);
    for(const {draw} of [mid,far]){
      const XY=new Set(Array.from({length:draw.positions.length/3},(_,i)=>
        draw.positions.slice(i*3,i*3+2).join(",")));
      for(let y=0;y<8;y++)for(let x=0;x<8;x++)if(x===0||y===0||x===7||y===7)
        expect(XY.has([Math.fround(x*.018),Math.fround(y*.018)].join(","))).toBe(true);
      expect(draw.surfaces[0]?.slot).toBe(near.surfaces[0]?.slot);
      expect(draw.surfaces[0]?.indexCount).toBe(draw.indices.length);
      expect(draw.skin?.weights.length).toBe(4*(draw.positions.length/3));
      expect(draw.indices.every(i=>i<draw.positions.length/3)).toBe(true);
    }
  });
  it("preserves original camera/foot anchor patches and omits only declared trim",()=>{
    for(const feature of ["helmet.shell","right-leg.boot","left-knee-lining.segment-1"]){
      const near=square(feature);
      const {draw,deviation}=reduceStormDraw(near,"far");
      const topology=(b:GeometryBatch)=>[...b.indices].map(i=>[...b.positions.slice(i*3,i*3+3)]);
      expect(topology(draw)).toEqual(topology(near));
      expect(deviation).toBe(0);
    }
    expect(retainStormAppearance("helmet.left-cheek-vent-1","mid")).toBe(true);
    expect(retainStormAppearance("helmet.left-cheek-vent-2","mid")).toBe(false);
    expect(retainStormAppearance("helmet.left-cheek-vent-1","far")).toBe(false);
    expect(reduceStormDraw(square("helmet.right-cheek-vent-1"),"far").draw.indices).toHaveLength(0);
    expect(retainStormAppearance("helmet.left-lens","far")).toBe(true);
  });
});

/** Ordinary checkouts must not expose a card or public provider without
 * the explicitly installed, pinned developer geometry survey. */
describe("local cache-dormant Models registration",()=>{
  it("is absent both in the local registry and with production flags",()=>{
    expect(localStormtrooper()).toEqual([]);
    vi.stubEnv("DEV",false);
    try{expect(localStormtrooper()).toEqual([])}
    finally{vi.unstubAllEnvs()}
  });
});
