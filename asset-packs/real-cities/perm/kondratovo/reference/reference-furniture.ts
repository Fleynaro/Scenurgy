import { Survey,type LOD,type XZ } from "../../../construction/observed-model";
import { roadSign } from "../../../signs/public-street-signs";
import {lamp,rail} from "../chunks/15-21490-9903/street-furniture";
import {originalCapture as c} from "./original-camera";

/** Back-project a marked *public street furniture* ground contact through A's registered
 * rectilinear lens onto the estimated flat street datum. Rectified coordinates are
 * those of the 1545x941 user reference. This is explicitly an estimated pose from an
 * individual image, not survey-grade triangulation or an archived point. */
export function photographGround(u:number,v:number):XZ {
 const a=c.heading*Math.PI/180,t=c.pitch*Math.PI/180;
 const du=(u-c.cx)/c.fx,dv=(v-c.cy)/c.fx;
 const ce=Math.cos(t),si=Math.sin(t),cf=Math.cos(a),sf=Math.sin(a);
 const dx=sf*ce+du*cf+dv*sf*si,dy=si-dv*ce,dz=cf*ce-du*sf+dv*cf*si;
 if(dy>-.025)throw Error("Road-side observation has no stable ground intersection");
 return [dx*(-c.cameraHeight/dy),dz*(-c.cameraHeight/dy)];
}
export const referenceObjects={
  nearCrossing:photographGround(47,846),pairedSigns:photographGround(380,687),streetlight:photographGround(472,654),
  curbRailFar:photographGround(1092,714),curbRailNear:photographGround(1512,790)
} as const;
/** Reuse the real-cities sign and lamp builders. This short pedestrian rail follows
 * the rounded PUBLIC roadside planting island, not the boundary of any institution.
 * Ids begin with referenceA; no additional authoritative tile or parking poses. */
export function referenceFurniture(lod:LOD) {
 const d=new Survey(lod),p=referenceObjects;
 roadSign(d,"referenceA.nearCrossing","crossing",...p.nearCrossing,5,true,2.82);
 roadSign(d,"referenceA.highNoStopping","no-stopping",...p.pairedSigns,7,true,5.10);
 roadSign(d,"referenceA.lowCrossing","crossing",...p.pairedSigns,7,false,2.31);
 // Between the two facing signs the photographed grey backs of other road signs
 // and cropped tow-away supplement remain distinct from the primary pole.
 const x=p.pairedSigns[0],z=p.pairedSigns[1],a=7*Math.PI/180,t:XZ=[-Math.cos(a),Math.sin(a)],n:XZ=[Math.sin(a),Math.cos(a)];
 d.box("referenceA.signBack.upper","signPlate","zinc",[x,3.78,z],t,n,.62,.58,.033);
 d.box("referenceA.signBack.lower","signPlate","zinc",[x,3.17,z],t,n,.62,.56,.033);
 d.box("referenceA.auxFace","signPlate","white",[x,4.46,z],t,n,.61,.295,.034);
 lamp(d,"referenceA.streetlight",...p.streetlight,1.19,1.42);
 rail(d,p.curbRailFar,p.curbRailNear,"referenceA.publicVergeRail");
 return d.model({"Evidence":"Original registered photo A; ground-contact and object heights inferred. Visible roadside objects only. No private/institutional perimeter."});
}
