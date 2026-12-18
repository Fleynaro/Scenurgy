import type {XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import type {RoughFootprint,RoughProfile} from "../../../construction/rough-owner";
import {exterior,frontage} from "./exterior";

/** Only visible street-facing envelopes: the two wings are NOT equal in the source
 * photos. Do not copy the shadow, access arrangements, people, vehicles, or any of
 * the ancillary features visible in the photographic projections. */
export const fiveBRoofEvidence=[
 {station:"1408421435_648976029_23_1691908642",at:[117.20968,205.93829],yaw:176.89693,pitch:1.31094,hfov:73.83604,hip:[197,127],flatCorner:[487,114]},
 {station:"1408423654_648975658_23_1691908636",at:[139.21965,209.61444],yaw:-157.23765,pitch:.89719,hfov:65.86118,hip:[223,105],flatCorner:[625,150]},
] as const;
export function photoFiveB(source:RoughFootprint,profile:RoughProfile){
 return exterior(source,profile,(s,shift)=>{
  function ring(id:string):XZ[]{
   const part=source.parts.find(x=>x.id===id)!;
   return part.polys[0]!.rings[0]!.map(v=>[v[0]/100,v[1]/100]);}
  const main=ring("105870748"),annex=ring("1580613564");
  const X=(p:XZ,y:number):XYZ=>[p[0]-shift[0],y,p[1]-shift[1]];
  const center=(r:readonly XZ[]):XZ=>[r.reduce((n,v)=>n+v[0],0)/r.length,r.reduce((n,v)=>n+v[1],0)/r.length];
  const band=(key:string,ink:Ink,a:XZ,b:XZ,lo:number,hi:number,c:XZ)=>{
   const m:XZ=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   s.quad("nc5b."+key,"wingFascia",ink,X(a,lo),X(b,lo),X(b,hi),X(a,hi),[m[0]-c[0],0,m[1]-c[1]]);};
  const W=[0,1,2,10,11,12].map(i=>main[i]!),cw=center(W),westTop=7.85;
  // Flat western wing is higher than the six metre multipart base. Its upper
  // coping is independent of the hipped eastern wing and small south volume.
  W.forEach((a,i)=>{const b=W[(i+1)%W.length]!;
   band("west.raise."+i,"pale",a,b,6,westTop-.105,cw);
   band("west.cap."+i,"roof",a,b,westTop-.105,westTop,cw);
   s.tri("nc5b.west.flat."+i,"flatWingRoof","roof",X(a,westTop),X(b,westTop),X(cw,westTop),[0,1,0]);
  });
  // Paint only the visible upper face of the short link and small southern volume.
  // The working base cap is brick-coloured so its archived height doesn't leave a
  // spurious dark belt halfway up a photo-raised wall. Archived render is independent.
  const link=[main[2]!,main[3]!,main[9]!,main[10]!],south=ring("6982843080");
  s.quad("nc5b.link.roof","retainedFlatRoof","roof",X(link[0]!,6.014),X(link[1]!,6.014),X(link[2]!,6.014),X(link[3]!,6.014),[0,1,0]);
  s.quad("nc5b.south.cap","retainedFlatRoof","roof",X(south[0]!,3.014),X(south[1]!,3.014),X(south[2]!,3.014),X(south[3]!,3.014),[0,1,0]);
  const e=7.10,r=11.70;
  const E=[main[8]!,main[9]!,main[3]!,main[4]!,annex[0]!,annex[1]!,main[5]!,main[6]!,main[7]!],ce=center(E);
  // East roof spans both adjoining source parts. It does NOT turn the setback or
  // independent southern porch into one bounding rectangle. Keep the 0.63 m jog.
  E.forEach((a,i)=>{const b=E[(i+1)%E.length]!,lo=i>=3&&i<=5?3:6;
   band("east.raise."+i,"pale",a,b,lo,e-.12,ce);band("east.cornice."+i,"fadedZincRoof",a,b,e-.12,e,ce);});
  const nr=X([136.55,167.70],r),sr=X([134.67,137.80],r),roof="fadedZincRoof" as const;
  const hip=(i:number,tip:XYZ)=>s.tri("nc5b.east.hip."+i,"hippedMetalRoof",roof,X(E[i]!,e),X(E[(i+1)%E.length]!,e),tip,[0,1,0]);
  // Each verge has one continuous sloping roof plane in projection. Place its two
  // triangular subdivisions either side of the midpoint where the ridge changes tip.
  [0,1,7,8].forEach(i=>hip(i,sr));[2,3,4,5,6].forEach(i=>hip(i,nr));
  s.tri("nc5b.east.span.0","hippedMetalRoof",roof,X(E[2]!,e),sr,nr,[0,1,0]);
  s.tri("nc5b.east.span.1","hippedMetalRoof",roof,X(E[7]!,e),nr,sr,[0,1,0]);
  if(s.lod!=="far")s.rod("nc5b.east.ridge","ridgeFlashing","zinc",nr,sr,.055,.055,5);
  // A road-facing wall was rectified onto its exact mapped edge at two viewpoints.
  // Glazed bays stop at the documented image extent instead of filling unseen
  // parts and neighbouring elevations with a fabricated repeating window count.
  const west=frontage(s,shift,main[0]!,main[12]!,"nc5b.west.face");
  west.pane("brickFace","pale",0,west.len,.34,westTop-.11,.016,"faceBrick");
  west.pane("plinth","weatheredGreenRoof",0,west.len,.05,.35,.024,"paintedPlinth");
  const north=frontage(s,shift,main[1]!,main[0]!,"nc5b.north.face");
  north.pane("plinth","weatheredGreenRoof",0,north.len,.05,.35,.024,"paintedPlinth");
  // The public road shows two glazed ground-floor bays on this end. Leave the
  // rest neutral; don't infer an entrance from a dark or shuttered rectangle.
  for(const [i,t] of [2.78,5.27].entries()){
   north.pane("frame."+i,"sill",t-.80,t+.80,1.42,3.01,.035,"windowFrame");
   north.pane("glass."+i,"skyGlass",t-.73,t+.73,1.50,2.93,.045,"windowPane");
   if(s.lod==="near")north.pane("mullion."+i,"frame",t-.035,t+.035,1.49,2.93,.052,"windowMullion");}
  const u=[9.65,11.89,14.37,16.92,19.64,22.39,25.27,28.28],lower=[0,1,2,4,5,6];
  function windowAt(key:string,at:number,y:number,width:number,hh:number,slit=false){
   const f="glass"+key;const a=at-width/2,b=at+width/2,lo=y-hh/2,hi=y+hh/2;
   west.pane(f+".frame","sill",a-.045,b+.045,lo-.05,hi+.055,.038,"windowFrame");
   west.pane(f,"skyGlass",a,b,lo,hi,.051,"windowPane");
   if(s.lod==="near"){
    west.pane(f+".mid","frame",at-.027,at+.027,lo,hi,.061,"windowMullion");
    if(!slit){const yx=hi-hh*.28;west.pane(f+".top","frame",a,b,yx-.026,yx+.026,.061,"windowTransom");}
   }}
  for(const [i,x] of u.entries()){windowAt(".upper."+i,x,5.4,1.52,1.70);if(lower.includes(i))windowAt(".lower."+i,x,2.26,1.57,1.64);}
  for(const [i,x] of [34.49,38.02,41.14].entries())windowAt(".upperSlit."+i,x,6.21,1.56,.38,true);
  for(const [i,x] of [30.78,34.39,37.88,40.96].entries())windowAt(".lowerSlit."+i,x,3.01,1.61,.39,true);
  return {facadeEvidence:"public outer brick bays and northern roof silhouettes only; unobserved facades not detailed",
   reviewedStreetCameras:4,sourceHeightM:6,sourceVolumes:3,partialPublicFaces:2,westWingEstimateM:westTop,eastEaveEstimateM:e,eastHipEstimateM:r,
   estimatedRoofTipM:r,maxHeightM:r,observedPublicBayGroups:23};
 });
}

