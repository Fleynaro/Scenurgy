import source from "./north-one-a-public-hall.json";
import {sourcePoint} from "../../../coords";
import {hipPlanes,piecewiseObservedRoof,type Plane} from "../../../construction/analytic-observed-roof";
import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Keep the shorter screened wing in its own archive envelope. The long known
 * frontage is the only section for which the visible zinc hip is reconstructed. */
export const hallEave=7.65,hallRidge=9.72;
const main=source.parts[0]!;
const rings=main.rings.map(r=>r.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!)));
const ring=rings[0]!,a=ring[5]!,b=ring[6]!,m=Math.hypot(b[0]-a[0],b[1]-a[1]);
const width:XZ=[(a[1]-b[1])/m,(b[0]-a[0])/m],span:XZ=[-width[1],width[0]];
const dot=(p:XZ,q:XZ)=>p[0]*q[0]+p[1]*q[1];
const offsetM=(dot(ring[3]!,width)+dot(ring[4]!,width))*.5;
const spec={axis:width,offsetM,upper:hipPlanes(ring,width,hallEave,hallRidge,10.05,0,{axis:width,offsetM}),
 lower:[[0,0,hallEave] as Plane]};
const outline={id:main.id,h:main.height,polys:[{rings:rings.map(r=>r.map(([x,z])=>[x*100,z*100] as XZ)),roof:main.roof}]};
const roof=piecewiseObservedRoof(outline,hallEave,spec);
export function drawNorthPublicHallHip(s:Survey,centred:boolean){
 const together=source.parts.flatMap(p=>p.rings.flatMap(r=>r.map(q=>sourcePoint(source.anchorTile[1]!,
  q[0]!/source.units,q[1]!/source.units,source.anchorTile[0]!))));
 const mid=(k:0|1)=>(Math.min(...together.map(p=>p[k]))+Math.max(...together.map(p=>p[k])))*.5;
 const [ox,oz]=centred?[mid(0),mid(1)]:[0,0],at=([x,y,z]:XYZ):XYZ=>[x-ox,y,z-oz];
 const key="kondratovo.57228590.105857501.publicRoof";
 // Do not re-emit the lower plane. The original surveyed-house foundation
 // and base roof already cover the exact outer shell boundary once.
 for(const [a,b,c] of roof.triangles)if(a&&b&&c&&Math.max(a[1],b[1],c[1])>hallEave+.00001)
  s.tri(key+".hip","hipMetalRoof","zinc",at(a),at(b),at(c),[0,1,0]);
 for(const x of roof.risers??[])if(x.points.some(p=>p[1]>hallEave+.00001))
  s.quad(key+".westRoofJoint","masonryRoofReturn","pale",...x.points.map(at) as [XYZ,XYZ,XYZ,XYZ],x.outward);
 // The little zinc dormer seen above the middle of the public elevation
 // is attached to the slope; it is not an attic or an access point.
 const elev=(u:number,v:number)=>Math.min(...spec.upper.map(([x,z,h])=>(width[0]*u+span[0]*v)*x+(width[1]*u+span[1]*v)*z+h));
 const p=(u:number,v:number,y:number):XYZ=>at([width[0]*u+span[0]*v,y,width[1]*u+span[1]*v]);
 const e=dot([169.15,73.85],width)-1.78,v=dot([169.15,73.85],span),base=elev(e,v)-.11,
  apex=base+1.02,back=elev(e-1.42,v)-.035,w=.69;
 s.quad(key+".dormerFront","dormerOpening","shopCharcoal",p(e+.002,v-w,base),p(e+.002,v+w,base),
   p(e+.002,v+w,apex-.23),p(e+.002,v-w,apex-.23),[width[0],0,width[1]]);
 s.tri(key+".dormerGable","dormerMasonry","sill",p(e,v-w,apex-.23),p(e,v+w,apex-.23),p(e,v,apex),[width[0],0,width[1]]);
 for(const f of [-1,1])s.tri(key+".dormerMetal."+f,"roofFlashing","zinc",p(e,v+w*f,apex-.23),p(e,v,apex),p(e-1.42,v,back),[0,1,0]);
 // Side reveals bridge from the front eaves down to the actual roof.
 for(const f of [-1,1])s.tri(key+".dormerSide."+f,"dormerReveal","stone",p(e,v+w*f,base),p(e,v+w*f,apex-.23),
   p(e-1.42,v,back),[span[0]*f,0,span[1]*f]);
}
