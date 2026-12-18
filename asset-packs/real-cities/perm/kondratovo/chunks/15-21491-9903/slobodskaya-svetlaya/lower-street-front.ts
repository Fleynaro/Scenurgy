import {Survey,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {roughOwner} from "../../../construction/rough-owner";

type SourceBuilding={ring:readonly [XZ,XZ,XZ,XZ];streetEdge:number;capM:number;roofRiseM:number;style:"corner-glazing"|"bow-with-stair"|"round-bow"|"pointed-porch";wall:Ink;roof:Ink;photos:readonly [string,string]};
// Ordered source rings (metre ENU) for the frontages independently matched in two September 2025 views.
const B:Readonly<Record<string,SourceBuilding>>={
 "1580411984":{ring:[[695.56,-560.49],[701.28,-573.55],[690.17,-578.31],[684.77,-565.26]],streetEdge:0,capM:8,roofRiseM:1.55,style:"corner-glazing",wall:"warmBrick",roof:"brownSlateRoof",photos:["1408481033_649051661_23_1759225101","1408482161_649054378_23_1759225105"]},
 "1580412004":{ring:[[744.76,-539.53],[752.39,-556.99],[738.10,-563.34],[730.48,-545.88]],streetEdge:2,capM:8,roofRiseM:1.80,style:"bow-with-stair",wall:"honey",roof:"weatheredAnthraciteRoof",photos:["1408481033_649051661_23_1759225101","1408482161_649054378_23_1759225105"]},
 "1580411904":{ring:[[772.12,-600.20],[778.47,-614.17],[762.60,-621.47],[756.24,-607.51]],streetEdge:2,capM:8,roofRiseM:1.72,style:"round-bow",wall:"warmBrick",roof:"brownSlateRoof",photos:["1408483396_649057263_23_1759225109","1408484690_649060216_23_1759225114"]},
 "1580411914":{ring:[[720.97,-620.53],[727.00,-634.18],[716.21,-638.62],[710.18,-624.97]],streetEdge:0,capM:8,roofRiseM:2.74,style:"pointed-porch",wall:"goldBrick",roof:"wineSheetRoof",photos:["1408484690_649060216_23_1759225114","1408485979_649063067_23_1759225118"]},
};
export const lowerSlobodskayaFronts=B;
const mix=(a:XZ,b:XZ,t=.5):XZ=>[a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t];
const pt=([x,z]:XZ,y:number):XYZ=>[x,y,z];
const normal=(a:XZ,b:XZ):XYZ=>{const [dx,dz]=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(dx,dz);return [-dz/l,0,dx/l];};

/** A local override, not a second house owner. Preserve all unchanged face buffers and their IDs. */
class FrontPass extends Survey {
 constructor(readonly out:Survey,readonly face:string,readonly cap:string){super(out.lod);}
 override tri(id:string,k:string,ink:Ink,a:XYZ,b:XYZ,c:XYZ,away?:XYZ,cornerNormals?:readonly[XYZ,XYZ,XYZ]){
  if(id===this.cap||id.startsWith(this.face+".base."))return;
  this.out.tri(id,k,ink,a,b,c,away,cornerNormals);
 }
}

function roof(s:Survey,id:string,b:SourceBuilding,corners:readonly [XZ,XZ,XZ,XZ]){
 const [a,d,c,e]=corners,sourceY=b.capM,ridgeY=sourceY+b.roofRiseM,p= (x:XZ)=>pt(x,sourceY);
 const front=mix(a,d),back=mix(e,c),isHip=b.style==="corner-glazing"||b.style==="round-bow";
 // A four-sided hip uses a short contained ridge, whereas the strongly photographed
 // street gable exposes its full triangle. Source plan is never obliqued or widened.
 const q=pt(mix(front,back,isHip?.25:0),ridgeY),r=pt(mix(front,back,isHip?.75:1),ridgeY);
 s.quad(id+".longLeft","observedPitchedRoof",b.roof,p(a),p(e),r,q,[0,1,0]);
 s.quad(id+".longRight","observedPitchedRoof",b.roof,p(d),q,r,p(c),[0,1,0]);
 s.tri(id+".front",isHip?"observedHippedRoof":"observedGable",isHip?b.roof:b.wall,p(a),p(d),q,isHip?[0,1,0]:normal(a,d));
 s.tri(id+".back",isHip?"observedHippedRoof":"approximateGableBack",isHip?b.roof:b.wall,p(c),p(e),r,isHip?[0,1,0]:normal(c,e));
}
function wall(s:Survey,id:string,b:SourceBuilding,corners:readonly [XZ,XZ,...XZ[]]){
 const [a,f]=corners,l=Math.hypot(f[0]-a[0],f[1]-a[1]),du:XZ=[(f[0]-a[0])/l,(f[1]-a[1])/l],dn:XZ=[-du[1],du[0]],n:XYZ=[dn[0],0,dn[1]];
 const p=(u:number,y:number,d=0):XYZ=>[a[0]+u*du[0]+d*dn[0],y,a[1]+u*du[1]+d*dn[1]];
 const rect=(tag:string,k:Ink,u0:number,u1:number,y0:number,y1:number,o=.0)=>{
  if(u1-u0<.01||y1-y0<.01)return;
  s.quad(id+"."+tag,tag,k,p(u0,y0,o),p(u1,y0,o),p(u1,y1,o),p(u0,y1,o),n);
 };
 rect("brickPlinth","deepBrick",0,l,0,.60);rect("brickStreetWall",b.wall,0,l,.60,b.capM);
 let windows=0,entries=0;
 function panes(u:number,w:number,y0:number,y1:number,nPanes:number,frame:Ink="shopWalnut"){
  const lo=Math.max(.08,u-w/2),hi=Math.min(l-.08,u+w/2),sw=(hi-lo)/nPanes;
  rect("streetWindowFrame",frame,lo,hi,y0,y1,.022);
  for(let i=0;i<nPanes;i++)rect("streetGlazing",i%2?"smokeGlass":"glass2",lo+i*sw+.043,lo+(i+1)*sw-.043,y0+.05,y1-.05,.036);
  if(s.lod==="near")s.box(id+".sill","projectingWindowSill","warmBand",p(u,y0,.08),du,dn,hi-lo+.13,.045,.15);
  windows++;
 }
 function bow(u:number,r:number,y0:number,y1:number,d:number,colour:Ink){
  // Polygonal bay extrudes only the photographed street-facing feature, not the underlying ownership outline.
  const segments=s.lod==="near"?7:4,ring=Array.from({length:segments+1},(_,i)=>{const t=2*i/segments-1;return [u+t*r,Math.sqrt(Math.max(0,1-t*t))*d] as const;});
  for(let i=0;i<segments;i++){
   const [X,D]=ring[i]!,[Y,E]=ring[i+1]!;
   const side:XYZ=[(Y-X)*dn[0]-(E-D)*du[0],0,(Y-X)*dn[1]-(E-D)*du[1]];
   const Q=(v:number,y:number,offset=0)=>p(X*(1-v)+Y*v,y,D*(1-v)+E*v+offset);
   s.quad(id+".bayApron","observedBowBayBrick",b.wall,Q(0,y0-.65),Q(1,y0-.65),Q(1,y0),Q(0,y0),side);
   s.quad(id+".bayFrame","observedBowBayMullion",colour,Q(0,y0),Q(1,y0),Q(1,y1),Q(0,y1),side);
   s.quad(id+".bayGlass","observedBowBayGlass",i%2?"glass2":"smokeGlass",Q(.066,y0+.055,.014),Q(.934,y0+.055,.014),Q(.934,y1-.06,.014),Q(.066,y1-.06,.014),side);
   s.tri(id+".bowCanopy","observedBayCanopy",b.roof,Q(0,y1+.045),Q(1,y1+.045),p(u,y1+.77,0),[0,1,0]);
   s.tri(id+".baySoffit","observedBowBayBrick",b.wall,Q(0,y0-.65),Q(1,y0-.65),p(u,y0-.65,0),[0,-1,0]);
  }
  windows++;
 }
 function raisedEntry(u:number,height:number,porchFace:Ink){
  rect("photographicEntry", "door",u-.57,u+.57,height,height+2.03,.026);entries++;
  rect("photographicDoorLite", "smokeGlass",u-.36,u+.40,height+.84,height+1.74,.039);
  if(s.lod==="far")return;
  const count=s.lod==="near"?Math.ceil(height/.19):4,stride=(height*.94+.40)/count;
  s.box(id+".entryLanding","observedEntryLanding",porchFace,p(u,height-.073,.28),du,dn,1.56,.146,.61);
  for(let i=0;i<count;i++){
   const rise=height*(count-i)/count,d=.41+i*stride;
   s.box(id+".stairs","observedEntrySteps",porchFace,p(u,rise/2,d),du,dn,1.52,rise,stride+.06);
  }
  for(const off of [-.76,.76]){
   s.rod(id+".stairRail","observedEntryRail","warmBrick",p(u+off,height+.83,.25),p(u+off,.86,.43+stride*count),.028,.028,5);
   for(const t of [0,.5,1])s.rod(id+".stairRailPost","observedEntryRail","warmBrick",p(u+off,height*(1-t),.26+t*stride*count),p(u+off,height*(1-t)+.84,.26+t*stride*count),.021,.021,5);
  }
  const y=height+2.19,peak=p(u,y+.51,.82),A=p(u-1.11,y,.82),C=p(u+1.11,y,.82),peakIn=p(u,y+.51,.018);
  s.quad(id+".entryCanopy","observedEntryCanopy",b.roof,A,peak,peakIn,p(u-1.11,y,.015),[0,1,0]);
  s.quad(id+".entryCanopy","observedEntryCanopy",b.roof,peak,C,p(u+1.11,y,.015),peakIn,[0,1,0]);
 }
 if(b.style==="corner-glazing"){
  panes(l*.25,l*.35,4.91,6.70,s.lod==="far"?2:5,"shopWalnut");panes(l*.64,l*.16,4.04,5.50,2,"shopWalnut");
  rect("observedGarageDoor","agedBrownRibbedMetal",l*.12,l*.35,.27,2.60,.028);panes(l*.83,l*.13,2.30,3.83,2);
 }else if(b.style==="bow-with-stair"){
  bow(l*.48,Math.min(l*.18,2.35),2.79,4.99,.84,"sill");
  panes(l*.63,l*.12,5.82,7.23,2,"sill");panes(l*.21,l*.13,4.73,6.00,2,"sill");
  // This source edge runs from the south-east toward north-west: the lower
  // along-edge coordinate is on the right of the bay in both street views.
  raisedEntry(l*.26,1.68,"russet");
 }else if(b.style==="round-bow"){
  bow(l*.56,1.87,2.61,4.94,1.11,"shopWalnut");panes(l*.27,l*.18,2.74,4.64,3,"shopWalnut");
  panes(l*.68,l*.10,5.64,6.98,2);rect("observedGroundOpening","black",l*.44,l*.67,.33,1.83,.028);
 }else{
  panes(l*.30,l*.17,2.08,3.60,2,"sill");panes(l*.52,l*.15,4.31,5.72,2,"sill");panes(l*.76,l*.13,3.23,4.44,2,"sill");
  s.tri(id+".triangularAtticWindow","observedTriangularAtticWindow","glass2",p(l*.443,b.capM+.47,.024),p(l*.557,b.capM+.47,.024),p(l*.503,b.capM+1.16,.024),n);
  raisedEntry(l*.56,1.28,"pale");
 }
 return {windows,entries};
}

export function placeLowerSlobodskayaFront(s:Survey,id:string,owner:ReturnType<typeof roughOwner>){
 const entry=B[id];if(!entry)return owner.placeBase(s);
 const order=entry.ring.map((_,k)=>entry.ring[(entry.streetEdge+k)%4]!) as [XZ,XZ,XZ,XZ];
 const core=owner.placeBase(new FrontPass(s,`rough${id}.p0.d0.r0.w${entry.streetEdge}`,`rough${id}.p0.d0.cap`));
 roof(s,`lowerReviewed${id}.roof`,entry,order);
 const w=wall(s,`lowerReviewed${id}.front`,entry,order);
 return {...core,visibleWindowCount:w.windows,estimatedVisibleEntryCount:w.entries,approximateRoofRiseM:entry.roofRiseM};
}
