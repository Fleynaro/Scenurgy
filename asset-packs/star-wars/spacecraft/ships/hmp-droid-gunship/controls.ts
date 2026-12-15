import type { AssetConstruction, GalleryModel, GalleryMotionParent } from "@scenurgy/asset-sdk";
import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import { galleryArticulation } from "../../shared/articulation";
import { cross, front, mul, radians, up } from "../../shared/sheet-metal";
import { dimensions, signs, side, unit, wing } from "./drawing";
import { details } from "./fittings";
import { paint } from "./identity";
import type { HmpControls as P } from "./parameters";

export const driveRating = 2.65, eyeRating = 2.31;
/** @param p - Admitted neutral pose. @param survey - Exact owner/slot tree.
 * @param model - Unpartitioned draw. @returns Gallery-only pose and emission
 * overlay. Each owner has exactly one local pose. Rigid parents carry an
 * already animated child without stealing its slider or its semantic hit. */
export function controls(p: P,survey: AssetConstruction,model: GalleryModel): GalleryModel {
  const {metric} = dimensions(p);
  const visible = new Set(model.meshes.flatMap(m=>m.surfaces?.map(s=>s.part)??[m.part]));
  const motionParents: GalleryMotionParent[] = [], joints: GalleryJoint[] = [];
  joints.push({
    id:"spread",label:"Outrigger spread",initial:p.deflection/74,durationTicks:62,
    endpointLabels:["Hanging","Extended"],fixed:signs.map(d=>side(d)+".outer"),
    motions:signs.map(d=>({
      kind:"hinge",root:side(d)+".leaf",pivot:metric(wing(d,p).pivot),axis:front,radians:radians(74*d),
    })),
  });
  for(const {name,label,root,base,runs,axis} of details(p)) {
    const path = [name], pivot = metric(root), cap = name+".cap";
    const rods = runs.map((_,i)=>name+".lamp"+String(i));
    const tip = unit(metric(axis));
    if (base.endsWith(".leaf")) motionParents.push({part:name,parent:base});
    motionParents.push({part:cap,parent:name});
    for(const id of rods) {
      for(const part of [id,id+".trim",id+".tip"]) if (visible.has(part)) motionParents.push({part,parent:cap});
    }
    joints.push(
      {
        id:"yaw",label:label+" · turn",path,initial:0.5,durationTicks:54,
        endpointLabels:["Left","Right"],fixed:[cap],
        motions:[{root:name,kind:"hinge",pivot,axis:up,radians:radians(66)}],
      },{
        id:"pitch",label:label+" · lift",path,initial:0.5,durationTicks:32,
        endpointLabels:["Lower","Raise"],fixed:rods,
        motions:[{root:cap,kind:"hinge",pivot,axis:cross(tip,up),radians:radians(36)}],
      },{
        id:"stroke",label:label+" · pulse",path,initial:0,durationTicks:10,pulse:true,
        motions:rods.map(part=>({kind:"translate",root:part,delta:mul(metric(axis),-0.078)})),
      },
    );
  }
  const pose = galleryArticulation(joints);
  pose.capture(survey);
  return {
    ...pose.publish(model),motionParents,
    emissionControls:[
      {kind:"emission",id:"power",path:["engines"],label:"Engine power",initial:p.driveLight/100,
        durationTicks:32,coldReflectance:0.046,parts:signs.map(d=>side(d)+".drive.light"),
        ratings:[{material:paint("glow"),emission:driveRating,rgb:p.core}]},
      {kind:"emission",id:"eyes",path:["services"],label:"Optical slits",initial:p.beacon/100,
        durationTicks:18,coldReflectance:0.03,parts:signs.map(d=>side(d)+".eye"),
        ratings:[{material:paint("eye"),emission:eyeRating,rgb:p.iris}]},
    ],
  };
}
