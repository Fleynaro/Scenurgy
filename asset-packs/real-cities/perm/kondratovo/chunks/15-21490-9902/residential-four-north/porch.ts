import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import proof from "./survey.json";

export type PorchFit=(typeof proof.porches)[keyof typeof proof.porches];
export const frontageWalkY=proof.walkY;
export function getNorthPorch(group:string,id:string):PorchFit|undefined{
 const p=proof.porches as Readonly<Record<string,PorchFit>>;
 return group===proof.group&&Object.prototype.hasOwnProperty.call(p,id)?p[id]:undefined;
}
/** Visible September exterior only. Both the independent asset and its area
 * instance use the address builder's same wall/door frame; an origin offset
 * in the individual Models card cannot loosen the joint or move an anchor. */
export function observedNorthPorch(d:Survey,id:string,p:PorchFit,
 at:(u:number,y:number,depth:number)=>XYZ,t:XZ,n:XZ){
 const foot=proof.walkY,level=p.threshold,landing=p.depth-p.flight,side=p.width*.5,core=p.width-.24,roof=level+2.48;
 d.box(id+".landing","entranceLanding","stone",at(0,level*.5,landing*.5),t,n,core,level,landing);
 const count=p.steps,run=p.flight/count;
 for(let i=0;i<count;i++){
  const h=foot+(level-foot)*(i+1)/count,begin=p.depth-(i+1)*run;
  d.box(id+".tread."+i,"porchTread",i%3===0?"panelConcrete":"seamConcrete",at(0,h*.5,begin+run*.5),t,n,core,h,run);
  if(d.lod==="near")
   d.box(id+".nosing."+i,"concreteNosing","sill",at(0,h-.024,begin+run-.009),t,n,core-.018,.041,.03);
 }
 for(const dir of [-1,1]){
  const k=dir===1?"a":"b",inner=dir*(side-.16),outer=dir*side;
  // Photographed trapezoidal solid cheek, not a railing guessed out of
  // context. Small actual concrete wall connects the footing to the coping.
  for(const [j,u] of [inner,outer].entries()){
   d.quad(id+".cheek."+k+"."+j,"porchCheek","sill",at(u,0,landing*.53),at(u,0,p.depth+.055),
    at(u,foot+.31,p.depth+.055),at(u,level+.67,landing*.53),[t[0]*dir*(j===0?-1:1),0,t[1]*dir*(j===0?-1:1)]);
  }
  d.quad(id+".cheekCoping."+k,"porchCoping","seamConcrete",at(inner,level+.67,landing*.53),at(outer,level+.67,landing*.53),
   at(outer,foot+.31,p.depth+.055),at(inner,foot+.31,p.depth+.055),[0,1,0]);
  d.quad(id+".toeReturn."+k,"porchCheek","panelConcrete",at(inner,0,p.depth+.055),at(outer,0,p.depth+.055),
   at(outer,foot+.31,p.depth+.055),at(inner,foot+.31,p.depth+.055),[n[0],0,n[1]]);
  const h=roof-level-.065;
  d.box(id+".brickPier."+k,"porchBrickPier","pale",at(dir*(side-.12),level+h*.5,landing*.66),
   t,n,.28,h,.31);
  if(p.rails&&d.lod!=="far"){
   // Two faded strips visibly lie along this particular ordinary stair;
   // this does not assert the approach's suitability for wheelchair use.
   const c=dir*.36;
   d.quad(id+".raisedStrip."+k,"porchCartStrip","rust",at(c-.057,foot+(level-foot)/count+.027,p.depth-.05),at(c+.057,foot+(level-foot)/count+.027,p.depth-.05),
    at(c+.057,level+.035,landing+.025),at(c-.057,level+.035,landing+.025),[0,1,0]);
  }
 }
 d.box(id+".canopy","entranceCanopy","sill",at(0,roof,landing*.43),t,n,p.width+.16,.14,landing*.96);
 if(d.lod==="near")d.box(id+".canopyLiner","porchCoping","seamConcrete",at(0,roof-.063,landing*.50),t,n,p.width+.22,.019,landing*.90);
}
