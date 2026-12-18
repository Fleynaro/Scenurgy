import {addMeasuredPorch} from "./entry-porches";
import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {exterior,frontage} from "./exterior";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
const stations=[
 "1408421972_648975916_23_1691908640","1408423654_648975658_23_1691908636",
 "1408425372_648975389_23_1691908631","1408426547_648975220_23_1691908628",
 "1408428134_648974962_23_1691908624","1408429261_648974782_23_1691908621",
] as const;
// Four residential opening points, ENU centimetres. These are archive marks, not guesses from the photograph.
// The visible hood is drawn separately from the point, which is not shifted or deduplicated.
export const entranceSurvey=[
 ["1677091",12479,21369],["1677092",14478,21686],["1677093",16510,22036],["1677094",18795,22417]
] as const;
// Facade positions in metres along the south-facing 85.94 m frontage. The grouped
// outlines, crown breaks and eight stacks were read together on an orthorectified street strip.
// Individual mullions, relief depth and colours are approximate, not photogrammetric survey.
const bays=[[4.8,3.2],[15.4,3.25],[25.0,4.15],[36.05,4.2],[46.3,3.5],[56.9,3.65],[67.15,3.15],[78.05,3.15]] as const;
const singles=[1.55,7.85,10.45,12.7,17.9,20.05,22.0,28.5,31.,33.1,39.6,41.65,43.75,50.4,52.4,54.2,60.9,62.9,64.65,70.75,73.0,75.15,80.8,83.0];
const panes:Ink[]=["skyGlass","smokeGlass","glass3","curtain"];
export function photoSeven(source:RoughFootprint,profile:RoughProfile){
 return exterior(source,profile,(s,shift)=>{
  const a=[115.90,212.10] as const,b=[200.69,226.07] as const,f=frontage(s,shift,a,b,"nc7"),{at,block,pane}=f;
  const near=s.lod==="near",far=s.lod==="far";
  // Preserve the south-facing elevation only: unobserved, inward-facing elevations remain neutral.
  const crown:readonly (readonly [number,number])[]=[[6.2,14.4],[27.2,34.35],[47.6,55.25],[69.65,76.45]];
  for(const [i,[lo,hi]] of crown.entries()){
   block("crown."+i,"chalk",(lo+hi)/2,15.48,-.22,hi-lo,.98,.48,"parapet");
   block("crownCap."+i,"sill",(lo+hi)/2,15.95,-.22,hi-lo+.08,.14,.53,"parapetCap");
   if(near)for(const e of [lo+.65,hi-.65])pane("pilaster."+i+"."+Math.round(e),"sill",e-.05,e+.05,15.10,15.80,.032);
  }
  pane("plinth","umber",.1,f.len-.1,0,.49,.015,"paintedPlinth");
  if(!far)for(let fl=1;fl<=4;fl++)pane("course."+fl,"baseGray",.04,f.len-.04,fl*3+.07,fl*3+.123,.016,"panelJoint");
  for(let ix=0;ix<singles.length;ix++){
   const x=singles[ix]!;
   for(let floor=0;floor<5;floor++){
    if(floor===0&&entranceSurvey.some(p=>Math.abs((p[1]/100-a[0])*f.u[0]+(p[2]/100-a[1])*f.u[1]-x)<1.70))continue;
    const c=1.42+floor*2.88,hh=.70,hw=.61,name="win."+ix+"."+floor;
    if(!far)pane(name+".frame","frame",x-hw-.085,x+hw+.085,c-hh-.085,c+hh+.085,.032,"windowFrame");
    pane(name+".pane",panes[(ix*3+floor*7)%panes.length]!,x-hw,x+hw,c-hh,c+hh,.049,"windowPane");
    if(near){pane(name+".bar","frame",x-.025,x+.025,c-hh,c+hh,.055,"windowMullion");
      block(name+".sill","sill",x,c-hh-.075,.095,hw*2+.21,.10,.18,"windowSill");}
   }
  }
  const segs=near?10:far?3:6;
  for(const [i,[u,w]] of bays.entries()){
   const xy=(j:number,y:number,offset=0):XYZ=>{const angle=Math.PI*j/segs;return at(u-w/2*Math.cos(angle),y,.055+(1.00+offset)*Math.sin(angle));};
   for(let j=0;j<segs;j++){
    const norm:XYZ=[f.n[0],0,f.n[1]];
    const surface=(tag:string,kind:string,ink:Ink,bottom:number,top:number,offset=0)=>
      s.quad("nc7.bay."+i+"."+j+"."+tag,kind,ink,xy(j,bottom,offset),xy(j+1,bottom,offset),xy(j+1,top,offset),xy(j,top,offset),norm);
    for(let fl=0;fl<5;fl++){
     const y0=.38+fl*2.88;
     surface("base."+fl,"balconySpandrel","chalk",y0,y0+1.00);
     surface("glazing."+fl,"balconyGlazing",panes[(i+j+fl)%panes.length]!,y0+1.00,y0+2.72);
     surface("upper."+fl,"balconyFrame","frame",y0+2.72,y0+2.88);
     if(!far){const u0=xy(j,y0+1.0,.008),v0=xy(j,y0+2.72,.008);s.rod("nc7.bay."+i+".mullion."+j+"."+fl,"windowMullion","frame",u0,v0,near?.035:.028,near?.035:.028,4);}
    }
    const y=14.78;s.tri("nc7.rollCap."+i,"balconyCap","sill",at(u,y,.055),xy(j,y),xy(j+1,y),[0,1,0]);
   }
  }
  for(const [id,xc,zc] of entranceSurvey){
   const u=(xc/100-a[0])*f.u[0]+(zc/100-a[1])*f.u[1], dp=(xc/100-a[0])*f.n[0]+(zc/100-a[1])*f.n[1];
   // The archived door centre is not the measured facade plane. Recess/hood stay on the
   // wall station; the anchor metadata keeps centimetre precision through all LODs.
   addMeasuredPorch(s,f,u,"nc7.porch."+id);block("entryRecess."+id,"umber",u,1.84,.13,1.63,2.18,.36,"entryRecess");
   pane("door."+id,"door",u-.57,u+.57,.81,2.83,Math.max(.34,dp+.03),"residentialDoor");
   block("hood."+id,"chalk",u,3.12,.61,2.26,.20,1.3,"entranceCanopy");
   if(!far){block("canopyTrim."+id,"russet",u,3.10,1.25,2.29,.17,.12,"canopyFascia");}
  }
  return {facadeEvidence:"public south face: surveyed white rounded loggia stacks; rear provisional",reviewedStreetCameras:stations.length,sourceDoorAnchors:4,geographicDoorPoints:4,roundedLoggiaStacks:8,publicEntryPorches:4,observedStoreys:5,maxHeightM:16.02};
 });}
