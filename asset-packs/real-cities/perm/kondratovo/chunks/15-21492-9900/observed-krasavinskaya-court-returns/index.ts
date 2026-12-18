import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
type Style="longCourt"|"whitePanels"|"raisedRibbon"|"oliveWindows"|"paintedBase"|"paintedUpper"|"apricotLoggia";
type Value=Readonly<{style:Style;refs:readonly string[]}>;
const west=["2025-09-15:1408502067_648863913_23_1758789715","2026-09-15:1408501077_648863461_23_1788409668","2025-09-15:1408500176_648861554_23_1758789720"] as const;
const mural=["2025-09-15:1408501554_648857174_23_1758789792","2026-09-15:1408500200_648857318_23_1788410848","2025-09-15:1408499299_648859049_23_1758789797"] as const;
const east=["2025-09-15:1408517409_648858038_23_1758788844","2025-09-15:1408515494_648855668_23_1758788839","2025-09-15:1408519247_648860386_23_1758788849","2025-09-15:1408513669_648853355_23_1758788834"] as const;
const court=["2026-09-15:1408511515_648862126_23_1788412099"] as const;
export const krasavinskayaCourtReturnEvidence:Readonly<Record<string,Value>>={
 "3445054035.5":{style:"longCourt",refs:court},
 "3512143415.6":{style:"paintedBase",refs:mural},"3512143415.16":{style:"paintedUpper",refs:mural},
 "3512143415.7":{style:"whitePanels",refs:west},"3512143415.9":{style:"raisedRibbon",refs:west},
 "3512143415.10":{style:"oliveWindows",refs:west},"3512143415.12":{style:"whitePanels",refs:west},
 "3512143415.17":{style:"raisedRibbon",refs:west},"3512143415.19":{style:"raisedRibbon",refs:west},
 "3549781745.0":{style:"whitePanels",refs:east},"3549781745.35":{style:"raisedRibbon",refs:east},
 "3549781745.73":{style:"raisedRibbon",refs:east},
 "3549781745.2":{style:"apricotLoggia",refs:east},"3549781745.37":{style:"apricotLoggia",refs:east},
};
/** Recreate broad colors and the directional citrus pattern with independent
 * procedural masks. Their outlines are approximate, not copied from photos. */
type Shape=readonly [u:number,y:number,a:number,b:number,ink:Ink];
const lowerMural:readonly Shape[]=[
 [.22,.10,.19,.09,"storeOrange"],[.53,.10,.13,.09,"marketWarmFascia"],[.76,.11,.13,.08,"storeOrange"],
 [.34,.23,.09,.062,"terra"],[.61,.25,.085,.064,"mustardPanel"],[.78,.25,.11,.073,"storeOrange"],
 [.35,.43,.17,.086,"yablokovaMuralGold"],[.53,.38,.07,.055,"marketWarmFascia"],[.65,.43,.10,.073,"storeOrange"],[.81,.46,.115,.076,"marketWarmFascia"],
 [.59,.57,.075,.069,"mustardPanel"],[.75,.61,.112,.069,"storeOrange"],[.85,.64,.06,.053,"mustardPanel"],
 [.64,.75,.14,.093,"yablokovaMuralGold"],[.82,.81,.07,.061,"storeOrange"],
 [.71,.87,.09,.06,"marketWarmFascia"],[.57,.93,.039,.037,"storeOrange"],[.68,.966,.05,.024,"mustardPanel"],
];
const upperMural:readonly Shape[]=[
 [.27,.05,.10,.045,"storeOrange"],[.38,.14,.11,.069,"marketWarmFascia"],[.33,.25,.105,.058,"storeOrange"],[.19,.33,.06,.039,"storeOrange"],
 [.28,.48,.06,.040,"mustardPanel"],[.35,.54,.07,.055,"storeOrange"],
];

/** Only verified signed faces; complete volumes, roofs, owner index and known
 * entrances from other walls remain on their established paths. No new access. */
export function paintKrasavinskayaCourtReturn(s:Survey,id:string,index:number,w:Wall,o:XZ):boolean{
 const p=krasavinskayaCourtReturnEvidence[id+"."+index];if(!p)return false;
 const [lo,hi,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l,h=hi-lo;
 if(l<1||h<2.8)return false;
 const n:XYZ=[dz,0,-dx],key="kondratovo.krasavinskaya.courtReturn.b"+id+".w"+index;
 const lod=s.wholeDistrictPreview?"far":s.baseFacadeLod,near=lod==="near",far=lod==="far";
 const pt=(u:number,y:number,m=0):XYZ=>[x+dx*u+dz*m-o[0],y,z+dz*u-dx*m-o[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,y:number,Y:number,m=0)=>{
  if(b-a>.007&&Y-y>.007)s.quad(key+"."+tag,tag,ink,pt(a,y,m),pt(b,y,m),pt(b,Y,m),pt(a,Y,m),n);
 };
 const plinth=lo===0?.39:lo,mural=p.style==="paintedBase"||p.style==="paintedUpper",orange=p.style==="apricotLoggia";
 if(plinth>lo)rect("sourcePlinth","civicFoundation",0,l,lo,plinth);
 rect("sourceOuterPanel",orange?"civicApricot":"chalk",0,l,plinth,hi);
 if(mural){
  const upper=p.style==="paintedUpper",shapes=upper?upperMural:lowerMural;
  const outline=[[1,.48],[1,-.48],[.5,-1],[-.50,-.94],[-1,-.51],[-1,.49],[-.54,.99],[.53,1]] as const;
  const available=hi-plinth-.20;
  for(const [i,[u,v,a,b,ink]] of shapes.entries()){
   const c=plinth+.10+v*available,d=.016+i*.0008;
   const q=far?outline.filter((_,k)=>k%4!==1):outline;
   for(let j=0;j<q.length;j++){
    const [x,z]=q[j]!,[X,Z]=q[(j+1)%q.length]!;
    s.tri(key+".color","observedKrasavinskayaCitrusPanels",ink,pt(u*l,c,d),pt((u+x*a)*l,c+z*b*available,d),pt((u+X*a)*l,c+Z*b*available,d),n);
   }
  }
  if(!upper)return true;
 }
 const suggested=Math.max(1,Math.round(h/3)),rows=far?Math.min(suggested,4):suggested,dY=h/rows;
 const d=near?.225:far?.028:.132;
 const windows=(a:number,b:number,y:number,Y:number,m:number,dark=false,split=true)=>{
  if(b-a<.08)return;
  rect("windowCasing",dark?"shopCharcoal":"frame",a-.036,b+.036,y-.038,Y+.035,m);
  rect("windowGlass",dark?"glass2":"glass3",a,b,y,Y,m+.010);
  if(near&&split)rect("windowMeetingRail","frame",(a+b)*.5-.018,(a+b)*.5+.018,y,Y,m+.019);
 };
 function balcony(a:number,b:number,L:number,H:number,V:number,apricot=false){
  if(b-a<.32||H-L<.2||V-H<.2)return;
  const depth=apricot?(far?.031:near?.32:.18):d;
  rect(apricot?"apricotSlab":"loggiaApron",apricot?"marketWarmFascia":"baseGray",a,b,L,H,depth);
  if(apricot){
   rect("shelteredRecess","warmBand",a,b,H,V,.012);
   for(const u of [.31,.72])windows(a+(u-.11)*(b-a),a+(u+.10)*(b-a),H+.15,V-.10,.025,true);
   const rail=H+Math.min(.27,(V-H)*.30);
   rect("amberBalconyRail","shutterBuff",a,b,rail-.042,rail,depth+.012);
   if(near)for(let v=a+.13;v<b-.11;v+=.23)rect("amberBalconyPicket","shutterBuff",v,v+.028,H,rail,depth+.017);
  }else{
   rect("recessedGlazedRibbon","smokeGlass",a,b,H,V,depth+.007);
   if(!far)for(let j=1; j<(near?6:3); j++){
    const u=a+(b-a)*j/(near?6:3);rect("continuousPVCMullions","frame",u-.019,u+.019,H,V,depth+.019);
   }
  }
  if(!far){
   // The front-face sill returns physically into the source wall, never a
   // detached rectangle. Hidden interiors are not modeled.
   for(const [u,sign] of [[a,-1],[b,1]] as const)
    s.quad(key+".balconyReturn","attachedLoggiaReturn",apricot?"warmBand":"baseGray",pt(u,L),pt(u,L,depth),pt(u,V,depth),pt(u,V),[dx*sign,0,dz*sign]);
   s.quad(key+".balconySoffit","attachedLoggiaSoffit",apricot?"warmBand":"baseGray",pt(a,L),pt(b,L),pt(b,L,depth),pt(a,L,depth),[0,-1,0]);
  }
 }
 const count=p.style==="longCourt"?Math.min(7,Math.max(3,Math.round(l/8.4))):2,pitch=l/count;
 const keep=lo===0?.70:lo;
 if(p.style==="longCourt")for(const [a,b] of [[.28,.34],[.65,.71]] as const)rect("setbackOliveStrip","yablokovaMuralOlive",l*a,l*b,keep,hi,.014);
 else if(p.style==="oliveWindows")rect("setbackOliveStrip","yablokovaMuralOlive",.03*l,.55*l,keep,hi,.014);
 for(let f=0;f<rows;f++){
  const y=lo+f*dY,L=y+dY*.19,H=y+dY*.49,V=y+dY*.81;
  if(near&&f>0)rect("panelJoint","sill",.01,l-.01,y-.022,y+.010,.012);
  if(p.style==="paintedUpper"){balcony(.68*l,.965*l,L,H,V);continue;}
  if(orange){if(f>0||lo>0)balcony(l*.115,l*.91,L,H,V,true);continue;}
  if(p.style==="oliveWindows"){
   windows(.215*l,.39*l,H,V,.025);
   balcony(.63*l,.91*l,L,H,V);
   continue;
  }
  if(p.style==="raisedRibbon"){
   balcony(.045*l,.93*l,L,H,V);
   continue;
  }
  for(let i=0;i<count;i++){
   const k=i*pitch, mirrored=i%2===1&&count>3,center=k+pitch*(mirrored?.74:i%2===0?.26:.70);
   const half=Math.min(.59,pitch*.13);
   if(i%2===0||count>3)balcony(k+pitch*(mirrored?.045:.48),k+pitch*(mirrored?.51:.94),L,H,V);
   windows(center-half,center+half,H,V,.024);
  }
 }
 return true;
}