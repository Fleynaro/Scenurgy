import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import type { EquipmentBody, GalleryMesh, GalleryModel, LocalPose } from "@scenurgy/asset-sdk";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { shaftSections } from "../../../asset-packs/wardrobe/imported/shaft";
import { crossings, deform, faces, nearCrossing, nearestIndex, overlap, parts, posed, rayIndex, take, type Point }
  from "../../../tools/ara-wardrobe/geometry-check";

const id="wardrobe.ara-shoes03",shirt="wardrobe.ara-male-casual01-shirt";
const jeans="wardrobe.ara-male-casual01-jeans",shorts="wardrobe.ara-casual02-shorts";
const source=wardrobe;
const shapes=[
  {height:1.60,fat:.06,muscle:.08,femininity:0},
  {height:1.74,fat:.46,muscle:.50,femininity:0},
  {height:1.92,fat:.38,muscle:.99,femininity:0},
  {height:1.48,fat:.06,muscle:.10,femininity:1},
  {height:1.68,fat:.32,muscle:.83,femininity:1},
  {height:1.82,fat:.94,muscle:.15,femininity:1},
] as const;
const base={maturity:0,african:.25,asian:.25,caucasian:.25,hair:"crop"};
const items=(ids:readonly string[],dye?:number)=>ids.map(provider=>({
  provider,values:{texture:"256",...(provider===id&&dye!==undefined?{dye}:{})},
}));

function partsOf(model:GalleryModel){
  const hide=model.meshes.find(m=>m.part===id+"/garment.surface");
  const cloth=model.meshes.find(m=>m.part===id+"/sock.surface");
  if(!hide||!cloth||!hide.skin||!cloth.skin)throw Error("Missing original authored shoe/independent sock");
  return {hide,cloth};
}
function point(m:GalleryMesh,i:number):Point {
  const p=[m.positions[i*3],m.positions[i*3+1],m.positions[i*3+2]] as const;
  if(p[0]===undefined||p[1]===undefined||p[2]===undefined)throw Error("Missing source shoe position");
  return [p[0],p[1],p[2]];
}
function distinct(m:GalleryMesh){return [...new Set(m.indices)];}
function shapeHash(m:GalleryMesh){
  const h=createHash("sha256");
  if(!m.skin||!m.normals)throw Error("Lost cloth binding");
  h.update(m.indices).update(m.skin.indices).update(m.skin.weights).update(m.normals);
  for(const i of distinct(m))h.update(m.positions.subarray(i*3,i*3+3));
  if(m.surfaceMap)h.update(m.surfaceMap.uv);
  return h.digest("hex");
}

/** In-shoe source skin removal is not confused with exposed interference.
 * Require a finite actual triangle crossing near the sample in both
 * directions, limiting extreme contact to a small normalized allowance. */
function auditSkin(body:EquipmentBody,look:GalleryModel,frame?:readonly LocalPose[]){
  const cast=(m:GalleryMesh)=>frame?deform(m,body.model.rig,frame):m;
  const {hide,cloth}=partsOf(look);
  const zones=new Set(["leftFoot","rightFoot","leftShin","rightShin"].flatMap(s=>body.regions[s]??[]));
  const bare=parts(body.model.meshes,zones);
  const exposed=parts(look.meshes.filter(m=>!m.part.startsWith("wardrobe.")),zones);
  expect(faces(bare).length).toBeGreaterThan(150);
  const skin=faces(exposed.map(cast)), outside=faces([cast(hide),cast(cloth)]);
  const span=body.target.stature/1.74, near=.037*span, slack=.007*span;
  const cuts=crossings(outside,skin);
  const key=String(body.target.stature)+"/"+body.level+"/"+(frame?"pose":"bind");
  for(const [front,back,sign] of [[take(skin,140),outside,1],[take(outside,160),skin,-1]] as const) {
    const rays=overlap(front,rayIndex(back),near,slack,sign===1?-1:1);
    const nearest=nearestIndex(back);
    const coherent=rays.findings.flatMap(f=>{
      if(!nearCrossing(cuts,f.at,.013*span))return [];
      const hit=nearest(f.at,f.normal,near);
      if(!hit||hit.signed*sign<=slack||!nearCrossing(cuts,hit.point,.013*span))return [];
      return [hit.signed*sign];
    });
    expect(coherent.length,key+" real sock/shin intersections").toBeLessThanOrEqual(Math.max(2,Math.round(.043*rays.checked)));
    expect(Math.max(0,...coherent),key+" localized visible shoe contact").toBeLessThanOrEqual((frame ? .029 : .019)*span);
  }
}

/** Use the actual worn jeans and ankle/knee frame, not a boot-height guess.
 * A sock point below or beyond the cuff is intentionally allowed to remain
 * original; radial closure is mandatory only where fabric really covers. */
function auditCuff(body:EquipmentBody,look:GalleryModel,plain:GalleryMesh,frame?:readonly LocalPose[]){
  const cast=(m:GalleryMesh)=>frame?deform(m,body.model.rig,frame):m;
  const cuffs=look.meshes.filter(m=>m.part.startsWith(jeans+"/")).map(cast);
  expect(cuffs.length).toBeGreaterThan(0);
  const fitted=cast(partsOf(look).cloth), uncorrected=cast(plain);
  const scale=body.target.stature/1.74;
  for(const side of ["left","right"] as const){
    const names=[side+"Foot",side+"Shin"] as const;
    const rig=body.model.rig;
    const [a,b]=names.map(n=>{
      const j=rig.joints.findIndex(row=>row.id===n);
      return frame?.[j]?.position??body.anchors[n]?.at;
    });
    if(!a||!b)throw Error("Missing exact shoe capsule axes");
    const ids=distinct(plain).filter(i=>(point(plain,i)[0]>0)===(side==="left"));
    const endpoints=ids.map(i=>point(fitted,i));
    expect(Math.min(...endpoints.map(s=>Math.hypot(s[0]-a[0],s[1]-a[1],s[2]-a[2]))))
      .toBeLessThan(.107*scale);
    const before=shaftSections(cuffs,a,b,ids.map(i=>point(uncorrected,i)));
    const corrected=shaftSections(cuffs,a,b,endpoints);
    const both=corrected.flatMap((w,i)=>w&&before[i]?[{
      before:before[i]!.depth,after:w.depth,
    }]:[]);
    if(!both.length)continue;
    const deepest=(values:readonly number[])=>Math.min(0,...values);
    const delta=deepest(both.map(row=>row.after));
    const preceding=deepest(both.map(row=>row.before));
    expect(delta,body.target.stature+"/"+side+" actual jeans overlap below cuff").toBeGreaterThanOrEqual((frame?-.010:-.004)*scale);
    expect(delta).toBeGreaterThanOrEqual(preceding-.002*scale);
  }
}

describe("original modular shoes03 Ara lug-sole pair",()=>{
  for(const [i,shape] of shapes.entries())it("retains its shoe and sock geometry on shape "+i,async()=>{
    let previous="";
    for(const lod of ["near","mid","far"] as const){
      const body=await buildEquipmentBody("human",{...base,...shape,lod});
      const basic=composeOutfit(body,source,items([id]));
      const {hide,cloth}=partsOf(basic);
      expect(hide.indices.length/3).toBe(3624);
      expect(cloth.indices.length/3).toBe(504);
      expect(hide.positions).toBe(cloth.positions);
      expect(hide.skin).toBe(cloth.skin);
      const signature=shapeHash(hide)+shapeHash(cloth);
      if(lod==="near")previous=signature;
      else expect(signature).toBe(previous);
      if(lod!== "near")continue;
      const small=composeOutfit(body,source,items([shirt,shorts,id]));
      const long=composeOutfit(body,source,items([shirt,jeans,id]));
      expect(shapeHash(partsOf(small).hide)+shapeHash(partsOf(small).cloth)).toBe(signature);
      expect(shapeHash(partsOf(long).hide)).toBe(shapeHash(hide));
      const tinted=partsOf(composeOutfit(body,source,items([id],0xa18c3c)));
      expect(shapeHash(tinted.hide)+shapeHash(tinted.cloth)).toBe(signature);
      expect(tinted.hide.surfaceMap?.rgba).not.toEqual(hide.surfaceMap?.rgba);
      const missing=composeOutfit(body,source,items([shirt,shorts]));
      expect(missing.meshes.some(m=>m.part.startsWith(id+"/"))).toBe(false);
      const gait=humanMotion.compile(body.model.rig,{version:1,duration:1,seed:82,tracks:[
        {kind:"gait",id:"walk",speed:.58,cadence:1.65},
      ]});
      const seated=humanMotion.compile(body.model.rig,{version:1,duration:1,seed:82,tracks:[
        {kind:"pose",id:"seat",rotations:{leftThigh:[.77,0,0],rightThigh:[.82,0,0],
          leftShin:[-.72,0,0],rightShin:[-.66,0,0],leftFoot:[.12,0,0]}},
      ]});
      for(const frame of [undefined,posed(body.model.rig,gait.sample(.43)),posed(body.model.rig,seated.sample(.6))]){
        auditSkin(body,small,frame);
        auditCuff(body,long,cloth,frame);
      }
    }
  },22000);
});
