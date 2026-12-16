import { expect,it } from "vitest";
import { composePoses,type AssetRig,type GalleryModel,type LocalPose } from "@scenurgy/asset-sdk";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { slerp } from "@scenurgy/animations-pack/kinematics";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { crossings,deform,faces,nearCrossing,nearestIndex,parts,type Point } from "../../../tools/ara-wardrobe/geometry-check";

const dress="wardrobe.ara-toigo-halter-midi",boots="wardrobe.ara-shoes01";
const figures=[
  {height:1.60,fat:.06,muscle:.08,femininity:0},
  {height:1.82,fat:.94,muscle:.15,femininity:1},
  {height:1.92,fat:.38,muscle:.99,femininity:0},
] as const;

/** Reproduce the paused gallery at the SAME fractional cycle, including the
 * arm relaxation and shoulder translations. Reject nonuniform tracks here
 * rather than silently replacing the documented idle with a rest pose. */
function paused(rig:AssetRig,phase:number){
  const clip=rig.clips.find(c=>c.id==="idle");
  if(!clip)throw Error("Missing clothing comparison clip");
  const out:LocalPose[]=[];
  for(const [index,joint] of rig.joints.entries()){
    const track=clip.tracks.find(t=>t.joint===index),prev=rig.joints[joint.parent]?.at;
    const pos:[number,number,number]=[...joint.at];
    if(prev)for(const axis of [0,1,2] as const)pos[axis]-=prev[axis];
    let rotation:LocalPose["rotation"]=[0,0,0,1];
    if(track){
      if(track.rotationTimes||track.translationTimes)throw Error("Nonuniform idle");
      const {rotations:r,translations:t}=track;
      const at=phase*(r.length/4-1),i=Math.floor(at);
      const q=(j:number):LocalPose["rotation"]=>[r[j]??NaN,r[j+1]??NaN,r[j+2]??NaN,r[j+3]??NaN];
      rotation=slerp(q(4*i),q(4*i+4),at-i);
      if(t){
        const u=phase*(t.length/3-1),j=Math.floor(u);
        for(const a of [0,1,2] as const)pos[a]+=(t[j*3+a]??NaN)*(1-(u-j))+(t[j*3+a+3]??NaN)*(u-j);
      }
    }
    const local={position:pos,rotation},parent=out[joint.parent];
    const pose=parent?composePoses(parent,local):local;
    if(![...pose.position,...pose.rotation].every(Number.isFinite))throw Error("Invalid idle reconstruction");
    out.push(pose);
  }
  return out;
}

type Face=ReturnType<typeof faces>[number];
/** A fabric test must not confuse a legitimate open neckline with a nearby
 * parallel layer. Only retain signed inward witnesses on corresponding skin
 * triangles with a finite local crossing at BOTH ends of the measurement.
 * Sample original corners as well as centroids: a narrow strap can be only
 * two polygons wide, so a torso-wide random sample may never see it. */
function evidence(garment:readonly {face:Face;id:number}[],skin:readonly Face[],scale:number){
  const cuts=crossings(garment.map(row=>row.face),skin);
  const local=nearestIndex(skin);
  const witnesses:{id:number;mm:number;at:Point;onSkin:Point;normal:Point}[]=[];
  let mapped=0;
  for(const {face,id} of garment){
    for(const p of [face.center,face.a,face.b,face.c]){
      const hit=local(p,face.n,.025*scale);
      if(!hit)continue;
      mapped++;
      if(hit.signed>=0||!nearCrossing(cuts,p,.022*scale)||!nearCrossing(cuts,hit.point,.022*scale))continue;
      witnesses.push({id,mm:-hit.signed*1000,at:p,onSkin:hit.point,normal:face.n});
    }
  }
  witnesses.sort((a,b)=>b.mm-a.mm);
  return {mapped,cuts:cuts.length,negative:witnesses.length,deepest:witnesses[0]??null};
}

for(const shape of figures)it("keeps both dress straps, armholes and shins clear at idle: "+String(shape.height),async()=>{
  const body=await buildEquipmentBody("human",{...shape,lod:"near",hair:"crop",maturity:0,african:.25,asian:.25,caucasian:.25});
  const model=composeOutfit(body,wardrobe,[dress,boots].map(provider=>({provider})));
  expect(model.facts?.Equipped).toBe(2);
  const alerts:string[]=[];
  const rig=body.model.rig;
  for(const mode of ["bind","idle"] as const){
  const frame=mode==="idle"?paused(rig,.24):rig.joints.map((j):LocalPose=>({position:j.at,rotation:[0,0,0,1]}));
  const cast=(m:GalleryModel)=>m.meshes.map(mesh=>deform(mesh,rig,frame));
  const fitted=cast(model),neutral=cast(body.model);
  const cloth=faces(fitted.filter(m=>m.part.startsWith(dress+"/")));
  expect(cloth.length).toBe(5184);
  const scale=shape.height/1.74;
  const bottom=Math.min(...cloth.map(f=>f.lo[1]));
  for(const side of ["left","right"] as const){
    const sign=side==="left"?1:-1;
    const shoulder=frame[rig.joints.findIndex(j=>j.id===side+"UpperArm")]?.position;
    if(!shoulder)throw Error("Missing dress shoulder");
    for(const region of ["strap","underarm","hem"] as const){
      const zones=region==="hem"?[side+"Shin",side+"Thigh"]:["neck","chest",side+"UpperArm",side+"Forearm"];
      const owners=new Set(zones.flatMap(key=>body.regions[key]??[]));
      const exposed=faces(parts(fitted,owners)),bare=faces(parts(neutral,owners));
      expect(exposed.length,region+" requires real visible skin").toBeGreaterThan(0);
      expect(exposed.length).toBeLessThanOrEqual(bare.length);
      const group=cloth.map((face,id)=>({face,id})).filter(({face})=>{
        const [x,y]=face.center;
        if(x*sign<0)return false;
        if(region==="hem")return y<=bottom+.10*scale;
        const drop=(shoulder[1]-y)/scale;
        if(region==="strap")return drop<.047;
        return drop>=.047&&drop<.197&&Math.abs(x)>.072*scale;
      });
      expect(group.length,side+" "+region+" fabric").toBeGreaterThan(3);
      const active=evidence(group,exposed,scale),raw=evidence(group,bare,scale);
      expect(raw.mapped,side+" "+region+" has no source correspondence").toBeGreaterThan(0);
      // Same one-millimetre nominal numerical tolerance on all six regions.
      // No pass by removing exposed skin or changing dress topology.
      const limit=scale;
      console.log("DRESS",JSON.stringify({mode,height:shape.height,side,region,count:group.length,limit,active,raw}));
      if((active.deepest?.mm??0)>limit)alerts.push(mode+" "+side+" "+region+" "+String(active.deepest?.mm));
    }
  }
  }
  expect(alerts).toEqual([]);
},25000);
