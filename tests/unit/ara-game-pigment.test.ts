import { expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { pigment } from "../../apps/client/games/wearable-tint";
import { performer } from "../../apps/client/games/performer";

it("samples source garments with wrapping U, clamped V and unchanged non-wardrobe pigment",()=>{
  const mesh: GalleryMesh={
   positions:new Float32Array(9),material:"cloth",part:"wardrobe.ara-test/garment.surface",
   indices:new Uint16Array([0,1,2]), color:[1,1,1], surfaceMap:{
      width:2,height:2,
      uv:new Float32Array([0.25,0,0.75,0.25,0,1]),
      rgba:Uint8Array.from([255,0,0,255,0,255,0,255,0,0,255,255,255,255,255,255]),
   },
  };
  const out=new Float32Array(12);
  const brush=pigment(mesh);
  for(let v=0;v<3;v++)brush(v,out,4*v);
  expect([...out]).toEqual([1,0,0,1,0,1,0,1,.5,.5,1,1]);
  pigment({...mesh,part:"head",color:[.5,.2,.3]})(0,out,0);
  expect(out[0]).toBeCloseTo(.5**2.2,6);
  expect(out[1]).toBeCloseTo(.2**2.2,6);
  expect(out[2]).toBeCloseTo(.3**2.2,6);
});
it("actual driver and passenger retain visibly distinct shirt colour with no texture transfer",async()=>{
 for(const lod of [0,1,2]){
  for(const driver of [true,false]){
   const {mesh,rig}=await performer(driver,lod);
   const {colors}=mesh;
   expect(mesh.surfaceMap).toBeUndefined();
   expect(rig.joints.length).toBe(61);
   expect(colors).toBeDefined();
   const c=colors!;
   const desired=(driver?[73,127,186]:[215,140,69]).map(x=>(x/255)**2.2);
   let hits=0;
   const indexed=new Set(mesh.indices);
   for(const i of indexed)
     if(desired.every((value,k)=>Math.abs((c[4*i+k]??0)-value)<.08))hits++;
   expect(hits).toBeGreaterThan(250);
   console.log("actor",lod,driver?"driver":"passenger",hits,"pigmented vertices of",indexed.size);
  }
 }
},20000);
