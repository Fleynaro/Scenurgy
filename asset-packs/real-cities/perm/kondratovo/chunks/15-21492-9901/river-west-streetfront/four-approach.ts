
import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";

/** Archive path 14211994, section 26.5–95m of its first source leg, and
 * the single entrance apron corroborated by public station 1408523160.
 * A second source entrance is not linked here: its ground is occluded. */
export const fourApproach={
 station:"1408523160_648890802_23_1758789655", pathId:"14211994",
 sourceLeg:[[1146.137,1011.467],[1069.595,1107.954]],
 abscissae:[26.5,95],
 entryId:"1776243", entry:[1104.19805,1053.66056],
 sidewalkJoin:[1109.39492,1057.78318],
 widthM:1.55,
 ramp:[[1111.179,1042.019],[1105.891,1048.316]],
} as const;
const tag="kondratovo.expansion.eastStreetfront.no4.";
function basis(a:XZ,b:XZ){
 const L=Math.hypot(b[0]-a[0],b[1]-a[1]),u:XZ=[(b[0]-a[0])/L,(b[1]-a[1])/L],n:XZ=[-u[1],u[0]];
 return {L,u,n,at:(x:number,y:number,d=0):XYZ=>[a[0]+u[0]*x+n[0]*d,y,a[1]+u[1]*x+n[1]*d]};
}
const clamp=(r:readonly XYZ[],level:number,side:number)=>{
 const keep:XYZ[]=[];
 for(const [i,p] of r.entries()){
  const q=r[(i+1)%r.length]!,dp=(p[2]-level)*side,dq=(q[2]-level)*side;
  if(dp>=0)keep.push(p);
  if((dp>=0)!==(dq>=0)){
   const t=dp/(dp-dq);
   keep.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,level]);
  }
 }
 return keep;
};
export function drawFourApproach(s:Survey,cell?:string):void{
 const w=fourApproach.widthM/2;
 const foot=basis(...fourApproach.sourceLeg),a=fourApproach.abscissae[0],b=fourApproach.abscissae[1];
 const apron=basis(fourApproach.entry,fourApproach.sidewalkJoin);
 const h=.046;
 const A=foot.at(a,h,-w),B=foot.at(b,h,-w),C=foot.at(b,h,w),D=foot.at(a,h,w);
 const [ap,bp,cp,dp]=[apron.at(0,h,-w),apron.at(apron.L-w,h,-w),apron.at(apron.L-w,h,w),apron.at(0,h,w)];
 const patches=[
  ["streetWalk",[A,B,C,D]],
  ["publicApron",[ap!,bp!,cp!,dp!]],
 ] as const;
 for(const [id,side] of [["x11-z10",-1],["x11-z11",1]] as const){
  if(cell!==undefined&&cell!==id)continue;
  for(const [name,r] of patches){
   const poly=clamp(r,1056,side);
   for(let j=1;j<poly.length-1;j++)
    s.tri(tag+name+"."+id,name,"footwayLinkPaving",poly[0]!,poly[j]!,poly[j+1]!,[0,1,0]);
  }
 }
 if(s.lod==="far")return;

 if(cell===undefined||cell==="x11-z10"){
  const r=basis(...fourApproach.ramp),y0=.075,y1=.29;
  const key=tag+"ramp";
  s.quad(key,"doorSideRamp","panelConcrete",r.at(0,y0,-.55),r.at(r.L,y1,-.55),r.at(r.L,y1,.55),r.at(0,y0,.55),[0,1,0]);
  for(const z of [-.55,.55])
   s.quad(key,"rampEdge","seamConcrete",r.at(0,.034,z),r.at(r.L,.034,z),r.at(r.L,y1,z),r.at(0,y0,z),[r.n[0]*z,0,r.n[1]*z]);
  const railKey=tag+"rampHandrail",side=-.51;
  for(let i=0;i<5;i++){
   const x=r.L*i/4,y=y0+(y1-y0)*i/4;
   s.rod(railKey,"rampUpright","zinc",r.at(x,y,side),r.at(x,y+.87,side),.024,.024,6);
  }
  for(const cap of [.43,.86])
   s.rod(railKey,"rampRail","zinc",r.at(0,y0+cap,side),r.at(r.L,y1+cap,side),.021,.021,7);
 }

 // The canopy sits entirely before the 1056m seam and matches the public doorway.
 if(cell===undefined||cell==="x11-z10"){
  const key=tag+"entryRoof",at=apron.at,along=apron.u,across=apron.n;
  s.box(key,"entryCanopy","baseGray",at(.79,2.77),across,along,3.38,.39,1.58);
  s.box(key,"entryCanopySoffit","seamConcrete",at(.80,2.557),across,along,3.26,.036,1.45);
  for(const z of [-1.49,1.49])
   s.box(key,"entryCanopyPier","baseGray",at(1.29,1.29,z),across,along,.187,2.54,.21);
  s.box(tag+"step","entryThreshold","sill",at(.27,.071),across,along,1.7,.074,.54);
 }
}
