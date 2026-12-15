import type { AssetBounds, AssetConstruction, AttachmentPort, ColliderRecipe, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
import { kind, paint, ports, substances } from "../lambda/identity";
import type { Controls } from "./contract";
import { anchors, station } from "./rig";
import { rig, shape } from "./geometry";
import { directory } from "./stock";

/** Includes extended tips at every intermediate fold fraction and at the largest scale. */
export const bounds: AssetBounds = { min:[-32,-24,-14],max:[32,32,17] };
export const limits = [0,1,2].map(level=>{
  const active = directory.filter(row=>row[3]>=level);
  return {
    maxTriangles:active.reduce((count,row)=>count+row[6]/3,0),
    maxBytes:active.reduce((count,row)=>count+row[5]*24+row[6]*2,0),
  };
});
const id = (v:string) => parseLocalId(v,"");
const flat = (position: Vec3):LocalPose => ({position,rotation:[0,0,0,1]});

/** @param p - Measured dimensions. @returns Local anti-tunnelling proxies for the moving
 * parts; not a replacement for the indexed selection surface or its fracture recipe. */
function contacts(p:Controls) {
  const boxes:ColliderRecipe[]=[];
  const k=p.scale/100;
  const box = (part:string,label:string, centre:Vec3,size:Vec3,roll=0)=>{
    boxes.push({id:id(part+"."+label),part:id(part),response:"solid",
      shape:{kind:"box",size:[size[0]*k,size[1]*k,size[2]*k]},
      pose:{position:station(p,centre),rotation:[0,0,Math.sin(roll/2),Math.cos(roll/2)]}});
  };
  box("body","aft",[0,1.1,-2.36],[8.6,4.4,10.48]);
  box("bow","nose",[0,1.36,8.48],[4.4,2.1,8.2]);
  box("dorsal","spar",[0,4.15+6.46*p.fin/100,-2.77],[0.68,12.92*p.fin/100,6.8]);
  for(const s of [-1,1]) {
    const prefix=s<0?"port":"starboard";
    // Each proxy lives in the same flight frame as its semantic part. Its
    // initial deployment is already encoded by that part's rigid transform.
    for(const i of [0,1,2]) {
      const centre:Vec3=[s*(6.78+2.42*i),-3.23-4.19*i,-1.69];
      const [moved] = shape(p,s<0?8:3,centre,[1,0,0]);
      const origin=station(p,[0,0,0]);
      box(prefix+".wing","span"+String(i),
        [moved[0]/k,(moved[1]-origin[1])/k,moved[2]/k],
        [0.46,4.72*p.span/100,7.63-i*1.72],s*Math.PI/6);
    }
    box(prefix+".foot","pad",[s*4.9,-0.196,-2.025],[1.45,0.64,1.86],s*22.62*Math.PI/180);
  }
  box("ramp","deck",[0,0.1282,3.47],[2.23,0.18,3.59]);
  box("apron","deck",[0,0.1282,4.888],[2.18,0.13,3.095]);
  return boxes;
}

/** @param p - Fully admitted recipe. @returns Exact surface addresses and flight-frame ports. */
export function construction(p:Controls):AssetConstruction {
  const {transform}=rig(p);
  const a=anchors(p);
  const port=(key:keyof typeof a,part:string): AttachmentPort=>({
    id:id(key), part:id(part), contract:ports[key], pose:flat(a[key]),
    version:1,tolerance:0.002,required:true,
  });
  const attachments=[port("left","port.hub"),port("right","starboard.hub"),
    port("seat","pilot"),port("eye","pilot"),port("copilot","copilot"),port("threshold","body")];
  return {
    schemaVersion:1,accuracy:"conservative",bounds,
    parts: directory.map(([part,role,,,group])=>({
      id:id(part),type:kind(role),...(part==="body"?{}:{parent:id("body")}),pose:transform(group),
    })),
    slots: directory.map(([part,,finish])=>({
      id:id(part+"."+finish),part:id(part),appearance:paint(finish),substance:starKey(substances[finish]),
      optical: finish==="glass"?{kind:"transmissive",transmittance:1-p.opacity/100}:{kind:"opaque"},
    })),
    attachments,body:{kind:"kinematic"},supports:[],colliders:contacts(p),
    fracture:{kind:"none",reason:starKey("rigidExterior")},
    lods:limits.map((limit,level)=>({
      ...limit,level,deviation:level===0?0:level===1?0.68:3.3,ports:attachments.map(({id})=>id),
      exactParts:directory.filter(row=>row[3]>=level).map(([part])=>id(part)),
    })),
  };
}
