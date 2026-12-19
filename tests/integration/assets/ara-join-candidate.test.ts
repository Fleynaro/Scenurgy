import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { humanMotion } from "@scenurgy/animations-pack";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { applyPose, type GalleryMesh, type LocalPose } from "@scenurgy/asset-sdk";
import { parts, deform, posed } from "../../../tools/ara-wardrobe/geometry-check";
import { auditWaistJoin, uprightWaist } from "../../../tools/ara-wardrobe/join-audit";

const shirt="wardrobe.ara-male-casual01-shirt";
const shorts="wardrobe.ara-casual02-shorts";
const jeans="wardrobe.ara-male-casual01-jeans";
const boot="wardrobe.ara-shoes01";
 // Deliberately reproduce the exact regression while keeping both signed
 // source items installed. This is an independent negative condition, not
 // checked-in copies of the earlier production composer.
 const unguarded=wardrobe.map(provider=>{
   if(provider.id!==shorts)return provider;
   const {occlusionJoin:_, ...old}=provider;
   return old;
 });
const bands = new Set(["abdomen","pelvis","chest","leftThigh","rightThigh"]);
const cases = [
  {id:"slim",height:1.60,fat:.06,muscle:.08,femininity:0},
  {id:"reference",height:1.74,fat:.46,muscle:.50,femininity:0},
  {id:"athlete",height:1.92,fat:.38,muscle:.99,femininity:0},
  {id:"petite",height:1.48,fat:.06,muscle:.10,femininity:1},
  {id:"sports",height:1.68,fat:.32,muscle:.83,femininity:1},
  {id:"full",height:1.82,fat:.94,muscle:.15,femininity:1},
] as const;
const mm=(x:number)=>Number((x*1000).toFixed(2));
const pins=(...providers:string[])=>providers.map(provider=>({provider,values:{texture:"256"}}));
function signature(meshes:readonly GalleryMesh[]){
  const h=createHash("sha256");
  for(const m of meshes) {
    h.update(JSON.stringify([m.part,m.material,m.surfaces,m.color]));
    h.update(m.positions).update(m.indices);
    if(m.normals)h.update(m.normals);
    if(m.skin)h.update(m.skin.indices).update(m.skin.weights);
    if(m.surfaceMap)h.update(m.surfaceMap.uv).update(m.surfaceMap.rgba);
  }
  return h.digest("hex");
}

function cylinder(min:number,max:number,r:number):GalleryMesh {
  const ring=48,positions:number[]=[],indices:number[]=[];
  for(const y of [min,max])for(let i=0;i<ring;i++){
    const a=i*2*Math.PI/ring; positions.push(Math.sin(a)*r,y,Math.cos(a)*r);
  }
  for(let i=0;i<ring;i++){
    const j=(i+1)%ring; indices.push(i,j,j+ring,i,j+ring,i+ring);
  }
  return {part:"synthetic waist",material:"analysis",color:[1,1,1],
    positions:Float32Array.from(positions),indices:Uint16Array.from(indices)};
}

describe("physical evidence for an intended Ara waist join",()=>{
  it("fails on missing body support; shows but exempts intentional open skin",()=>{
    const frame=uprightWaist([0,0,0]);
    const bare=[cylinder(-.16,.26,.12)];
    const data={top:[cylinder(.025,.22,.127)],lower:[cylinder(-.13,-.005,.129)],bare,exposed:bare};
    const normal=auditWaistJoin(data,frame,1.74,"covered");
    expect(normal.samples).toHaveLength(48);
    expect(normal.geometricGap).toBeGreaterThan(.022);
    expect(normal.unsupported).toBe(0);
    expect(normal.visibleDefect).toBe(false);
    const removedBody={...data,exposed:[cylinder(-.16,-.018,.12),cylinder(.038,.26,.12)]};
    const broken=auditWaistJoin(removedBody,frame,1.74,"covered");
    expect(broken.visibleDefect).toBe(true);
    expect(broken.unsupported).toBeGreaterThan(.024);
    expect(broken.arcDegrees).toBe(360);
    expect(auditWaistJoin(removedBody,frame,1.74,"intentionally-open").visibleDefect).toBe(false);
  });
  for(const {id,...shape} of cases) it("keeps the actual waist shell intact on "+id,async()=>{
    for(const lod of ["near","mid","far"] as const){
      const body=await buildEquipmentBody("human",{...shape,african:.25,asian:.25,caucasian:.25,hair:"crop",maturity:0,lod});
      const hip=body.anchors.hips?.at, rig=body.model.rig;
      if(!hip)throw Error("No physical hip support on actual actor");
      const bare=parts(body.model.meshes,bands);
      const recipe=pins(shirt,shorts,boot);
      const ref=composeOutfit(body,unguarded,recipe);
      const result=composeOutfit(body,wardrobe,recipe);
      const skin=(m:{meshes:readonly GalleryMesh[]})=>parts(m.meshes.filter(w=>!w.part.startsWith("wardrobe.")),bands);
      // Extra geometry only inhabits the small source-skin mixed faces. No
      // duplicated body stock or duplicated pixel atlas is introduced.
      const baseSkin=ref.meshes.filter(w=>!w.part.startsWith("wardrobe."));
      const resultSkin=result.meshes.filter(w=>!w.part.startsWith("wardrobe."));
      const appended=resultSkin.filter(m=>!baseSkin.some(o=>o.positions===m.positions));
      expect(appended.reduce((n,m)=>n+m.indices.length/3,0)).toBeLessThanOrEqual(4096);
      expect(appended.every(m=>!m.surfaceMap||baseSkin.some(o=>o.surfaceMap?.rgba===m.surfaceMap?.rgba))).toBe(true);
      const patchVertices=appended.reduce((n,m)=>n+m.positions.length/3,0);
      const cloth=(m:{meshes:readonly GalleryMesh[]},id:string)=>m.meshes.filter(g=>g.part.startsWith(id+"/"));
      const recipeCloth=(m:{meshes:readonly GalleryMesh[]})=>m.meshes.filter(g=>g.part.startsWith("wardrobe."));
      expect(signature(recipeCloth(result)),id+" cloth unchanged").toBe(signature(recipeCloth(ref)));
      for(const stable of [pins(shirt,jeans,boot),pins("wardrobe.ara-toigo-halter-midi",boot),
        pins(shorts,boot)]){
        expect(signature(composeOutfit(body,wardrobe,stable).meshes))
          .toBe(signature(composeOutfit(body,unguarded,stable).meshes));
      }
      const gait=humanMotion.compile(rig,{version:1,duration:1,seed:718,tracks:[
        {kind:"gait",id:"walk",speed:.58,cadence:1.65},
      ]});
      const turn=humanMotion.compile(rig,{version:1,duration:1,seed:718,tracks:[
        {kind:"pose",id:"waist-turn",rotations:{hips:[0,.26,0],leftThigh:[.23,0,.05],
          rightThigh:[-.26,0,-.04],spine:[0,-.20,0],leftForearm:[.26,0,.12]}},
      ]});
      const motions=[undefined,posed(rig,gait.sample(.19)),posed(rig,gait.sample(.47)),posed(rig,turn.sample(.55))];
      for(const [time,motion] of motions.entries()){
        const cast=(m:GalleryMesh)=>motion?deform(m,rig,motion):m;
        const seat=motion?.[rig.joints.findIndex(j=>j.id==="hips")];
        const spun=(v:LocalPose["position"])=>seat?applyPose(v,{position:[0,0,0],rotation:seat.rotation}):v;
        const frame=seat?{origin:seat.position,right:spun([1,0,0]),up:spun([0,1,0]),front:spun([0,0,1])}:uprightWaist(hip);
        const data={bare:bare.map(cast),top:cloth(result,shirt).map(cast),lower:cloth(result,shorts).map(cast)};
        const proof=auditWaistJoin({...data,exposed:skin(result).map(cast)},frame,body.target.stature,"covered");
        const prior=auditWaistJoin({...data,exposed:skin(ref).map(cast)},frame,body.target.stature,"covered");
        const marked=proof.samples.filter(row=>row.angle>=45&&row.angle<=67.5);
        console.log(JSON.stringify({id,lod,time,gap:mm(proof.geometricGap),prior:mm(prior.unsupported),
          corrected:mm(proof.unsupported),patchVertices,arc:proof.arcDegrees,marked:marked.map(m=>mm(m.unsupported))}));
        expect(proof.samples.length,id+"/" + lod + "/"+time).toBeGreaterThanOrEqual(36);
        expect(proof.geometricGap,id+" intact intended cloth cut").toBe(prior.geometricGap);
        expect(proof.visibleDefect,id+" "+lod+" "+time).toBe(false);
        expect(proof.unsupported,id+" max unresolved join").toBeLessThanOrEqual(.005*(body.target.stature/1.74));
        if(id==="reference"&&lod==="near"&&time===0){
          expect(prior.visibleDefect).toBe(true);
          expect(marked).toHaveLength(4);
          expect(marked.every(s=>s.unsupported===0)).toBe(true);
        }
      }
    }
  },35000);
});
