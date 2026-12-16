import { createHash } from "node:crypto";
import { describe,expect,it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import type { EquipmentBody, GalleryMesh, GalleryModel, LocalPose } from "@scenurgy/asset-sdk";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { crossings, deform, faces, nearCrossing, nearestIndex, overlap, parts, posed, rayIndex, take } from "../../../tools/ara-wardrobe/geometry-check";

const lows = [ "wardrobe.ara-casual02-shorts" ] as const;
const stock = wardrobe;
const kit = [ "wardrobe.ara-male-casual01-shirt", "wardrobe.ara-shoes01" ];
const figures = [
  {height:1.6,fat:.06,muscle:.08,femininity:0},
  {height:1.74,fat:.46,muscle:.5,femininity:0},
  {height:1.92,fat:.38,muscle:.99,femininity:0},
  {height:1.48,fat:.06,muscle:.1,femininity:1},
  {height:1.68,fat:.32,muscle:.83,femininity:1},
  {height:1.82,fat:.94,muscle:.15,femininity:1},
] as const;
const base = {maturity:0,african:.25,asian:.25,caucasian:.25,hair:"crop"};
const topologies = [2964];

/** @param ids - Model wardrobe architecture, independent immutable provider pins. */
function items(ids: readonly string[], dye?:number){
  return ids.map(provider=>({provider,values:{texture:"256",...(dye===undefined||!provider.startsWith("wardrobe.ara-casual02")?{}:{dye})}}));
}

/** @param model - Exact composed body. @param id - Signed lower source item, not a material. */
function lower(model:GalleryModel,id:string){
  return model.meshes.filter(m=>m.part.startsWith(id+"/"));
}

/** @param data - Actual equipped draw buffers whose binary records must not change
 * across distance. Dye and texture pixel values do not enter these bytes. */
function geometry(data:readonly GalleryMesh[]){
  const h=createHash("sha256");
  for(const m of data){
    if(!m.skin)throw Error("Missing original garment rig");
    const normals=m.normals;
    if(!normals)throw Error("Missing fitted garment normals");
    h.update(m.positions).update(normals).update(m.indices);
    h.update(m.skin.indices).update(m.skin.weights);
    const uv=m.surfaceMap?.uv;
    if(!uv)throw Error("Missing original garment UV chart");
    h.update(uv);
  }
  return h.digest("hex");
}

/** @param body - The same source actor used to fit the cloth. @param model -
 * Composed outfit with the protected original mask. @param id - Source
 * bottom which owns the near pelvis/thigh triangles. @param label - Physical
 * case identifier. @param motion - Optional actual playback frame.
 */
function clearance(body:EquipmentBody,model:GalleryModel,id:string,label:string,motion?:readonly LocalPose[]){
  const circled=new Set(["abdomen","pelvis","leftThigh","rightThigh","leftShin","rightShin"].flatMap(k=>body.regions[k]??[]));
  const cast=(mesh:GalleryMesh)=>motion?deform(mesh,body.model.rig,motion):mesh;
  const human=faces(parts(model.meshes.filter(m=>!m.part.startsWith("wardrobe.")),circled).map(cast));
  const cloth=faces(lower(model,id).map(cast));
  expect(cloth.length,id+" actual original surface").toBeGreaterThan(50);
  expect(human.length,id+" exposed skin witness, not an invisible model").toBeGreaterThan(100);
  const ratio=body.target.stature/1.74;
  const bound=crossings(cloth,human),near=.054*ratio,ease=(motion ? .011 : .006)*ratio,edge=.018*ratio;
  const pairings=[[take(human,170),cloth,1],[take(cloth,180),human,-1]] as const;
  for(const [source,target,sign] of pairings){
    const nearest=nearestIndex(target);
    const probe=overlap(source,rayIndex(target),near,ease,sign===1?-1:1);
    const hits=probe.findings.flatMap(f=>{
      if(!nearCrossing(bound,f.at,edge))return [];
      const actual=nearest(f.at,f.normal,near);
      if(!actual||!nearCrossing(bound,actual.point,edge)||actual.signed*sign<=ease)return [];
      return [actual.signed*sign];
    });
    expect(hits.length,label+" corroborated contact count").toBeLessThanOrEqual(Math.max(2,Math.round(.043*probe.checked)));
    expect(Math.max(0,...hits),label+" corroborated depth").toBeLessThanOrEqual((motion ? .032 : .022)*ratio);
  }
}

describe("modular original CC0 Ara bottom source release",()=>{
  for (const [index,shape] of figures.entries()) it("one exact fit across LOD and dye on adult "+shape.height,async()=>{
    const reference=new Map<string,string>();
    for(const lod of ["near","mid","far"] as const){
      const body=await buildEquipmentBody("human",{...base,...shape,lod});
      for(const [i,id] of lows.entries()){
        const outfit=composeOutfit(body,stock,items([...kit,id]));
        const piece=lower(outfit,id);
        expect(piece.reduce((n,p)=>n+p.indices.length/3,0)).toBe(topologies[i]);
        expect(outfit.facts?.Equipped).toBe(3);
        const signature=geometry(piece);
        if(lod==="near"){
          reference.set(id,signature);
          if(index===1){
            const tinted=composeOutfit(body,stock,[...items(kit),{provider:id,values:{texture:"256",dye:0x832952}}]);
            expect(geometry(lower(tinted,id))).toBe(signature);
            expect(lower(tinted,id)[0]?.surfaceMap?.rgba).not.toEqual(piece[0]?.surfaceMap?.rgba);
            const removed=composeOutfit(body,stock,items(kit));
            expect(lower(removed,id)).toHaveLength(0);
            expect(removed.facts?.Equipped).toBe(2);
          }
        } else expect(signature,id+" exact positions, UVs, indices and skin remain independent of body LOD").toBe(reference.get(id));
      }
    }
  },30000);

  for(const [index,shape] of figures.entries())it("checks actual exposed cloth contact at bind and motion on "+shape.height,async()=>{
    const lod=(["near","mid","far"] as const)[index%3];
    if(!lod)throw Error("Unknown source comparison level");
    const body=await buildEquipmentBody("human",{...base,...shape,lod});
    const rig=body.model.rig;
    const walk=humanMotion.compile(rig,{version:1,duration:1,seed:718,tracks:[
      {kind:"gait",id:"walk",speed:.58,cadence:1.65},
    ]});
    const frames=[0.19,0.47].map(t=>posed(rig,walk.sample(t)));
    for(const id of lows){
      const fitted=composeOutfit(body,stock,items([...kit,id]));
      const label=[id,body.target.stature,lod].join("/");
      clearance(body,fitted,id,label+"/bind");
      for(const [t,pose] of frames.entries())clearance(body,fitted,id,label+"/walk-"+t,pose);
    }
  },30000);
});
