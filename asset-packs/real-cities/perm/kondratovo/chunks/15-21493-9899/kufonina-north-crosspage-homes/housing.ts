import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedCard,Survey} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export type CrossPageHomeId=keyof typeof source.houses;
export const kufoninaNorthCrossPageSource=source, kufoninaNorthCrossPageMetrics=baked;
type Fronts=Readonly<Record<string,{style:string}>>;
const up:XYZ=[0,1,0];

export function crossPageHome(id:CrossPageHomeId,name:string){
 const key="kondratovo.kufoninaNorth."+id,meas=source.houses[id],row=baked.owners[id],faces=meas.facades as Fronts;
 const draw=(s:Survey,cell?:string,center=false):boolean=>{
  if(cell!==undefined&&cell!==row.cell)return false;
  const [e,n,E,N]=row.bounds,cx=center?(e!+E!)*.5:0,cz=center?(n!+N!)*.5:0;
  const M=(p:readonly number[],h:number):XYZ=>[p[0]!-cx,h,p[1]!-cz];
  for(const [a,b,c] of row.roof)
   s.tri(key+".roof","crossPageArchiveRoof","roof",M(a!,meas.wallHeightM),M(b!,meas.wallHeightM),M(c!,meas.wallHeightM),up);
  const ring=meas.ring.slice(0,-1);
  const w=Math.sign(ring.reduce((acc,p,i)=>{
   const q=ring[(i+1)%ring.length]!;
   return acc+p[0]!*q[1]!-q[0]!*p[1]!;
  },0));
  for(const [edge,a] of ring.entries()){
   const b=ring[(edge+1)%ring.length]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,len=Math.hypot(dx,dz);
   if(len<.001)continue;
   const ex=dx/len,ez=dz/len,nx=w*ez,nz=-w*ex,normal:XYZ=[nx,0,nz];
   const F=(x:number,y:number,d=0):XYZ=>[a[0]!-cx+x*ex+d*nx,y,a[1]!-cz+x*ez+d*nz];
   const f=faces[edge];
   const part=key+".edge."+edge;
   let q=0;
   const put=(tag:string,ink:Ink,x:number,X:number,y:number,Y:number,d=0)=>{
    if(X-x<.001||Y-y<.001)return;
    s.quad(part+"."+tag+"."+q++,tag,ink,F(x,y,d),F(X,y,d),F(X,Y,d),F(x,Y,d),normal);
   };
   const h=meas.wallHeightM;
   if(!f){
    // Technical tile weld only. Carry the adjacent photographed paint across
    // this 39.66 mm face, rather than drawing a dark vertical false crack.
    // Ordinary returns and anything with an undocumented neighbor stay gray.
    const prev=faces[(edge+ring.length-1)%ring.length],next=faces[(edge+1)%ring.length];
    const atBridge=(p:readonly number[])=>meas.bridge.some(q=>p[0]===q[0]&&p[1]===q[1]);
    if(len<.049&&atBridge(a)&&atBridge(b)&&prev&&next&&prev.style===next.style){
     const isPeach=prev.style==="peach";
     put("observedSeamPlinth",isPeach?"rust":"civicFoundation",0,len,0,.62);
     put("observedTechnicalSeamPaint",isPeach?"kondratovoFivePeach":"chalk",0,len,.62,h-.3);
     put("observedSeamCornice",isPeach?"civicCream":"rust",0,len,h-.3,h);
    }else put("archiveNeutralWall","baseGray",0,len,0,h);
    continue;
   }
   const painted=f.style==="peach";
   put("observedPlinth",painted?"rust":"civicFoundation",0,len,0,.62);
   if(f.style==="red-white-gable"){
    put("observedBlindGable","rust",0,len*.63,.62,h);
    put("observedBlindGable","chalk",len*.63,len,.62,h);
    continue;
   }
   const bays=Math.max(1,Math.min(5,Math.round(len/3.36))),step=len/bays,crown=h-.3;
   const mode=s.baseFacadeLod,size=mode==="near"?meas.floors:mode==="mid"?6:4,dy=(crown-.62)/size;
   for(let j=0;j<bays;j++){
    const L=j*step,R=L+step;
    const red=(j+edge)%4===1, loggia=(j+edge)%4===2||bays===2&&j===0;
    const wall:Ink=painted?"kondratovoFivePeach":red?"rust":"chalk";
    put("observedVerticalPaint",wall,L,R,.62,crown);
    if(mode==="far")continue;
    for(let i=0;i<size;i++){
     const y=.62+i*dy,phase=(j*7+edge*3+i*5)%11;
     const m=step*(loggia?.075:.21),lo=L+m,hi=R-m;
     const low=y+dy*(loggia?.27:.22),high=y+dy*(loggia?.80:.68);
     if(loggia&&mode==="near")put("observedLoggiaTrim",phase===3?"observedLarch":"frame",lo-.04,hi+.04,low-.065,high+.065,.005);
     const glass:Ink=phase<=2?"glass3":phase===9?"skyGlass":"glass";
     put(loggia?"schematicLoggiaGlazing":"schematicWindowGlazing",glass,lo,hi,low,high,loggia&&mode==="near"?.009:.005);
    }
   }
   put("observedCornice",painted?"civicCream":"rust",0,len,crown,h);
  }
  return true;
 };
 return {draw,card:observedCard("perm-kondratovo-archive-"+id,name,"Пермь / Кондратово / северо-восток",
  "Целая исходная оболочка с двух смежных листов. Видимые уличные плоскости приближены по панорамам.",
  lod=>{const s=new Survey(lod);draw(s,undefined,true);return s.model({sourceGroup:id,sourceParts:2,maxHeightM:meas.wallHeightM,seamM:meas.seamM});})};
}
