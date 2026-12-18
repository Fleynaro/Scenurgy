import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
/** №9's southwest blind end and a long 27+9 m public-side facade.
 * The three signed entrances are retained west of the staged east boundary.
 * Distinct decorative patches approximate the visible citrus mosaic, not hidden walls. */
export const outerStroiteleyFrontage={
 id:"3549781745",refs:[1691912011,1691912012,1691912009,1788411686],
 entries:{
  14:[{id:"1776267",u:6.095,p:[992.049,1425.404]},{id:"1776268",u:19.871,p:[981.263,1416.835]}],
  16:[{id:"1776269",u:12.215,p:[952.715,1379.703]}],
 } as const,
};
const m:readonly (readonly [number,number,number,number,Ink])[]=[
 [.21,.15,.082,.043,"storeOrange"],[.28,.25,.074,.061,"leaf2"],
 [.18,.52,.066,.048,"storeOrange"],[.34,.66,.095,.047,"storeOrange"],
 [.48,.17,.13,.074,"storeOrange"],[.43,.30,.092,.057,"marketWarmFascia"],
 [.59,.37,.11,.08,"storeOrange"],[.48,.46,.066,.044,"leaf2"],
 [.60,.60,.115,.063,"storeOrange"],[.59,.70,.061,.041,"marketWarmFascia"],
 [.77,.13,.22,.115,"storeOrange"],[.77,.27,.12,.068,"marketWarmFascia"],
 [.82,.36,.15,.075,"leaf2"],[.80,.52,.127,.067,"storeOrange"],
 [.73,.65,.065,.037,"storeOrange"],[.79,.79,.073,.048,"storeOrange"],
 [.84,.87,.056,.031,"storeOrange"],[.87,.94,.037,.020,"yablokovaMuralGold"],
];
/** Original housing envelope/caps are retained by the caller. Return true
 * only when a fully observed wall is replaced, not for entrance overlays. */
export function paintOuterStroiteleyMosaic(d:Survey,id:string,i:number,raw:Wall,o:XZ):boolean{
 if(id!==outerStroiteleyFrontage.id||![14,15,16,22,49].includes(i))return false;
 const [lo,hi,x,z,X,Z]=raw,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
 const n:XYZ=[dz,0,-dx],k="kondratovo.stroiteley.outer.b"+id+".face"+i;
 const pt=(u:number,y:number,v=0):XYZ=>[x+dx*u+dz*v-o[0],y,z+dz*u-dx*v-o[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,h:number,H:number,p=0)=>{
  if(b-a>.007&&H-h>.007)d.quad(k+"."+tag,tag,ink,pt(a,h,p),pt(b,h,p),pt(b,H,p),pt(a,H,p),n);
 };
 const far=d.baseFacadeLod==="far",detail=d.baseFacadeLod==="near";
 const openings=outerStroiteleyFrontage.entries[i as 14|16]??[];
 for(const e of openings){
  const u=e.u,W=.71,top=2.28,key=k+".entry."+e.id;
  // Position is the signed anchor projected onto this exact authored wall.
  // Without a matching full exterior angle, use only a door and its landing.
  rect("entryFrame"+e.id,"frame",u-W-.05,u+W+.05,.03,top+.035,.031);
  rect("entryDoor"+e.id,"door",u-W,u+W,.05,top,.048);
  d.quad(key+".pad","signedEntranceThreshold","pavement",pt(u-.83,.036,.012),pt(u+.83,.036,.012),pt(u+.83,.036,.97),pt(u-.83,.036,.97),[0,1,0]);
 }
 if(i!==15&&i!==22&&i!==49)return false;
 const plinth=lo===0?.34:lo;
 if(lo===0)rect("plinth","baseGray",0,l,0,.34);
 if(i===15){
  const base="yablokovaMuralOlive";
  rect("oliveBlankGable",base,0,l,plinth,hi);
  // Clipped hexagons use panel-local proportions, not a resampled source image.
  for(const [index,[u,v,a,b,ink]] of m.entries()){
   const H=hi-lo-.42,mid=lo+.42+v*H,layer=.021+.0009*index;
   const P=[[.50,1],[1,.55],[1,-.56],[.46,-1],[-.50,-.93],[-1,-.54],[-1,.49],[-.52,.93]];
   const side=far?P.filter((_,index)=>index!==4&&index!==7):P;
   const pos=(j:number)=>pt(l*(u+a*side[j]![0]!),mid+b*H*side[j]![1]!,layer);
   for(let j=0;j<side.length;j++)d.tri(k+".mosaic","citrusGableMosaic",ink,pt(l*u,mid,layer),pos(j),pos((j+1)%side.length),n);
  }
  if(!far)for(let y=lo+3;y<hi-.02;y+=3)rect("panelJoint","canopyOlive",.01,l-.01,y-.027,y+.004,.046);
  return true;
 }
 rect("lightPanel","chalk",0,l,plinth,hi);
 const levels=Math.round((hi-lo)/3),rows=far?Math.min(3,levels):levels,h=(hi-lo)/rows;
 const slots=7,pitch=l/slots;
 for(let row=0;row<rows;row++){
  const y=lo+row*h,a0=y+h*.13,a1=y+h*.40,a2=y+h*.83;
  if(!far&&row>0)rect("horizontalPanelJoint","sill",.01,l-.01,y-.027,y+.006,.009);
  for(let col=0;col<slots;col++){
   if(col%3!==1){
    const u=(col+.37)*pitch,w=pitch*.28,v=far?.052:.28;
    rect("loggiaApron","baseGray",u-w,u+w,a0,a1,v);
    rect("loggiaGlass","smokeGlass",u-w,u+w,a1,a2,v+.012);
    if(!far)for(const edge of [-1,1]){
     const f=u+edge*w;
     d.quad(k+".loggiaSide","verticalLoggiaReturn","baseGray",pt(f,a0,0),pt(f,a0,v),pt(f,a2,v),pt(f,a2,0),[dx*edge,0,dz*edge]);
    }
    if(detail)for(let j=1;j<=4;j++){
     const v0=u-w+2*w*j/5;rect("loggiaMullion","frame",v0-.014,v0+.014,a1,a2,v+.02);
    }
   }
   const first=(col+.79)*pitch,w=.54;
   rect("unitWindowFrame","frame",first-w-.04,first+w+.04,a1-.042,a2+.042,.023);
   rect("unitWindow","glass3",first-w,first+w,a1,a2,.041);
  }
 }
 return true;
}
