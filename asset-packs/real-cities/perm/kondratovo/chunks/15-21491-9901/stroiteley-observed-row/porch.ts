import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";

/** A mapped entrance canopy can expose its porch only when both public views support an open front. */
export interface VerifiedPorch {
 readonly frontWall:number; readonly backWall:number;
 readonly rails:"painted"|"galvanized";readonly referenceSuffixes:readonly [number,number];
}
interface PorchFrame {
 readonly span:number;readonly n:XYZ;v(u:number,y:number,offset?:number):XYZ;
}
/** Recover the two-door entrance below the existing three-metre slab. Parameters are attached to a
 * particular real house, not an entrance prefab placed by chance. @param d destination metric Survey.
 * @param id group identifier. @param f original front face coordinate frame. @param recess signed
 * depth to the upper wall. @param model locally confirmed facing and photographs. */
export function drawVerifiedPorch(d:Survey,id:string,f:PorchFrame,recess:number,model:VerifiedPorch){
 const {span,n,v}=f,k=id+".verifiedPorch";
 const h=.55,back=-recess+.032,floor=.057,edge=.068;
 const a=.43*span,b=.71*span,c=.96*span;
 const rail:Ink=model.rails==="painted"?"storefrontGreen":"zinc";
 const panel=(name:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,z0:number)=>
  d.quad(k+"."+name,name,ink,v(x0,y0,z0),v(x1,y0,z0),v(x1,y1,z0),v(x0,y1,z0),n);
 const fore=(name:string,ink:Ink,u0:number,u1:number,y:number,z0:number,z1:number)=>
  d.quad(k+"."+name,name,ink,v(u0,y,z0),v(u1,y,z0),v(u1,y,z1),v(u0,y,z1),[0,1,0]);
 // Main sheltered wall backs onto the fixed high block; no false wall in front of this entrance.
 panel("porchBack",model.rails==="painted"?"yablokovaMuralOlive":"mustardPanel",0,span,0,2.68,back);
 const service=.19*span,door=.62*span;
 panel("serviceDoorTrim","chalk",service-.52,service+.52,.058,2.09,back+.021);
 panel("serviceDoor","door",service-.43,service+.43,.079,2.02,back+.039);
 panel("mainDoorFrame","frame",door-.68,door+.72,h,2.62,back+.033);
 panel("mainDoorGlazing","smokeGlass",door-.61,door+.65,h+.08,2.55,back+.052);
 if(d.lod!=="far"){
  panel("mainDoorMullion","frame",door-.026,door+.025,h+.05,2.59,back+.068);
  panel("mainDoorTransom","frame",door-.65,door+.68,2.16,2.20,back+.068);
 }
 // The low signed top itself is unchanged. The photographed fascia is below it,
 // with enough space underneath that the porch actually casts a recess shadow.
 panel("canopyFascia","stone",0,span,2.67,3,edge);
 d.quad(k+".canopySoffit","canopySoffit","seamConcrete",v(0,2.671,back),v(span,2.671,back),v(span,2.671,edge),v(0,2.671,edge),[0,-1,0]);
 fore("lowerPathThreshold","courtyardPaver",.075*span,a,floor,back,edge+.34);
 fore("raisedEntryLanding","pavement",a,b,h,back,edge);
 panel("entrancePlinth","seamConcrete",a,b,.012,h,edge);
 // Fill the vertical end where the low service threshold meets the raised
 // entrance. Without this retaining face, the practical slab reads as floating.
 const p0=v(a,0,edge),p1=v(a+.1,0,edge);
 d.quad(k+".landingReturn","entrancePlinth","seamConcrete",v(a,.012,back),v(a,.012,edge),v(a,h,edge),v(a,h,back),[p0[0]-p1[0],0,p0[2]-p1[2]]);

 d.quad(k+".ramp","entryRamp","pavement",v(b,h,back+.30),v(c,floor,back+.30),v(c,floor,edge),v(b,h,edge),[0,1,0]);
 d.quad(k+".retainingWedge","entrancePlinth","seamConcrete",v(b,.012,edge),v(c,.012,edge),v(c,floor,edge),v(b,h,edge),n);
 const angular=d.lod==="near"?7:5;
 for(const u of [.035*span,.965*span]){
  d.rod(k+".support","canopySupport","zinc",v(u,.016,edge-.025),v(u,2.676,edge-.025),.036,.029,angular);
 }
 for(const u of [a,(a+b)*.5,b,c]) {
  const hu=u>=c?floor:h;
  d.rod(k+".railPost","entranceRailing",rail,v(u,hu,edge-.017),v(u,hu+.93,edge-.017),.029,.026,angular);
 }
 for(const y of (d.lod==="far"?[.92]:[.34,.66,.92])){
  const ink=model.rails==="painted"&&y!==.92?"roadPaintFadedYellow":rail;
  d.rod(k+".rail","entranceRailing",ink,v(a,h+y,edge-.017),v(b,h+y,edge-.017),.022,.022,angular);
  d.rod(k+".rampRail","entranceRailing",ink,v(b,h+y,edge-.017),v(c,floor+y,edge-.017),.022,.022,angular);
 }
 if(d.lod==="near"){
  // Photographed corrugated fascia: fine segmentation is omitted at distance.
  for(let u=.09;u<span-.07;u+=.128)panel("fasciaRib","zinc",u,u+.026,2.70,2.969,edge+.016);
 }
}
