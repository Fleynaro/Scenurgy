import type { AssetConstruction, AttachmentPort, ColliderRecipe, GalleryGeometryQuality, LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { mid, mul, radians, sub } from "../../shared/sheet-metal";
import { starKey } from "../cruiser/identity";
import { eyePort, kind, paint, seatPort, stocks } from "./identity";
import { frame, name, sample, scale, sides, type Cut, type Put } from "./drawing";
import { cockpit } from "./cockpit";
import { engines, hull, undercarriage } from "./hull";
import { bearing } from "./wings";
import { decodeNimbusParameters, type NimbusControls as P } from "./parameters";

/** Three unshared XYZ/normal records and three Uint16 indices bound the
 * worst case at 78 bytes/triangle. All three fit the standard gallery lease. */
export const limits=[46000,20000,8500].map(maxTriangles=>({maxTriangles,maxBytes:78*maxTriangles}));
const deviationMetres = [0, .18, .57] as const;
/** @param p - Validated drawing. @param quality - Observer tessellation only.
 * @returns One stable semantic tree with deferred fabrication, not a mesh per ID. */
export function drawing(p:P,quality?:GalleryGeometryQuality){
  const f=frame(p),n=sample(quality),list:Cut[]=[];
  const put:Put=(name,role,parent,centre,coat,draw,through=2)=>list.push({name,role,parent,centre,coat,draw,through});
  hull(p,f,put);
  for(const d of sides)bearing(p,f,put,d,n);
  engines(p,f,put,n);
  undercarriage(p,f,put);
  cockpit(p,f,put,n);
  return list;
}
/** @param patch - Sparse model controls. @returns Contact and eye coordinates
 * in the very same raw model frame seen by SpaceSim; no recentering. */
export function nimbusAnchors(patch:Partial<P>={}){
  const p=decodeNimbusParameters(patch),f=frame(p),k=scale(p);
  return {seat:mul(f.seat,k),eye:mul(f.eye,k)};
}
const key=(s:string)=>parseLocalId(s,"/nimbus");
type Rotation=LocalPose["rotation"];
/** Quaternion for a roll followed by a pitch. Multiplication order matters
 * on the canted vanes; a roll in room axes would not follow the bearing. */
function turns(a=0,b=0):Rotation {
  const s=Math.sin(a/2),c=Math.cos(a/2),t=Math.sin(b/2),r=Math.cos(b/2);
  return [s*r,-s*t,c*t,c*r];
}
/** @param p - Admitted drawing. @returns Physical proxies, posed attachments,
 * hierarchy and the exact range list at all three optical resolutions.
 * Proxies are deliberately split so the pilot's volume is empty. */
export function nimbusConstruction(p:P):AssetConstruction {
  const list=drawing(p),k=scale(p),f=frame(p),{at}=f;
  const centres=new Map(list.map(x=>[x.name,x.centre]));
  const local=(v:Vec3,parent?:string)=>{
    if(!parent)return mul(v,k);
    const c=centres.get(parent);
    if(!c)throw Error("Unknown Nimbus parent: "+parent);
    return mul(sub(v,c),k);
  };
  const attachments:AttachmentPort[]=[];
  const port=(id:string,part:string,v:Vec3,contract:AttachmentPort["contract"])=>attachments.push({
    id:key(id),part:key(part),contract,version:1,tolerance:.001,required:true,
    pose:{position:local(v,part),rotation:turns()},
  });
  port("seat","pilot.pad",f.seat,seatPort);
  port("eye","pilot.pad",f.eye,eyePort);
  if(p.park===100)port("deck","keel",[0,0,0],starKey("hand.deckMount"));
  const colliders:ColliderRecipe[]=[];
  const box=(part:string,c:Vec3,size:Vec3,rotation=turns())=>colliders.push({
    id:key(part+".box"),part:key(part),response:"solid",
    pose:{position:local(c,part),rotation},shape:{kind:"box",size:mul(size,k)},
  });
  box("nose",at(0,.248,1.69),[.624,.195,2.94]);
  box("keel",at(0,-.336,-1.28),[1.12,.127,2.83]);
  box("tail",at(0,.335,-2.76),[1.26,1.18,1.50]);
  box("canopy",f.open(at(0,.587+p.rise,-1.25)),[.49,.021,.46],turns(0,f.angle));
  for(const d of sides){
    const id=name(d);
    box(id+".cheek",at(d*.657,.07,-1.01),[.28,.605,2.12]);
    box(id+".hub",at(d*(p.beam/2-.32),0,-1.92),[.66,1.12,1.12]);
    for(const e of sides){
      const blade=f.blade(d,e);
      box(blade.id,blade.point(1.24,.36),[.082,2.42*p.span/100,.80*p.chord/100],turns(blade.a,e*d*radians(p.cant)));
    }
  }
  for(const {id,top,toe,a} of f.legs){
    box(id+".leg.shoe",toe,[.22,.09,p.foot],turns(a));
    const [x,y,z]=sub(top,toe),l=Math.hypot(x,y,z);
    box(id+".leg",mid(top,toe),[.116,l,.116],turns(Math.atan2(z,y)));
  }
  return {
    schemaVersion:1,accuracy:"conservative",
    // Inclined wings sweep *behind* the dated flight outline; include
    // that intentional overhang but never change the length control.
    bounds:{min:mul([-2.6,-.002,-5.75],k),max:mul([2.6,f.h+3.74,3.951],k)},
    parts:list.map(o=>({id:key(o.name),type:kind(o.role),...(o.parent?{parent:key(o.parent)}:{}),
      pose:{position:local(o.centre,o.parent),rotation:turns()}})),
    slots:list.map(o=>({id:key(o.name+"."+o.coat),part:key(o.name),appearance:paint(o.coat),
      substance:starKey(stocks[o.coat]),optical:o.coat==="glass"?{kind:"transmissive",transmittance:1-p.opacity/100}:{kind:"opaque"}})),
    attachments,colliders,body:{kind:"kinematic"},supports:[],
    fracture:{kind:"none",reason:starKey("rigidExterior")},
    lods: limits.map((limit, level) => {
      const deviation = deviationMetres[level];
      if (deviation === undefined) throw RangeError("Missing Nimbus LOD deviation");
      return {
        ...limit,
        level,
        deviation: k * deviation,
        ports: attachments.map((a) => a.id),
        exactParts: list.filter((o) => o.through >= level).map((o) => key(o.name)),
      };
    }),
  };
}
