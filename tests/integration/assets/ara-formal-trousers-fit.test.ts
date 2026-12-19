import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe, { outfits } from "@scenurgy/wardrobe-pack/wearables";
import { prepareSeatedHandContact } from "../../../apps/client/gallery/motion/seat-support";
import { crossings, deform, faces, nearestIndex, posed, type Point } from "../../../tools/ara-wardrobe/geometry-check";

const matrix: {
  base: Record<string, number | string>;
  figures: { id:string; height:number; fat:number; muscle:number; femininity:number }[];
  sheets: {id:string; source:string; quads:number; ids:string[]}[];
} = JSON.parse(readFileSync("tools/ara-wardrobe/review-matrix.json","utf8"));
const providerId = (name:string) => "wardrobe.ara-"+name;
const jeans = providerId("male-casual01-jeans"), boots = providerId("shoes01");
const equip = (provider:string) => ({provider,values:{texture:"256"}});
type Face = ReturnType<typeof faces>[number];
/** Only a finite crossing plus a local, similarly oriented closest surface
 * can establish penetration. A far-side ray out of an open hem cannot.
 * Both directions are tested with the same distance caps and sign convention. */
function contact(upper: Face[], other: Face[], scale:number) {
  const points=crossings(upper, other);
  if (!points.length) return {crossings:0,mm:0};
  const r=.015*scale;
  const bins = new Map<number, Point[]>();
  for (const point of points) {
    const key=Math.floor(point[0]/r);
    let bucket=bins.get(key);
    if (!bucket) {bucket=[]; bins.set(key,bucket);}
    bucket.push(point);
  }
  const nearby = (p:Point) => {
    const key=Math.floor(p[0]/r);
    for (let i=key-1;i<=key+1;i++) {
      for (const q of bins.get(i) ?? []) {
        if ((q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2 < r*r) return true;
      }
    }
    return false;
  };
  let mm=0, worst: Point | undefined, expected:Point|undefined,direction=0;
  function signed(input:Face[], target: Face[], sign:number) {
    const closest=nearestIndex(target);
    for (const f of input) for (const p of [f.a,f.b,f.c,f.center]) {
      if (!nearby(p)) continue;
      const q=closest(p,f.n,.023*scale);
      if (!q || !nearby(q.point)) continue;
      if (sign*q.signed*1000>mm) { mm=sign*q.signed*1000; worst=p;direction=sign;expected=q.point; }
    }
  }
  signed(upper,other,-1);
  signed(other,upper,1);
  return { crossings:points.length,mm,worst,direction,expected };
}

import { Quaternion } from "@babylonjs/core/Maths/math.vector.js";
import { composePoses, type AssetRig, type LocalPose } from "@scenurgy/asset-sdk";
/** Exact Babylon track inputs for the clip seen in Models. The stored Pose
 * helper is for compiled MotionSolver frames, not for local clip keys. */
function nativeClip(rig: AssetRig, name: string, phase:number):LocalPose[]{
  const clip=rig.clips.find(row=>row.id===name);
  if(!clip)throw Error("Displayed rig lacks "+name);
  const t=clip.duration*phase;
  const data=new Map(clip.tracks.map(track=>[track.joint,track] as const));
  const out:LocalPose[]=[];
  const sample=(src:Float32Array,stride:number,time:Float32Array|undefined)=>{
    const n=src.length/stride;
    if(n<2)throw Error("Incomplete native clip track");
    const when=(i:number)=>i===n-1?clip.duration:(time?.[i]??(clip.duration*i/(n-1)));
    let hi=1;
    while(hi<n-1&&t>when(hi))hi++;
    const lo=hi-1,m=Math.max(0,Math.min(1,(t-when(lo))/(when(hi)-when(lo))));
    return {lo,hi,m,val:(i:number,k:number)=>src[stride*i+k]??NaN};
  };
  for(const [i,joint] of rig.joints.entries()){
    const q=data.get(i),parent=rig.joints[joint.parent],up=out[joint.parent];
    const bind:Point=[0,1,2].map(k=>(joint.at[k]??NaN)-(parent?.at[k]??0)) as unknown as Point;
    let position=bind,rotation:LocalPose["rotation"]=[0,0,0,1];
    if(q){
      const turn=sample(q.rotations,4,q.rotationTimes);
      const quat=(n:number)=>new Quaternion(turn.val(n,0),turn.val(n,1),turn.val(n,2),turn.val(n,3));
      const r=Quaternion.Slerp(quat(turn.lo),quat(turn.hi),turn.m);
      rotation=[r.x,r.y,r.z,r.w];
      if(q.translations){
        const offsets=sample(q.translations,3,q.translationTimes);
        position=[0,1,2].map(k=>(bind[k]??NaN)+offsets.val(offsets.lo,k)*(1-offsets.m)+offsets.val(offsets.hi,k)*offsets.m) as unknown as Point;
      }
    }
    out.push(up?composePoses(up,{position,rotation}):{position,rotation});
  }
  return out;
}


import { auditWaistJoin, uprightWaist } from "../../../tools/ara-wardrobe/join-audit";
import { rotateVector } from "@scenurgy/asset-sdk";

const trousers=providerId("toigo-formal-trousers"),shirt=providerId("male-casual01-shirt"),
  lowShoe=providerId("shoes02"),shorts=providerId("casual02-shorts");
it("admits one original, independent formal lower; no new upper or cloned size geometry",()=>{
  const path="asset-packs/wardrobe/imported/formal-bottoms/generated/";
  const receipt=JSON.parse(readFileSync(path+"lower-bottoms-provenance.json","utf8"));
  const entry=receipt.entries[0];
  expect(receipt.entries).toHaveLength(1);
  expect(entry).toMatchObject({id:"toigo-formal-trousers",quads:1672,mask:1310,
    roles:{waistCorners:44,ankleCorners:[24,24],upperOmittedQuads:3359},textureCopied:false});
  expect(createHash("sha256").update(readFileSync(path+"toigo-formal-trousers.ts")).digest("hex")).toBe(entry.moduleSha256);
  expect(outfits.some(o=>o.providers.join() === [shirt,trousers,lowShoe].join())).toBe(true);
  expect(wardrobe.filter(w=>[trousers,shirt,lowShoe,boots].includes(w.id))).toHaveLength(4);
  expect(wardrobe.some(w=>[providerId("double-breasted"),providerId("open-casual-layer")].includes(w.id))).toBe(false);
});
for(const {id,...figure} of matrix.figures.filter(f=>["athlete","full"].includes(f.id))) it("checks seated trouser fit and true waist / shoe contact: "+id,async()=>{
  const body=await buildEquipmentBody("human",{...matrix.base,...figure,lod:"near"});
  const r=body.target.stature/1.74,rig=body.model.rig;
  for(const other of [jeans,shorts])expect(()=>composeOutfit(body,wardrobe,[trousers,other].map(equip))).toThrow();
  // Registering Shoes02's signed support MUST NOT enrol existing workwear.
  if(id==="athlete"){
    const old=wardrobe.map(w=>{
      if(w.id!==lowShoe)return w;
      const {rigidSupport:ignored,rigidSupportForTag:role,...stable}=w;
      return stable;
    });
    for(const pins of [[providerId("work-bib"),lowShoe],[shirt,jeans,lowShoe],[lowShoe]]){
      const look=pins.map(equip);
      const before=composeOutfit(body,old,look),after=composeOutfit(body,wardrobe,look);
      const fingerprint=(m:GalleryMesh)=>createHash("sha256").update(m.indices).update(m.positions)
        .update(m.skin?.weights??new Float32Array()).update(m.surfaceMap?.rgba??new Uint8Array()).digest("hex");
      expect(after.meshes.map(fingerprint)).toEqual(before.meshes.map(fingerprint));
    }
  }
  const seat=humanMotion.presets.find(preset=>preset.id==="seat");
  if(!seat) throw Error("Missing actual installed Take a seat motion");
  const program=humanMotion.compile(rig,seat.request);
  const uncorrected=posed(rig,program.sample(2.73));
  const hip=rig.joints.findIndex(j=>j.id==="hips"),held=uncorrected[hip];
  const stand=rig.joints[hip]?.at;
  if(!held||!stand)throw Error("No seated pelvis");
  expect(stand[1]-held.position[1]).toBeGreaterThan(.23*r);
  const walked=nativeClip(rig,"walk",.25);
  const hash=(p:NodeJS.ArrayBufferView)=>createHash("sha256").update(p).digest("hex");
  function matching(m:GalleryMesh){return [hash(m.indices),hash(m.positions),hash(m.skin!.weights)].join(":");}
  let known:GalleryMesh|undefined;
  for(const shoe of [lowShoe,boots]){
    const look=composeOutfit(body,wardrobe,[shirt,trousers,shoe].map(equip));
    const adapt=prepareSeatedHandContact(seat.request,rig,look.meshes);
    if(!adapt)throw Error("Seated preview has no indexed contact support");
    const solved=adapt(program,2.73),sat=posed(rig,solved);
    expect(sat[hip]).toEqual(held);
    const observed=solved.props.find(p=>p.id==="seat-left-thigh-surface")?.at[1];
    expect(observed).toBeLessThan(.758);
    expect(observed).toBeGreaterThan(.675);
    console.log("FORMAL-SEATED-WRIST",JSON.stringify({id,shoe,observed}));
    const legs=look.meshes.find(m=>m.part.startsWith(trousers+"/"));
    const bare=body.model.meshes.filter(m=>m.skin), exposed=look.meshes.filter(m=>m.skin&&!m.part.startsWith("wardrobe."));
    const foot=look.meshes.filter(m=>m.part.startsWith(shoe+"/")),top=look.meshes.filter(m=>m.part.startsWith(shirt+"/"));
    if(!legs||!legs.skin||!foot.length||top.length!==1)throw Error("Incomplete installed outfit");
    expect(legs.indices.length).toBe(1672*6);
    if(known){
      expect(known.indices).toHaveLength(legs.indices.length);
      const la=body.anchors.leftFoot?.at,ra=body.anchors.rightFoot?.at;
      if(!la||!ra)throw Error("Missing bottom contact frame");
      for(const [i,k] of legs.indices.entries()){
        const b=known.indices[i]??-1;
        const a0=known.positions.subarray(3*b,3*b+3),b0=legs.positions.subarray(3*k,3*k+3);
        const move=Math.hypot(...[0,1,2].map(n=>(a0[n]??NaN)-(b0[n]??NaN)));
        if(move>1e-6){
          expect(a0[1]).toBeLessThan(Math.max(la[1],ra[1])+.155*r);
          expect(move).toBeLessThan(.068*r);
        }
      }
    }
    else{
      known=legs;
      const dye=composeOutfit(body,wardrobe,[equip(shirt),{provider:trousers,
        values:{texture:"256",dye:0xa04d32}},equip(shoe)]).meshes.find(m=>m.part===legs.part);
      if(!dye?.surfaceMap||!legs.surfaceMap)throw Error("Missing procedural woven dye");
      expect(matching(dye)).toBe(matching(legs));
      expect(hash(dye.surfaceMap.rgba)).not.toBe(hash(legs.surfaceMap.rgba));
    }
    for(const [name,frame] of [["bind",null],["walk",walked],["seated",sat]] as const){
      const skin=(m:GalleryMesh)=>frame?deform(m,rig,frame):m;
      const tested=faces([skin(legs)]), garment=top.map(skin),sock=foot.filter(p=>p.part.endsWith("/sock.surface")),hard=foot.filter(p=>p.part.endsWith("/garment.surface"));
      expect(hard).toHaveLength(1);
      const origin=frame?.[hip];
      const waist=origin?{
        origin:origin.position,right:rotateVector([1,0,0],origin.rotation),
        up:rotateVector([0,1,0],origin.rotation),front:rotateVector([0,0,1],origin.rotation),
      }:uprightWaist(stand);
      const join=auditWaistJoin({top:garment,lower:[skin(legs)],bare:bare.map(skin),exposed:exposed.map(skin)},
        waist,body.target.stature,"covered");
      const copy={id,name,shoe,samples:join.samples.length,arc:join.arcDegrees,
        unsupported:join.unsupported,defect:join.visibleDefect,gap:join.geometricGap};
      console.log("FORMAL-JOIN",JSON.stringify(copy));
      expect.soft(copy.samples).toBeGreaterThanOrEqual(44);
      expect.soft(copy.defect,JSON.stringify(copy)).toBe(false);
      const witness=(others:GalleryMesh[],region:string)=>{
        const result={id,name,shoe,region,...contact(tested,faces(others.map(skin)),r)},limit=(name==="bind"?3:5)*r;
        console.log("FORMAL-TROUSERS",JSON.stringify(result));
        expect.soft(result.mm,JSON.stringify(result)).toBeLessThanOrEqual(limit);
      };
      witness(exposed,"exposed-leg");witness(hard,"shoe-upper");if(sock.length)witness(sock,"sock-piece");
    }
  }
},30000);

it("fits the same original stocking across six builds and body LODs, not duplicates",async()=>{
  for(const {id,...figure} of matrix.figures){
    let near:string|undefined;
    for(const lod of ["near","mid","far"]){
      const body=await buildEquipmentBody("human",{...matrix.base,...figure,lod});
      const view=composeOutfit(body,wardrobe,[shirt,trousers,lowShoe].map(equip));
      const m=view.meshes.find(p=>p.part.startsWith(trousers+"/"));
      if(!m?.skin||!m.surfaceMap)throw Error("Missing formal source representation "+id+"/"+lod);
      expect(m.indices.length).toBe(1672*6);
      const h=createHash("sha256").update(m.indices).update(m.positions).update(m.skin.weights)
        .update(m.surfaceMap.uv).digest("hex");
      if(lod==="near")near=h;else expect(h,"formal fit representation "+id+"/"+lod).toBe(near);
    }
  }
},21000);
