import type { AssetConstruction, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { mul, sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { drawing } from "./model";
import { kind, paint, substances } from "./identity";
import type { HammerControls } from "./parameters";

export const limits=[20000,10500,5100].map(maxTriangles=>({maxTriangles,maxBytes:78*maxTriangles}));
const key=(name:string)=>parseLocalId(name,"/hammer");
const aligned:LocalPose["rotation"]=[0,0,0,1];
/** @param p - Complete procedure controls. @returns Physical proxies excluding the recessed viewport gap. */
export function hammerConstruction(p:HammerControls):AssetConstruction{
  const list=drawing(p),scale=p.length/116;
  const centres=new Map(list.map(({name,centre})=>[name,centre]));
  const local=(v:Vec3,parent?:string)=>{
    if(!parent)return mul(v,scale);
    const q=centres.get(parent);if(!q)throw Error("Missing Hammerhead owner: "+parent);
    return mul(sub(v,q),scale);
  };
  const cores:readonly (readonly [string,Vec3,Vec3])[]=[
    ["spar",[0,0,-6],[p.bodyBeam*1.22,p.bodyBeam*1.22,59]],
    ["bow",[0,0,35],[15.1,15.5*p.jaw,10]],
    ["port.jaw",[-(p.jawGap+2.3),2.7*p.jaw,47.2],[3.48,20*p.jaw,13]],
    ["starboard.jaw",[(p.jawGap+2.3),2.7*p.jaw,47.2],[3.48,20*p.jaw,13]],
    ["drive.0",[-p.truss,-3.1,-45],[1.5*p.radius,1.50*p.radius,22]],
    ["drive.1",[0,7.2,-45],[1.64*p.radius,1.64*p.radius,22]],
    ["drive.2",[p.truss,-3.1,-45],[1.5*p.radius,1.50*p.radius,22]],
  ];
  const colliders=cores.map(([owner,centre,size]):ColliderRecipe=>({id:key(owner+".collision"),part:key(owner),response:"solid",pose:{position:local(centre,owner),rotation:aligned},shape:{kind:"box",size:mul(size,scale)}}));
  return {
    schemaVersion:1,accuracy:"conservative",bounds:{min:mul([-25,-26,-58.01],scale),max:mul([25,30,58.01],scale)},
    parts:list.map(o=>({id:key(o.name),type:kind(o.role),...(o.parent?{parent:key(o.parent)}:{}),pose:{position:local(o.centre,o.parent),rotation:aligned}})),
    slots:list.map(o=>({id:key(o.name+"."+o.coat),part:key(o.name),appearance:paint(o.coat),substance:starKey(substances[o.coat]),optical:{kind:"opaque"}})),
    attachments:[],colliders,body:{kind:"kinematic"},supports:[],fracture:{kind:"none",reason:starKey("rigidExterior")},
    lods:limits.map((lim,level)=>({...lim,level,deviation:([0,0.28,0.91][level]??0.91)*scale,exactParts:list.filter(part=>part.through>=level).map(part=>key(part.name)),ports:[]})),
  };
}
