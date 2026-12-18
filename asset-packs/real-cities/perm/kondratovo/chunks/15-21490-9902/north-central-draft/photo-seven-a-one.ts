import type {XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
import {exterior,frontage} from "./exterior";

/** Two of the unobstructed north-west street projections. Keep these observed
 * image landmarks separate from the grade height/roof estimates and unpublished
 * private reference frames. East-face projections are less well registered. */
export const sevenAOneLandmarks=[
 {station:"1408423063_648975737_23_1691908637",at:[133.36216,208.83460],yaw:155.86430,pitch:2.8,hfov:32,corner:[500,124],capWest:[452,48],capEast:[356,56]},
 {station:"1408421972_648975916_23_1691908640",at:[122.53467,207.05222],yaw:146.23101,pitch:2.8,hfov:32,corner:[425,143],capWest:[414,67],capEast:[336,74]},
] as const;
export function photoSevenAOne(source:RoughFootprint,profile:RoughProfile){
 return exterior(source,profile,(s,shift)=>{
  const P=source.parts[0]!.polys[0]!.rings[0]!.map(p=>[p[0]/100,p[1]/100] as XZ);
  const [ne,se,sw,nw]=P as [XZ,XZ,XZ,XZ],e=8.15,r=10.72;
  const plus=(p:XZ,q:XZ,t:number):XZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
  const northMid=plus(nw,ne,.5),southMid=plus(sw,se,.5);
  const N=plus(northMid,southMid,.24),S=plus(northMid,southMid,.76);
  const X=(p:XZ,y:number):XYZ=>[p[0]-shift[0],y,p[1]-shift[1]];
  const tri=(i:number,a:XYZ,b:XYZ,c:XYZ)=>s.tri("nc7a1.roof."+i,"hippedMetalRoof","weatheredGreenRoof",a,b,c,[0,1,0]);
  tri(0,X(nw,e),X(ne,e),X(N,r));tri(1,X(ne,e),X(se,e),X(N,r));tri(2,X(se,e),X(S,r),X(N,r));
  tri(3,X(se,e),X(sw,e),X(S,r));tri(4,X(sw,e),X(nw,e),X(S,r));tri(5,X(nw,e),X(N,r),X(S,r));
  const w=frontage(s,shift,nw,sw,"nc7a1.w"),n=frontage(s,shift,ne,nw,"nc7a1.n"),east=frontage(s,shift,se,ne,"nc7a1.e");
  const faces=[w,n,east,frontage(s,shift,sw,se,"nc7a1.s")];
  for(const f of faces){
    f.block("eave","sill",f.len/2,e-.105,.035,f.len,.21,.115,"roofCornice");
    if(s.lod==="near")f.block("coping","fadedZincRoof",f.len/2,e-.012,.066,f.len,.044,.16,"eaveFlashing");}
  if(s.lod!=="far")s.rod("nc7a1.ridge","roofSeam","weatheredGreenRoof",X(N,r),X(S,r),.055,.055,6);
  // Photograph-facing north hip: the folded sheets run perpendicular to the
  // eave; off-centre seams stop at the diagonal hip, not at a fictitious fan apex.
  if(s.lod==="near"){
   for(let i=1;i<13;i++){const t=i/13,run=1-Math.abs(2*t-1),lo=plus(nw,ne,t),hi:XZ=[lo[0]+(N[0]-northMid[0])*run,lo[1]+(N[1]-northMid[1])*run];
    s.rod("nc7a1.n.fold."+i,"standingSeam","weatheredGreenRoof",X(lo,e+.015),X(hi,e+(r-e)*run+.015),.018,.018,4);}
   // A short row of dark snow stops is visible above the northern eave.
   // Brackets seat through the roof at both ends; there is no unsupported bar.
   for(let i=1;i<=9;i++){const x=.85+i*1.23;
    s.rod("nc7a1.n.stop."+i,"snowStop","fadedZincRoof",n.at(x-.06,e+.085,-.23),n.at(x+.06,e+.34,-.39),.035,.030,5);}
  }
  // Two independently intersected edges put the broad capped stack on this roof.
  // Sink it through the hip: do not grow an unsupported brick collar on a slope.
  const stack:XZ=[154.51,160.51];s.box("nc7a1.stack","brickChimney","russet",X(stack,10.43),[1,0],[0,1],3.72,3.04,1.10);
  s.box("nc7a1.stack.cap","chimneyCap","fadedZincRoof",X(stack,11.99),[1,0],[0,1],3.87,.12,1.24);
  // The repeated arched panes are distinct from the main church's open belfry.
  // Only draw the two partial, publicly readable wall runs. No inferred doorway,
  // courtyard accesses, rooms, fence interiors or connecting paths.
  function arch(f:typeof w,id:string,u:number,bottom:number,spring:number,rad:number){
   const segments=s.lod==="near"?8:s.lod==="mid"?5:3,norm:XYZ=[f.n[0],0,f.n[1]];
   function fill(key:string,ink:Ink,rr:number,b:number,cy:number,depth:number,kind:string){
    f.pane(id+"."+key+".body",ink,u-rr,u+rr,b,cy,depth,kind);
    const mid=f.at(u,cy,depth);
    for(let i=0;i<segments;i++){const a=i*Math.PI/segments,m=(i+1)*Math.PI/segments;
     s.tri("nc7a1."+id+"."+key+".arch."+i,kind,ink,mid,f.at(u+rr*Math.cos(a),cy+rr*Math.sin(a),depth),
      f.at(u+rr*Math.cos(m),cy+rr*Math.sin(m),depth),norm);}}
   fill("reveal","sill",rad+.08,bottom-.07,spring,.056,"windowReveal");
   fill("pane","glass2",rad,bottom,spring,.072,"archedWindowPane");
   if(s.lod==="near"){f.pane(id+".mullion","baseGray",u-.023,u+.023,bottom,spring+rad-.045,.081,"windowMullion");
    f.pane(id+".transom","baseGray",u-rad,u+rad,spring-.04,spring+.015,.082,"windowTransom");}
  }
  for(const [i,t] of [3.36,5.63,7.77,10.33].entries()){arch(w,"west.up."+i,t,4.83,6.14,.47);arch(w,"west.lo."+i,t,1.00,2.52,.47);}
  for(const [i,t] of [8.78,10.90,13.04,15.14,17.26].entries()){arch(east,"east.up."+i,t,4.78,6.00,.52);
   if(i>=2)arch(east,"east.lo."+i,t,1.04,2.41,.50);}
  // Upper north-west corner, one partially visible end-wall arch.
  arch(n,"north.end",n.len*.69,4.8,6.09,.48);
  return {facadeEvidence:"matched NW cornice and stack inside this source group; partial western bay rhythm and partial opposite public elevation, no access inferred",
   reviewedStreetCameras:4,sourceHeightM:6,estimatedEaveM:e,estimatedRoofTipM:12.05,maxHeightM:12.05,workingHipRidgeM:r,
   publicVisibleUpperBays:10,publicVisibleLowerBays:7,assetStage:"partial-public-exterior"};
 },8.15);
}

