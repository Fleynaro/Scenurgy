import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedCard,Survey} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export type PodlesnayaPanelId=keyof typeof source.homes;
export const podlesnayaNorthPanelSource=source, podlesnayaNorthPanelMetrics=baked;
type Ranges=Readonly<Record<string,readonly (readonly number[])[]>>;
type Faces=Readonly<Record<string,{style:string}>>;
const up:XYZ=[0,1,0];
export function panelResidence(id:PodlesnayaPanelId,name:string){
 const key="kondratovo.podlesnayaNorth."+id,r=source.homes[id],out=baked.owners[id],faces=r.faces as Faces,visible=out.edges as Ranges;
 const draw=(s:Survey,cell?:string,card=false):boolean=>{
  if(cell!==undefined&&cell!==out.cell)return false;
  const [e,n,E,N]=out.bounds,ox=card?(e!+E!)*.5:0,oz=card?(n!+N!)*.5:0;
  const point=(p:readonly number[],h:number):XYZ=>[p[0]!-ox,h,p[1]!-oz];
  const roof=card?out.cardRoof:out.cityRoof,mode=s.baseFacadeLod;
  for(const [a,b,c] of roof)
   s.tri(key+".roof","archivePanelRoof","weatheredAnthraciteRoof",point(a!,r.wallTopM),point(b!,r.wallTopM),point(c!,r.wallTopM),up);
  const ring=r.ring.slice(0,-1),H=r.wallTopM;
  const wind=Math.sign(ring.reduce((acc,p,i)=>{
   const q=ring[(i+1)%ring.length]!;
   return acc+p[0]!*q[1]!-q[0]!*p[1]!;
  },0));
  for(const [edge,a] of ring.entries()){
   const b=ring[(edge+1)%ring.length]!,e=b[0]!-a[0]!,n=b[1]!-a[1]!,len=Math.hypot(e,n);
   if(len<.001)continue;
   const ex=e/len,ez=n/len,nx=wind*ez,nz=-wind*ex,normal:XYZ=[nx,0,nz];
   const F=(x:number,y:number,d=0):XYZ=>[a[0]!-ox+x*ex+d*nx,y,a[1]!-oz+x*ez+d*nz];
   const ranges=card?[[0,len]]:visible[edge]??[];
   // The short archive seam connectors between two known fronts inherit the
   // same panel finish only at that artificial seam. Ordinary hidden ends do not.
   const prev=faces[(edge+ring.length-1)%ring.length],next=faces[(edge+1)%ring.length];
   const atWeld=(p:readonly number[])=>r.bridge.some(q=>p[0]===q[0]&&p[1]===q[1]);
   const direct=faces[edge];
   const patch=!direct&&len<.049&&atWeld(a)&&atWeld(b)&&prev?.style===next?.style&&prev;
   const f=direct||patch;
   let index=0;
   const part=key+".edge."+edge;
   for(const [v,w] of ranges){
    const lower=v!,upper=w!;
    const place=(tag:string,ink:Ink,x:number,X:number,y:number,Y:number,d=0)=>{
     const l=Math.max(x,lower),h=Math.min(X,upper);
     if(h-l<.001||Y-y<.001)return;
     s.quad(part+"."+tag+"."+index++,tag,ink,F(l,y,d),F(h,y,d),F(h,Y,d),F(l,Y,d),normal);
    };
    if(!f){place("neutralArchivePanel","baseGray",0,len,0,H);continue;}
    const court=f.style==="court",paint:Ink=court?"panelConcrete":"pale";
    const plinth=.71,top=H-.26;
    place("observedPanelPlinth","civicFoundation",0,len,0,plinth);
    place("observedAggregatePaint",paint,0,len,plinth,top);
    place("observedCornice",paint,0,len,top,H);
    if(patch||mode==="far") continue;
    const cols=Math.max(2,Math.min(14,Math.round(len/3.5))),u=len/cols,rows=mode==="near"?r.floors:6,g=(top-plinth)/rows;
    for(let i=0;i<rows;i++){
     const y=plinth+i*g;
     if(mode==="near"&&i>0)
      place("observedPanelJoint","sill",0,len,y-.021,y+.021,.003);
     for(let j=0;j<cols;j++){
      const left=j*u,right=left+u,slot=(j+(edge%4))%6;
      const loggia=slot===2||slot===3,stair=slot===5&&court;
      const margin=u*(loggia?.078:stair?.13:.247),L=left+margin,R=right-margin;
      const ph=(i*17+j*11+edge*7)%13;
      const a=y+g*(loggia?.34:stair?.48:.245),b=y+g*(loggia?.84:stair?.72:.719);
      const frame:Ink=ph===7&&loggia?"observedLarch":"frame";
      if(loggia)place("observedBalconySpandrel",ph===5?"sill":"chalk",L,R,y+.07,a+.006,.004);
      if(mode==="near"){
       if(loggia||i===0)place("observedWindowFrame",frame,L-.032,R+.032,a-.032,b+.032,.006);
       if(j>0&&i===Math.floor(rows/2))place("observedVerticalPanelJoint","sill",left-.019,left+.019,plinth,top,.003);
      }
      const glass:Ink=ph<=2?"glass3":ph>=10?"skyGlass":"glass";
      place(loggia?"schematicPanelLoggia":"schematicPanelWindow",glass,L,R,a,b,.012);
     }
    }
   }
  }
  return true;
 };
 return {draw,card:observedCard("perm-kondratovo-archive-"+id,name,"Пермь / Кондратово / северо-восток",
  "Архивная геометрия жилого корпуса и приближённые наружные фасады по панорамам.",
  lod=>{const s=new Survey(lod);draw(s,undefined,true);return s.model({sourceGroup:id,sourceFragments:r.parts.length,maxHeightM:r.wallTopM,seamM:r.seamM});})};
}
