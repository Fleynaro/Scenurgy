import type {AssetRig, JointTrack} from "@scenurgy/asset-sdk";
import type {Measurements} from "./parameters";
import {read} from "./atlas";

/** @param p - Morph-resolved anatomy. @param rig - Signed Scenurgy palette.
 * Keep the actual Idle breath, gaze and shoulder animation. Its retained
 * edition assumed relaxed arms at bind; an Ara construction pose instead
 * has ~40-degree arm abduction. Lower arms against the *measured* humerus
 * and ulna lines, so elbow clearance does not vanish on a larger torso.
 * This changes only playback. The neutral fit chart, IK and other clips
 * continue to use exactly their original registered bone coordinates. */
export function standing(p:Measurements,rig:AssetRig):AssetRig {
 const arms:JointTrack[]=[];
 const joint=(name:string)=>{
   const i=rig.joints.findIndex(j=>j.id===name);
   if(i<0)throw Error("Missing arm channel "+name);
   return i;
 };
 const rest=(a:number,b:number,side:number)=>{
   const from=read(rig.joints,a).at,to=read(rig.joints,b).at;
   return Math.atan2(side*(to[0]-from[0]),from[1]-to[1]);
 };
 const hold=(index:number,yaw:number,bend:number)=>{
   const s=Math.sin(yaw/2),c=Math.cos(yaw/2),a=Math.sin(bend/2),b=Math.cos(bend/2);
   const rotation=[a*c,a*s,b*s,b*c];
   arms.push({joint:index,rotations:new Float32Array([...rotation,...rotation])});
 };
 for(const [name,side] of [["left",1],["right",-1]] as const){
   const arm=joint(name+"UpperArm"),elbow=joint(name+"Forearm"),wrist=joint(name+"Hand");
   const slope=0.21+0.105*p.fat+0.065*p.muscle;
   const delta=slope-rest(arm,elbow,side);
   hold(arm,side*delta,0.06);
   hold(elbow,side*(0.05-rest(elbow,wrist,side)-delta),-0.17);
 }
 return {...rig,clips:rig.clips.map(c=>c.id==="idle"?{...c,tracks:[...c.tracks,...arms]}:c)};
}
