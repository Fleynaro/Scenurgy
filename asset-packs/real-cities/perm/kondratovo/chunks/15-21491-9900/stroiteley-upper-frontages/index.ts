import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
type Style="openAmber"|"towerFlank"|"greenEntry"|"oliveLoggias"|"paintedEnd";
type Entry=Readonly<{id:string,u:number,source:XZ,visible:"amber"|"olive"|"glass"|"archive"}>;
interface Profile {readonly refs:readonly number[];readonly walls:Readonly<Record<number,Style>>;readonly entries:Readonly<Record<number,readonly Entry[]>>}
const tower:Profile={
 refs:[1691912012,1691912013,1691912018,1691912020],
 walls:{0:"greenEntry",1:"towerFlank",3:"openAmber",5:"towerFlank",21:"towerFlank",23:"openAmber",25:"towerFlank"},
 entries:{0:[{id:"1194179",u:15.522,source:[946.695,1340.634],visible:"olive"}],3:[{id:"1194180",u:4.956,source:[931.420,1362.842],visible:"amber"}]},
};
const slab:Profile={
 refs:[1758789705,1758789912,1788411554],
 walls:{2:"oliveLoggias",3:"oliveLoggias",4:"paintedEnd"},
 entries:{
  2:[{id:"1776279",u:11.744,source:[955.273,1297.482],visible:"glass"}],
  3:[{id:"1776280",u:9.713,source:[984.788,1275.555],visible:"archive"},
     {id:"1776281",u:29.164,source:[1000.016,1287.656],visible:"glass"},
     {id:"1776282",u:67.819,source:[1030.472,1311.462],visible:"archive"}],
 },
};
export const upperStroiteleyFrontages:Readonly<Record<string,Profile>>={"3512143415":tower,"3445054035":slab};
/** Small flat procedural swatches approximate the observed orange circles and
 * leaves on the lime blind gable. There is no stored reference image, no
 * image projection, and these are not claimed as pixel-exact paint outlines. */
const endPaint:readonly (readonly [number,number,number,number,Ink])[]=[
 [.39,.70,.13,.073,"mustardPanel"],[.71,.80,.08,.063,"mustardPanel"],
 [.66,.45,.16,.098,"mustardPanel"],[.40,.23,.125,.065,"mustardPanel"],
 [.82,.26,.115,.071,"mustardPanel"],[.82,.60,.068,.047,"yablokovaMuralGold"],
 [.56,.61,.087,.042,"leaf"],[.53,.39,.066,.056,"leaf"],
 [.36,.105,.088,.061,"leaf"],[.82,.14,.08,.044,"yablokovaMuralGold"],
];
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** Draw the observed east faces plus entry points matched to the signed
 * wall, leaving all other source faces and all caps on their existing path. */
export function paintUpperStroiteleyFrontage(d:Survey,id:string,i:number,wall:Wall,o:XZ):boolean {
 const p=upperStroiteleyFrontages[id],style=p?.walls[i];if(!p||!style)return false;
 const [lo,hi,x,z,X,Z]=wall,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
 const n:XYZ=[dz,0,-dx],key="kondratovo.stroiteley.upper.b"+id+".face"+i;
 const local=(u:number,y:number,v=0):XYZ=>[x+dx*u+dz*v-o[0],y,z+dz*u-dx*v-o[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,h:number,H:number,v=0)=>{
  if(b-a>.007&&H-h>.007)d.quad(key+"."+tag,tag,ink,local(a,h,v),local(b,h,v),local(b,H,v),local(a,H,v),n);
 };
 const far=d.baseFacadeLod==="far",near=d.baseFacadeLod==="near",amber=style==="openAmber",mural=style==="paintedEnd";
 const courses=Math.round((hi-lo)/3),rows=far?Math.min(courses,4):courses,pitch=(hi-lo)/rows,plinth=lo===0?.34:lo;
 rect("wallPanel",mural?"faceGreen":amber?"mustardPanel":"chalk",0,l,plinth,hi);
 if(plinth>lo)rect("basementCourse","baseGray",0,l,lo,plinth);
 if(mural){
  for(const [u,v,a,b,ink] of endPaint){
   const count=far?6:9,center=local(l*u,lo+v*(hi-lo),.025);
   const vert=(j:number)=>{const a0=j/count*Math.PI*2;return local(l*(u+a*Math.cos(a0)),lo+(v+b*Math.sin(a0))*(hi-lo),.025)};
   for(let j=0;j<count;j++)d.tri(key+".mural","geometricFacadeMural",ink,center,vert(j),vert(j+1),n);
  }
  if(!far)for(let y=lo+3;y<hi-.02;y+=3)rect("panelJoint","yablokovaMuralOlive",.02,l-.02,y-.026,y+.008,.034);
  return true;
 }
 const list=lo===0?(p.entries[i]??[]):[];
 const count=style==="oliveLoggias"?clamp(Math.round(l/8),2,11):style==="greenEntry"?4:2;
 if(style==="greenEntry")rect("oliveStairBay","faceGreen",l*.48,l*.69,plinth,hi,.014);
 else if(style==="oliveLoggias")for(let j=1;j<count;j+=2){
  const u=(j+.27)*l/count;
  rect("recessedOliveSpine","faceGreen",u-l/count*.16,u+l/count*.042,plinth,hi,.014);
 }
 const avoided=(a:number,b:number)=>list.some(e=>a<e.u+1.23&&b>e.u-1.23);
 for(let row=0;row<rows;row++){
  const y=lo+row*pitch,base=y+pitch*.13,mid=y+pitch*.41,top=y+pitch*.82;
  if(!far&&row>0)rect("panelJoint","sill",.01,l-.01,y-.027,y+.004,.012);
  if(amber){
   const A0=.12*l,B0=.88*l,v=far?.037:.46;
   if(row>0||lo>0){
    rect("openLoggiaShadow","agedBrownRibbedMetal",A0,B0,base,top,.019);
    rect("amberSlab","mustardPanel",A0,B0,base,base+.14,v);
    if(near)for(let u=A0+.12;u<B0-.03;u+=.21)rect("amberBalconyBaluster","shutterBuff",u,u+.035,base+.14,mid,v+.012);
    else rect("amberRail","shutterBuff",A0,B0,mid-.08,mid,v+.012);
   }
   continue;
  }
  const step=l/count;
  for(let col=0;col<count;col++){
   const u=(col+.27)*step,size=Math.min(step*.218,2.4),a=u-size,b=u+size,v=far?.066:.29;
   if(row>0||lo>0||!avoided(a,b)){
    rect("grayLoggiaApron","baseGray",a,b,base,mid,v);
    rect("grayLoggiaGlazing","smokeGlass",a,b,mid,top,v+.012);
    if(!far){
     for(const [f,S] of [[a,-1],[b,1]] as const){
      const away:XYZ=[S*dx,0,S*dz];
      d.quad(key+".loggiaReturn","grayLoggiaReturn","baseGray",local(f,base,0),local(f,base,v),local(f,top,v),local(f,top,0),away);
     }
    }
    if(near)for(let pane=1;pane<=4;pane++){
     const x0=a+(b-a)*pane/5;
     rect("whiteLoggiaMullion","frame",x0-.013,x0+.013,mid,top,v+.02);
    }
   }
   const wu=(col+.746)*step,W=Math.min(step*.10,.51);
   if(row>0||lo>0||!avoided(wu-W,wu+W)){
    rect("windowCasing","frame",wu-W-.04,wu+W+.04,mid-.04,top+.035,.043);
    rect("windowGlass","glass3",wu-W,wu+W,mid,top,.055);
   }
  }
 }
 for(const e of list){
  const u=e.u,glazed=e.visible==="glass",anchor=key+".entrance."+e.id;
  const half=glazed?.92:.62,deck=e.visible==="archive"?.045:e.visible==="amber"?.38:.23,width=half+.27;
  // No terrain or buried polygon is moved. Cap the apron at this threshold;
  // longer parking aprons and lobby details are deliberately outside scope.
  const pad=e.visible==="archive"?.40:1.55,up:XYZ=[0,1,0];
  d.quad(anchor+".landing","mappedEntranceLanding","pavement",local(u-width,deck,.015),local(u+width,deck,.015),local(u+width,deck,pad),local(u-width,deck,pad),up);
  // Close the landing sides and lower the approach by a pair of finite treads,
  // instead of a floating terrace or a one-riser jump beyond ordinary step height.
  const steps=e.visible==="archive"?1:2;
  for(let j=0;j<steps;j++){
   const h=deck*(steps-j)/steps,next=deck*(steps-j-1)/steps,edge=pad+j*.29;
   d.quad(anchor+".riser","concreteThresholdRiser","baseGray",local(u-width,next,edge),local(u+width,next,edge),local(u+width,h,edge),local(u-width,h,edge),n);
   if(next>.04)d.quad(anchor+".tread","concreteThresholdTread","pavement",local(u-width,next,edge),local(u+width,next,edge),local(u+width,next,edge+.29),local(u-width,next,edge+.29),up);
  }
  for(const onSide of [-1,1]){
   const f=u+onSide*width,sideN:XYZ=[onSide*dx,0,onSide*dz];
   d.quad(anchor+".landingSide","concreteLandingSide","baseGray",local(f,0,.015),local(f,0,pad),local(f,deck,pad),local(f,deck,.015),sideN);
  }
  rect("mappedDoorFrame","frame",u-half-.06,u+half+.06,deck,deck+2.18,.042);
  rect("mappedDoorLeaf",glazed?"smokeGlass":"door",u-half,u+half,deck+.024,deck+2.10,.058);
  if(e.visible!=="archive"){
   const top=deck+2.45;
   const cw=width+.20;
   d.quad(anchor+".canopy","photoObservedEntranceCanopy","baseGray",local(u-cw,top,.014),local(u+cw,top,.014),local(u+cw,top,pad),local(u-cw,top,pad),up);
   d.quad(anchor+".fascia","photoObservedCanopyFascia","baseGray",local(u-cw,top-.11,pad),local(u+cw,top-.11,pad),local(u+cw,top,pad),local(u-cw,top,pad),n);
   if(glazed)rect("entranceMeetingRail","frame",u-.023,u+.023,deck+.04,deck+2.09,.075);
   if(!far)for(const side of [-1,1]){
    const f=u+side*width;
    d.rod(anchor+".handrail","observedMetalRail","zinc",local(f,deck+.81,.15),local(f,deck+.81,pad-.07),.022,.022,near?6:4);
    d.rod(anchor+".railPost","observedRailPost","zinc",local(f,deck,pad-.07),local(f,deck+.81,pad-.07),.019,.019,near?6:4);
    if(e.visible!=="olive")d.box(anchor+".canopyPost","observedCanopyPost","zinc",local(f,deck+1.225,pad-.07),[dx,dz],[dz,-dx],.073,2.45,.073);
   }
  }
 }
 return true;
}
