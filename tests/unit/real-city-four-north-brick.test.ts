import {expect,it} from "vitest";
import {houseFour} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/number-four";
import {fourNorthPlinthM} from "../../asset-packs/real-cities/perm/kondratovo/chunks/15-21490-9903/houses/four-north-brick";

const prefix="karlmarx4.105887111.facade.0.";
for(const lod of ["near","mid","far"] as const)it("retains the low north plinth and three different white bands in "+lod,()=>{
 const shapes=houseFour.build({lod,heightMode:"panorama"}).meshes;
 const out=shapes.flatMap(m=>(m.surfaces??[]).map(r=>({
  id:r.part,style:m.material,ys:Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),i=>m.positions[3*i+1]!),
 })));
 const bricks=out.filter(x=>x.id.includes(".northLightBand."));
 expect(bricks.length).toBeGreaterThan(30);
 expect(new Set(bricks.map(x=>Number(x.id.slice(prefix.length).split(".")[0])))).toEqual(new Set([19,23,27]));
 expect(out.some(x=>x.id.includes(".measuredLoggia."))).toBe(true);
 for(const edge of [13,17,19,21,23,25,27,29,33]){
  const base=out.find(x=>x.id===prefix+edge+".plinth")!;
  expect(Math.max(...base.ys)).toBeCloseTo(fourNorthPlinthM,5);
  expect(out.some(x=>x.id.startsWith(prefix+edge+".bay.")&&x.id.endsWith(".sillblock"))).toBe(false);
 }
 for(const [edge,n] of [[19,8],[23,7],[27,7]] as const)for(let level=0;level<5;level++){
  const key=prefix+edge+".northLightBand."+level;
  const samples=out.filter(x=>x.id.startsWith(key+".glass."));
  expect(samples).toHaveLength(lod==="far"?3:n);
  const surround=out.find(x=>x.id===key+".reveal")!,brick=out.find(x=>x.id===key+".paleApron")!;
  expect(surround.style).toBe("real-cities:frame");
  expect(brick.style).toBe("real-cities:pale");
  expect(Math.max(...brick.ys)).toBeLessThan(Math.min(...surround.ys));
 }
});
