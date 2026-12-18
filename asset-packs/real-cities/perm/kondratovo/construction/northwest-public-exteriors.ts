import {drawNorthwestSixRoof} from "../chunks/15-21490-9902/northwest-house-six-roof";
import type {GalleryValues} from "@scenurgy/asset-sdk";
import {Survey,type Ink,type LOD,type XYZ,type XZ} from "../../../construction/observed-model";
import {roughOwner,type RoughFootprint,type RoughProfile} from "./rough-owner";
import type {CM} from "../area/types";
import exteriorReceipts from "../source/northwest-exterior-receipts.json";
const source:Readonly<Record<string,{stationIds:readonly string[];notes:string}>>=exteriorReceipts;
type Mode="archive"|"panorama";
// The visual owner and any offline coverage audit consume the very same small,
// data-only receipts. Importing the JSON never imports address geometry or photos.
const point=(p:CM,y:number):XYZ=>[p[0]/100,y,p[1]/100];
function publicWall(s:Survey,key:string,ring:readonly CM[],idx:number){
 const a=ring[idx]!,b=ring[(idx+1)%ring.length]!,dx=(b[0]-a[0])*.01,dz=(b[1]-a[1])*.01,L=Math.hypot(dx,dz),tx=dx/L,tz=dz/L;
 const sign=Math.sign(ring.reduce((v,p,i)=>{const q=ring[(i+1)%ring.length]!;return v+p[0]*q[1]-p[1]*q[0]},0)),nx=sign*tz,nz=-sign*tx;
 const normal:XYZ=[nx,0,nz],v=(u:number,y:number,d=.025):XYZ=>[a[0]*.01+tx*u+nx*d,y,a[1]*.01+tz*u+nz*d];
 const rect=(id:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,d=.025)=>s.quad(key+"."+id,id.includes("Glass")?"window":"wall",ink,v(u0,y0,d),v(u1,y0,d),v(u1,y1,d),v(u0,y1,d),normal);
 return {L,nx,nz,rect,v,normal};
}
type Wall=ReturnType<typeof publicWall>;
function bandWindows(w:Wall,s:Survey,startY:number,topY:number,span:number,ink:Ink){
 const blocks=Math.max(1,Math.floor(w.L/span));
 for(let k=0;k<blocks;k++){
   const seg=w.L/blocks,lo=seg*(k+.10),hi=seg*(k+.90);w.rect("casement","sill",lo,hi,startY,topY,.043);
   w.rect("publicGlass",ink,lo+.09,hi-.09,startY+.095,topY-.095,.055);
   if(s.lod==="far")continue;
   const cnt=Math.max(1,Math.round((hi-lo)/1.15));
   for(let j=1;j<cnt;j++){const u=lo+(hi-lo)*j/cnt;w.rect("frame","frame",u-.038,u+.038,startY+.09,topY-.09,.066);}
   if(s.lod==="near")w.rect("transom","frame",lo,hi,topY-.48,topY-.42,.067);
 }
}
/** Each of the two houses is a separate four-sided archival outline. Select the long
 * source edges, then derive the hip ridge endpoints from the short elevations. No AABB
 * roof, rotation snap, duplicated garage, or guessed openings on the rear elevation. */
const houseCourses=(rise:number)=>Math.max(3,Math.min(20,Math.round(rise/.35)));
function hip(s:Survey,key:string,raw:readonly CM[],eave:number,ridge:number){
 const len=(a:CM,b:CM)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const off=len(raw[0]!,raw[1]!)>=len(raw[1]!,raw[2]!)?0:1;
 const r=[0,1,2,3].map(i=>raw[(i+off)%4]!);
 const sum=(a:CM,b:CM):CM=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const p=sum(r[0]!,r[3]!),q=sum(r[1]!,r[2]!),long=len(p,q),short=(len(r[0]!,r[3]!)+len(r[1]!,r[2]!))/2;
 const trim=Math.min(.48,short/(2*long)),mix=(t:number):XYZ=>[(p[0]+(q[0]-p[0])*t)*.01,ridge,(p[1]+(q[1]-p[1])*t)*.01];
 const A=mix(trim),B=mix(1-trim),a=point(r[0]!,eave),b=point(r[1]!,eave),c=point(r[2]!,eave),d=point(r[3]!,eave);
 s.quad(key+".longSlope","roof","weatheredGreenRoof",a,b,B,A,[0,1,0]);s.quad(key+".longSlope","roof","weatheredGreenRoof",c,d,A,B,[0,1,0]);
 s.tri(key+".hip","roof","weatheredGreenRoof",a,A,d,[0,1,0]);s.tri(key+".hip","roof","weatheredGreenRoof",b,c,B,[0,1,0]);

 if(s.lod==="near"){
   // Low ridges follow each actual sloping roof face; no baked image or height displacement.
   const lerp=(p:XYZ,q:XYZ,t:number):XYZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+.008,p[2]+(q[2]-p[2])*t];
   const count=houseCourses(ridge-eave);
   for(let j=1;j<count;j++){const t=j/count;for(const [p,q,y,z] of [[a,b,A,B],[b,c,B,B],[c,d,B,A],[d,a,A,A]] as const){
     const u=lerp(p,y,t),v=lerp(q,z,t);if(Math.hypot(u[0]-v[0],u[2]-v[2])>.25)s.rod(key+".tileCourse","roof","weatheredGreenRoof",u,v,.023,.023,4);
   }}
 }
 if(s.lod!=="far")s.rod(key+".ridge","roof","fadedZincRoof",A,B,.065,.065,5);
}
const letters:Record<string,string[]>={К:["10001","10010","10100","11000","10100","10010","10001"],Р:["11110","10001","10001","11110","10000","10000","10000"],А:["01110","10001","10001","11111","10001","10001","10001"],С:["01111","10000","10000","10000","10000","10000","01111"],В:["11110","10001","10001","11110","10001","10001","11110"]};
function word(s:Survey,w:Wall){
 if(s.lod!=="near")return;const text="КРАСАВА",unit=Math.min(.14,w.L/61),total=(text.length*6-1)*unit;
 for(let k=0;k<text.length;k++)letters[text[k]!]!.forEach((row,i)=>{for(let j=0;j<row.length;j++)if(row[j]==="1"){
   // Viewed from outside, ring orientation here runs north, i.e. right-to-left on this facade.
   const u=(w.L+total)*.5-(k*6+j+1)*unit;w.rect("wordmark","sill",u,u+unit,6.1+(6-i)*unit,6.1+(7-i)*unit,.087);
 }});
}
function partialGable(s:Survey,key:string,r:readonly CM[]){
 const a=r[0]!,b=r[1]!,c=r[2]!,d=r[3]!;
 const v=(u:number,z:number,y:number):XYZ=>[
  ((1-u)*((1-z)*a[0]+z*d[0])+u*((1-z)*b[0]+z*c[0]))*.01,y,
  ((1-u)*((1-z)*a[1]+z*d[1])+u*((1-z)*b[1]+z*c[1]))*.01];
 // The source is four points. A lower sloping northern return and two primary planes
 // are fitted within that same rectangle; the rear roofline is a continuation, not a second house.
 const breaks=[[0,3.15],[.19,4.35],[.58,9.20],[1,3.15]] as const;
 for(let j=0;j<breaks.length-1;j++){
  const [z0,y0]=breaks[j]!,[z1,y1]=breaks[j+1]!;
  s.quad(key+".slatePitch","roof","brownSlateRoof",v(0,z0,y0),v(1,z0,y0),v(1,z1,y1),v(0,z1,y1),[0,1,0]);
  for(const u of [0,1]){
   const n:XYZ=[u===1?1:-1,0,0];s.quad(key+".timberGable","wall",u===1?"shopWalnut":"roof",v(u,z0,3.15),v(u,z1,3.15),v(u,z1,y1),v(u,z0,y0),n);
  }
  if(s.lod==="near"){
   const courses=Math.max(2,Math.round((z1-z0)*17));for(let k=1;k<courses;k++){
    const q=k/courses,z=z0+(z1-z0)*q,y=y0+(y1-y0)*q+.01;
    s.rod(key+".slateLap","roof","brownSlateRoof",v(0,z,y),v(1,z,y),.018,.018,4);
   }
  }
 }

 // The eastern upper face is boarded, while one slim window is legible on the public-facing
 // northern return. Refrain from reconstructing the screened lower eastern opening or rear windows.
 const win=publicWall(s,key,r,0),u=win.L*.62;win.rect("sideFrame","sill",u-.40,u+.40,1.05,2.35,.033);
 win.rect("publicGlass","glass2",u-.30,u+.30,1.13,2.28,.044);
 if(s.lod==="near"){
   for(let i=2;i<26;i++){const z=i/27,cy=z<.19?3.15+(4.35-3.15)*z/.19:z<.58?4.35+(9.2-4.35)*(z-.19)/.39:9.2-(9.2-3.15)*(z-.58)/.42;
      if(cy>3.32)s.rod(key+".frontBoards","wall","shopWalnut",v(1.002,z,3.16),v(1.002,z,cy-.035),.025,.025,4);}
 }

 if(s.lod!=="far")s.rod(key+".gableRidge","roof","fadedZincRoof",v(0,.58,9.21),v(1,.58,9.21),.06,.06,5);
}


/** Three separate street views place this red gable at №4, not on the low
 * neighbour to its east. The front ridge is off the centre of the archived
 * south wall; its unobserved far end stays inside the original four corners.
 * Ground-floor openings are not recoverable through the trees. */
function redPublicGable(s:Survey,key:string,r:readonly CM[]){
 const a=r[1]!,b=r[2]!,c=r[3]!,d=r[0]!,eave=3.12,ridge=7.5,t=.42;
 const v=(p:CM,q:CM,f:number,h:number):XYZ=>[(p[0]+(q[0]-p[0])*f)*.01,h,(p[1]+(q[1]-p[1])*f)*.01];
 const A=point(a,eave),B=point(b,eave),C=point(c,eave),D=point(d,eave),F=v(a,b,t,ridge),R=v(d,c,t,ridge);
 s.quad(key+".russetRoofSlope","roof","wineSheetRoof",A,D,R,F,[0,1,0]);
 s.quad(key+".russetRoofSlope","roof","wineSheetRoof",B,F,R,C,[0,1,0]);
 const front=publicWall(s,key,r,1),back=publicWall(s,key,r,3);
 s.tri(key+".publicTimberGable","wall","shopWalnut",A,B,F,front.normal);
 s.tri(key+".inferredRearClosure","wall","umber",C,D,R,back.normal);
 const u=front.L*t,w=1.84;
 front.rect("gablePaleFrame","sill",u-w/2,u+w/2,4.35,5.93,.038);
 front.rect("upperPublicGlass","smokeGlass",u-w/2+.08,u+w/2-.08,4.45,5.84,.051);
 if(s.lod!=="far"){
   // Only the divided attic casement is actually seen front-on. The lower
   // storey is screened and not filled with a conjectural row of windows.
   for(const f of [-1,1])front.rect("gableDivider","frame",u+f*w/6-.035,u+f*w/6+.035,4.45,5.84,.063);
   s.rod(key+".weatheredRidge","roof","brownSlateRoof",F,R,.043,.043,5);
 }
 if(s.lod==="near"){
   for(let j=1;j<15;j++){
     const v=j/15,rr:XYZ=[F[0]+(R[0]-F[0])*v,F[1]+.012,F[2]+(R[2]-F[2])*v];
     const aa:XYZ=[A[0]+(D[0]-A[0])*v,eave+.011,A[2]+(D[2]-A[2])*v],bb:XYZ=[B[0]+(C[0]-B[0])*v,eave+.011,B[2]+(C[2]-B[2])*v];
     s.rod(key+".roofStandingSeam","roof","wineSheetRoof",aa,rr,.014,.014,4);
     s.rod(key+".roofStandingSeam","roof","wineSheetRoof",bb,rr,.014,.014,4);
   }
 }
}


/** Only the southeast half of this 32m archived body is visible. Fractions are
 * fitted along the two real long edges, not along an axis-aligned bounding box.
 * Projecting two bright skylights back onto the outward pitch from the eastern
 * street gives normalised longitudinal positions about .84 and .69. */
function ochreStreetHalf(s:Survey,key:string,r:readonly CM[]){
 const p=r[2]!,q=r[3]!,r4=r[4]!,r5=r[5]!,e=4.25,rh=7.8;
 const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
 const v=(t:number,u:number,h:number):XYZ=>[.01*mix(mix(p[0],q[0],t),mix(r5[0],r4[0],t),u),h,.01*mix(mix(p[1],q[1],t),mix(r5[1],r4[1],t),u)];
 const t0=.425,t1=1,ra=.468,rb=.816;
 const A=v(t0,0,e),B=v(t1,0,e),C=v(t1,1,e),D=v(t0,1,e),R=v(ra,.5,rh),S=v(rb,.5,rh);
 s.quad(key+".pairedSkyRoof","roof","roof",A,B,S,R,[0,1,0]);s.quad(key+".pairedSkyRoof","roof","roof",C,D,R,S,[0,1,0]);
 s.tri(key+".roofHipReturn","roof","roof",D,A,R,[0,1,0]);s.tri(key+".roofHipReturn","roof","roof",B,C,S,[0,1,0]);
 const py=(u:number)=>e+2*(rh-e)*u;
 for(const t of [.695,.843]){
  const pane=(dt:number,du:number,h:number,id:string,stock:Ink)=>s.quad(key+"."+id,"roofWindow",stock,v(t-dt,.12-du,py(.12-du)+h),v(t+dt,.12-du,py(.12-du)+h),v(t+dt,.12+du,py(.12+du)+h),v(t-dt,.12+du,py(.12+du)+h),[0,1,0]);
  pane(.015,.031,.038,"skylightFlashing","sill");pane(.011,.024,.054,"skylightGlass","skyGlass");
  if(s.lod==="near")pane(.015,.004,.065,"skylightDivider","zinc");
 }
 const w=publicWall(s,key,r,2);w.rect("ochreStreetPlaster","mustardPanel",w.L*t0,w.L,.26,e-.12,.028);
 w.rect("shelteredEaves","shopCharcoal",w.L*t0,w.L,e-.20,e,.049);
 // Trees occlude most of the ground floor. One pale divided rectangular
 // casement is recoverable, underneath the western of the visible skylights.
 const u=w.L*.72;
 w.rect("streetCasementFrame","sill",u-.84,u+.84,.93,2.50,.053);
 w.rect("presentStreetGlass","glass2",u-.74,u+.74,1.04,2.41,.066);
 if(s.lod!=="far"){w.rect("windowDivider","frame",u-.037,u+.037,1.04,2.41,.078);s.rod(key+".ridgeFlash","roof","fadedZincRoof",R,S,.048,.048,5);}
 if(s.lod==="near")for(let i=1;i<12;i++){
  const t=ra+(rb-ra)*i/12,h=py(.49);s.rod(key+".greyRoofJoint","roof","roof",v(t,.006,e+.052),v(t,.49,h+.012),.012,.012,4);
 }
}


/** Northern yard side of the sport complex, independently visible from three road
 * stations. Unlike the western red entrance drum, the long sports volume is about
 * 13.6m. The southwest service projection is not stretched up with it. */
function sportsNorth(s:Survey,key:string,r:readonly CM[]){
 const a=r[9]!,b=r[10]!,c=r[11]!,d=r[12]!,h=13.6,xyz=(v:CM,y:number):XYZ=>[v[0]*.01,y,v[1]*.01];
 const blend=(a:CM,b:CM,t:number):CM=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 // Four real footprint corners bound the main hall, including the through roof;
 // no expansion of its footprint or of the two independently low outer annexes.
 s.quad(key+".highHallCap","roof","roof",xyz(a,h),xyz(b,h),xyz(c,h),xyz(d,h),[0,1,0]);
 const fill=(p:CM,q:CM,top:number,ink:Ink,tag:string)=>{const u=(q[0]-p[0])*.01,v=(q[1]-p[1])*.01,n:XYZ=[-v,0,u];
  s.quad(key+"."+tag,"wall",ink,xyz(p,8.995),xyz(q,8.995),xyz(q,top),xyz(p,top),n);};
 fill(a,b,h,"blankDrum","hallVolume");fill(b,c,h,"blankDrum","hallVolume");fill(c,d,h,"blankDrum","hallVolume");fill(d,a,h,"blankDrum","hallVolume");
 // The separately stepped northern shoulder is visible at the marked notch. Its
 // rear extent is screened. Keep the short closure an explicitly estimated cap,
 // not an assumption that this entire 100m entrance wing is 15 metres tall.
 const sW=blend(r[6]!,r[5]!,.26),sE=blend(r[9]!,r[12]!,.10),cap=[r[6]!,r[7]!,r[8]!,r[9]!,sE,sW];
 for(let i=1;i<cap.length-1;i++)s.tri(key+".estimatedNorthShoulderCap","roof","roof",xyz(cap[0]!,h),xyz(cap[i]!,h),xyz(cap[i+1]!,h),[0,1,0]);
 for(let i=0;i<cap.length;i++)fill(cap[i]!,cap[(i+1)%cap.length]!,h,"blankDrum","northShoulder");
 const f=publicWall(s,key,r,7),ww=f.L;
 // Raised roof screen is set further back than the foreground lip; width follows
 // the subdued blue shoulder only, so it does not cover the main (low) end.
 const cc=f.v(ww*.50,(h+15.10)*.5,-1.73),axis:XZ=[(r[8]![0]-r[7]![0])/(100*ww),(r[8]![1]-r[7]![1])/(100*ww)],side:XZ=[f.normal[0],f.normal[2]];
 s.box(key+".steppedBlueRoofScreen","roof","darkBlue",cc,axis,side,ww*.87,15.10-h,3.2);
 for(const i of [6,7,8,9]){const w=publicWall(s,key,r,i);
  // There are broad, unglazed runs of cladding here. Do not copy the public
  // entrance's full strip window, balcony rows or its red drum to this side.
  w.rect("northPaleBase","blankDrum",0,w.L,.16,3.79,.039);
  w.rect("northBlueSkirt","roofCyan",0,w.L,.11,.41,.059);
  w.rect("northMidBlue","blue",0,w.L,3.78,10.03,.044);
  w.rect("northLowerReveal","darkBlue",0,w.L,3.67,4.07,.062);
  w.rect("northPaleUpper","blankDrum",0,w.L,10.02,12.88,.047);
  w.rect("northBlueRoofEdge","darkBlue",0,w.L,12.84,h,.066);
  if(s.lod==="near"){const n=Math.round(w.L/1.26);for(let z=1;z<n;z++){const x=w.L*z/n;
   w.rect("northSteelSeam","darkBlue",x-.012,x+.012,4.08,10,.065);}}
 }
 // One west-of-centre lower aperture is visible below the broad colour bands.
 // Opposite elevations masked by a stand, trees or the entrance stay unresolved.
 const w=publicWall(s,key,r,9),u=w.L*.74;
 w.rect("northLowerFrame","frame",u-.97,u+.97,.95,2.41,.066);w.rect("northLowerGlass","smokeGlass",u-.87,u+.87,1.05,2.31,.077);
 if(s.lod!=="far")w.rect("northLowerDivider","frame",u-.032,u+.032,1.05,2.31,.085);
}

function finish(s:Survey,g:RoughFootprint){
 const house=g.id==="1580475834",garage=g.id==="3904384920",gym=g.id==="1580607134",school=g.id==="57228563";
 for(const part of g.parts)for(const poly of part.polys){const r=poly.rings[0]!;const key="public"+g.id+".p"+part.id;


  if(g.id==="3786344570"){drawNorthwestSixRoof(s,key,r);continue;}
  if(gym&&part.id==="105874399"&&r.length===16)sportsNorth(s,key,r);
  if(g.id==="1580473564"&&r.length===6){ochreStreetHalf(s,key,r);continue;}
  if(g.id==="1580456644"&&r.length===4){redPublicGable(s,key,r);continue;}
  if(g.id==="3115924457"){
   if(part.id!=="1580611384")continue; // Do not raise or colour the separately recorded 3m annex.
   for(let i=0;i<r.length;i++){const w=publicWall(s,key,r,i);if(w.L<.7||!(w.nx>.88||w.nz>.88))continue;
    // In the east view the small foreground roofs cross the bottom of the facade. The top
    // of this much wider volume can be matched against the angular outline from the north.
    w.rect("observedOchreFace","goldBrick",0,w.L,4.55,8.52);
    w.rect("continuousRoofLip","roof",0,w.L,8.48,8.6,.049);
    if(w.nz>.93&&w.L>12){
     // Only two upper dark groups are legible near the eastern part of this facing. The rest
     // is masked by trees and foreground bodies; a tiled row of identical windows would be false.
     for(const [u0,u1] of [[.62,.68],[.81,.91]]){const lo=w.L*u0!,hi=w.L*u1!;
      w.rect("upperOpening","warmBand",lo-.08,hi+.08,5.48,6.51,.036);
      w.rect("upperGlass","smokeGlass",lo,hi,5.55,6.44,.048);
      if(s.lod!=="far"&&hi-lo>1.2)w.rect("upperDivider","frame",(lo+hi)*.5-.035,(lo+hi)*.5+.035,5.55,6.44,.062);
     }
    }
   }continue;
  }
  if(g.id==="772955985"){
   for(let i=0;i<r.length;i++){const w=publicWall(s,key,r,i);if(w.nx<.95)continue;
     // Distinct from the pale three-floor teaching block elsewhere in this sector.
     w.rect("saffronFace","goldBrick",0,w.L,.23,5.91);w.rect("brickCourse","warmBand",0,w.L,3.04,3.13,.034);
     const groups=[[.12,1.30],[.29,1.18],[.45,1.44],[.64,1.64],[.79,1.95],[.88,1.43]] as const;
     for(const [mid,width] of groups){const u=w.L*mid;
      for(const row of [0,1]){if(row===0&&mid>.6)continue;const y=1.03+2.35*row;
       w.rect("visibleReveal","warmBand",u-width*.52,u+width*.52,y-.08,y+1.50,.044);
       w.rect("visibleFrame","frame",u-width*.47,u+width*.47,y,y+1.43,.052);
       w.rect("publicGlass","smokeGlass",u-width*.40,u+width*.40,y+.08,y+1.35,.063);
       if(s.lod!=="far"){w.rect("transom","frame",u-width*.40,u+width*.40,y+.99,y+1.05,.072);
         if(width>1.5)w.rect("pairedMullion","frame",u-.032,u+.032,y+.08,y+1.35,.072);}
      }
     }
     w.rect("shallowParapet","brownSlateRoof",0,w.L,5.89,6,.067);
   }continue;
  }
  if(g.id==="3115918087"){
   for(let i=0;i<r.length;i++){const w=publicWall(s,key,r,i);
    if(w.nz>.88){
     w.rect("paintGround","sill",0,w.L,.13,2.95);const c=w.L*.50,lo=w.L*.18,hi=w.L*.81;
     s.tri(key+".publicMuralSky","wall","roofCyan",w.v(lo,.72,.043),w.v(hi,.92,.043),w.v(c,2.26,.043),w.normal);
     s.tri(key+".publicMuralSky","wall","roofCyan",w.v(hi,.92,.043),w.v(hi,1.83,.043),w.v(c,2.26,.043),w.normal);
     s.tri(key+".publicMuralMeadow","wall","storefrontGreen",w.v(lo,.6,.049),w.v(hi,.84,.049),w.v(c*.99,1.50,.049),w.normal);
    }else if(w.nx<-.88){
     w.rect("greyCladding","sill",0,w.L,.12,2.93);
     for(const t of [.20,.48,.77]){const u=w.L*t;w.rect("bluePanel","darkBlue",u-.82,u+.82,.40,2.27,.048);
      if(s.lod!=="far")w.rect("panelFrame","zinc",u-.86,u+.86,2.23,2.33,.056);}
    }
    if(w.nz>.88||w.nx<-.88)w.rect("edgeMetal","roof",0,w.L,2.91,3,.077);
   }continue;
  }

  if(g.id==="1580474964"&&r.length===4){partialGable(s,key,r);continue;}
  if(g.id==="1580474764"){
    for(let i=0;i<r.length;i++){const w=publicWall(s,key,r,i);if(w.nx<.86)continue;
      // Only a pale, boarded portion is visible through the street trees.
      w.rect("visibleSiding","sill",w.L*.08,w.L*.69,.42,2.95);
      if(s.lod==="near")for(let j=0;j<15;j++){const y=.5+j*.16;w.rect("sidingLap","seamConcrete",w.L*.08,w.L*.69,y,y+.013,.033);}
      const centre=w.L*.30,width=Math.min(1.86,w.L*.33);w.rect("visibleFrame","frame",centre-width*.5,centre+width*.5,1.10,2.32,.042);
      w.rect("publicGlass","glass2",centre-width*.5+.08,centre+width*.5-.08,1.19,2.23,.055);
      if(s.lod!=="far"){w.rect("transom","frame",centre-width*.5,centre+width*.5,1.91,1.97,.062);for(const q of [-1,1])w.rect("mullion","frame",centre+q*width/6-.035,centre+q*width/6+.035,1.19,2.23,.064);}
    }continue;
  }

  if((house||garage)&&r.length===4){
    hip(s,key,r,house?7.3:3,house?13:5.35);
    for(let i=0;i<r.length;i++){const w=publicWall(s,key,r,i);
     if(garage&&w.nx>.84){
       const mid=w.L*.50,half=Math.min(2.6,w.L*.37);w.rect("streetFaceLintel","darkBrick",mid-half-.12,mid+half+.12,.08,2.52);
       w.rect("opaqueStreetPanel","door",mid-half,mid+half,.13,2.40,.040);
       if(s.lod==="near")for(let j=1;j<10;j++)w.rect("pressedMetalLine","shutterJoint",mid-half+.04,mid+half-.04,.14+j*.22,.15+j*.22,.048);
     }
if(w.nx<.84||!house)continue;
     // Window heads form shallow brick segmental arches. Only this public upper wall can be counted.
     for(const frac of [.24,.49,.74]){const u=w.L*frac;
      w.rect("upperReveal","darkBrick",u-.72,u+.72,4.35,6.56);w.rect("upperFrame","sill",u-.60,u+.60,4.43,6.45,.038);
      w.rect("upperGlass","glass2",u-.51,u+.51,4.51,6.37,.050);
      if(s.lod!=="far"){w.rect("transom","sill",u-.53,u+.53,5.75,5.81,.062);w.rect("mullion","sill",u-.032,u+.032,4.51,6.37,.062);}
      if(s.lod==="near"){for(let j=0;j<8;j++){const a=j*Math.PI/8,b=(j+1)*Math.PI/8;
       s.quad(key+".arch","wall","russet",w.v(u+.70*Math.cos(a),6.43+.32*Math.sin(a),.046),w.v(u+.83*Math.cos(a),6.43+.44*Math.sin(a),.046),w.v(u+.83*Math.cos(b),6.43+.44*Math.sin(b),.046),w.v(u+.70*Math.cos(b),6.43+.32*Math.sin(b),.046),w.normal);}}
     }
    }continue;
  }
  for(let i=0;i<r.length;i++){const w=publicWall(s,key,r,i);
   if(school&&part.id==="105863076"&&w.nz<-.96){
     w.rect("plinth","stone",0,w.L,.05,.41);
     for(const y of [.79,3.54,6.31])bandWindows(w,s,y,y+1.85,5.25,"smokeGlass");
     w.rect("cornice","sill",0,w.L,8.64,8.91,.067);
     if(s.lod==="near")for(let j=1;j<16;j++){const u=j*w.L/16;w.rect("panelSeam","seamConcrete",u-.018,u+.018,.45,8.49,.029);}
   }
   if(!gym)continue;
   if(part.id==="105874399"){
     if(i>=1&&i<=3){
       w.rect("drumCladding","russet",0,w.L,.18,8.8);w.rect("basalBand","sill",0,w.L,2.1,3.0,.046);
       w.rect("drumRed","red",0,w.L,3.0,8.56,.053);w.rect("parapet","zinc",0,w.L,8.56,9,.056);
       if(i===2)word(s,w);continue;
     }
     if(w.nx<-.76&&w.L>25){
       w.rect("blueFascia","darkBlue",0,w.L,7.2,8.61);w.rect("capBand","chalk",0,w.L,8.61,8.93);
       bandWindows(w,s,3.25,7.22,5.6,"glass2");
       for(let j=1;j<7;j++){const u=j*w.L/7;w.rect("redPier","red",u-.22,u+.22,3.04,7.28,.071);}
     }else if(w.nz<-.75&&w.L>5){
       w.rect("sideBlue","roofCyan",0,w.L,3.15,8.26);w.rect("sideWhite","chalk",0,w.L,8.26,9);
       w.rect("lowerRed","red",0,w.L,.33,.52);if(w.L<17)bandWindows(w,s,4.42,6.8,5.8,"glass2");
     }
   }else if(w.nx<-.75&&w.L>25){
     bandWindows(w,s,.5,2.60,5.6,"smokeGlass");w.rect("galleryFrieze","sill",0,w.L,2.61,3,.071);
   }
  }
 }
}
/** Only the listed public facade/roof observations override rough priors. Source comparison
 * still draws the original fixture unchanged, including a footprint at the unknown house height. */
export function northwestPublicOwner(g:RoughFootprint,profile:RoughProfile,tile:string){
 const src=source[g.id];if(!src)throw new Error("Missing exterior selection "+g.id);
 const house=g.id==="1580475834",garage=g.id==="3904384920";
 const rough=roughOwner(g,{...profile,inferBays:false,...(house?{provisionalHeightM:7.3}:g.id==="1580473564"?{provisionalHeightM:4.25}:g.id==="1580456644"?{provisionalHeightM:3.12}:g.id==="1580474964"?{provisionalHeightM:3.15}:{}),
   wall:house||garage?"russet":g.id==="1580473564"?"warmBand":g.id==="1580456644"?"umber":"chalk",cap:house||garage?"weatheredGreenRoof":"roof",description:src.notes},tile);
 const pts=g.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat())),cx=(Math.max(...pts.map(p=>p[0]))+Math.min(...pts.map(p=>p[0])))*.005,cz=(Math.max(...pts.map(p=>p[1]))+Math.min(...pts.map(p=>p[1])))*.005;
 // The red-area archive remains an independent comparison surface. Replace the roof-wall
 // heights only in the working owner, rather than drawing a second interior cap at six metres.
 // A continuous ochre masonry finish is a low-risk extrapolation below the screened band;
 // a white backdrop would falsely read as an observed stripe. No unseen doors/windows are invented.
 const working=g.id==="3115924457"?roughOwner({...g,parts:g.parts.map(p=>p.id==="1580611384"?{...p,h:8.6}:p)},
   {...profile,inferBays:false,wall:"goldBrick",cap:"roof",description:src.notes},tile):rough;
 const place=(s:Survey,mode:Mode="panorama")=>{const facts=(mode==="panorama"?working:rough).place(s,mode);if(mode==="panorama")finish(s,g);return {...facts,
   maxHeightM:mode==="panorama"&&g.id==="3786344570"?9.0:mode==="panorama"&&g.id==="1580607134"?15.10:mode==="panorama"&&house?13:mode==="panorama"&&garage?5.35:mode==="panorama"&&g.id==="1580474964"?9.20:mode==="panorama"&&g.id==="1580456644"?7.5:mode==="panorama"&&g.id==="1580473564"?7.8:facts.maxHeightM,facadeEvidence:mode==="panorama"?src.notes:"Archive comparison only",photoWitnessCount:mode==="panorama"?src.stationIds.length:0};};
 const build=(lod:LOD,mode:Mode)=>{const s=new Survey(lod),m=s.model(place(s,mode));return {...m,meshes:m.meshes.map(mesh=>({...mesh,positions:mesh.positions.map((v,i)=>i%3===0?v-cx:i%3===2?v-cz:v)}))};};
 return {place,card:{...rough.card,build:(v:GalleryValues)=>build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",v.heightMode==="archive"?"archive":"panorama")}};
}
