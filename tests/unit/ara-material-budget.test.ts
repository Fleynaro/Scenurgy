import { createHash } from "node:crypto";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { expect,it } from "vitest";
import { discover,measure } from "../../apps/client/gallery/catalog";
import { bindMechanisms } from "../../apps/client/gallery/interactions/partition";
import { RetainedWardrobe } from "../../apps/client/gallery/retained-wardrobe";
import { initialLook } from "../../apps/client/gallery/wardrobe";
import { buildPreview,discoverWardrobe } from "../../apps/client/gallery/wardrobe-registry";

/** Count actual backing stores on the receiving side, independent of how
 * many surfaces share their UV, rig or material arrays. This is not JS heap
 * accounting: ordinary descriptors and GC overhead aren't measured. */
function stores(value:unknown,seen=new Set<object>(),buffers=new Set<ArrayBuffer>()){
  if(!value || typeof value!=="object"||seen.has(value))return buffers;
  seen.add(value);
  if(value instanceof ArrayBuffer)buffers.add(value);
  else if(ArrayBuffer.isView(value))stores(value.buffer,seen,buffers);
  else for(const item of Object.values(value))stores(item,seen,buffers);
  return buffers;
}
function bytes(source:Iterable<ArrayBuffer>){
  let charge=0;
  for(const b of source)charge+=b.byteLength;
  return charge;
}
function digest(values:readonly (ArrayBufferView|undefined)[]){
  const hash=createHash("sha256");
  for(const v of values){
    if(!v){hash.update("absent:");continue;}
    hash.update(v.constructor.name+":"+v.byteLength+":");
    hash.update(new Uint8Array(v.buffer,v.byteOffset,v.byteLength));
  }
  return hash.digest("hex");
}
const streams=(m:GalleryMesh)=>[m.positions,m.indices,m.normals,m.colors,m.skin?.indices,m.skin?.weights,m.surfaceMap?.uv];
/** Compare the neutral geometry used by Babylon against the map data.
 * This is the typed input per draw, NOT a driver-allocation or GPU FPS claim.
 * Morph deltas, extra detail coordinates, generated mip levels and computed
 * normals are outside this lower bound. */
function snapshot(model:GalleryModel){
  const active=model.meshes.filter(m=>m.part.startsWith("wardrobe.ara-"));
  const shirt=active.filter(m=>m.part.startsWith("wardrobe.ara-male-casual01-shirt/"));
  const support=active.filter(m=>!shirt.includes(m));
  expect(shirt.length).toBeGreaterThan(0);
  expect(shirt.every(m=>m.surfaceMap?.rgba.byteLength)).toBe(true);
  const arrays=active.flatMap(streams);
  return {
    geometry:digest(arrays),
    shirt:digest(shirt.map(m=>m.surfaceMap?.rgba)),
    other:digest(support.map(m=>m.surfaceMap?.rgba)),
    payload:{
      articles:active.length,
      received:bytes(stores(model)),
      garmentGeometry:bytes(stores(arrays)),
      garmentImages:bytes(stores(active.map(m=>m.surfaceMap?.rgba))),
      drawGeometry:arrays.reduce((sum,v)=>sum+(v?.byteLength??0),0),
      drawImages:active.reduce((sum,m)=>sum+(m.surfaceMap?.rgba.byteLength??0),0),
    },
  };
}

it("reports worker costs and preserves geometry over real shirt re-dyes",async()=>{
  const installed=await discoverWardrobe(discover({
    "../../asset-packs/characters/gallery.ts":()=>import("@scenurgy/characters-pack/gallery"),
  }),{
    "../../asset-packs/wardrobe/wearables.ts":()=>import("@scenurgy/wardrobe-pack/wearables"),
  });
  const card=installed.catalog.items.find(c=>c.key==="characters/human");
  if(!card)throw Error("Missing Ara actor");
  const defaults=initialLook(installed.catalog,card);
  const cache=new RetainedWardrobe();
  const results=[];
  for(const dye of [0x3472a8,0xcd6633,0x3472a8]){
    const look={...defaults,values:{...defaults.values,lod:"near"},outfit:defaults.outfit.map(p=>
      p.provider==="wardrobe.ara-male-casual01-shirt"?{...p,values:{...p.values,dye}}:p)};
    const raw=await buildPreview(installed,look.key,look,cache);
    measure(raw);
    const model=bindMechanisms(raw);
    const {receipt,transfer}=cache.delivery(raw,model);
    const movedBytes=bytes(transfer);
    expect(new Set(transfer).size).toBe(transfer.length);
    // Real transferable detachment is essential: a reused buffer accidentally
    // placed on the transfer list would now be empty on the worker side.
    const received=structuredClone(model,{transfer});
    const result=snapshot(received);
    console.log("ARA-DYE",JSON.stringify({dye,movedBytes,receipt,...result.payload}));
    expect(transfer.every(b=>b.byteLength===0)).toBe(true);
    expect(receipt?.reused).toBe(results.length>0);
    expect(result.payload.received).toBeGreaterThanOrEqual(movedBytes+(receipt?.copiedBytes??0));
    results.push(result);
  }
  expect(new Set(results.map(r=>r.geometry)).size).toBe(1);
  expect(new Set(results.map(r=>r.shirt)).size).toBe(2);
  expect(new Set(results.map(r=>r.other)).size).toBe(1);
  expect(results[2]).toEqual(results[0]);
},25000);
