import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedCard,Survey} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export type GreyPanelId=keyof typeof source.houses;
export const greyPanelSource=source, greyPanelBake=baked;
type Ranges=Readonly<Record<string,readonly (readonly number[])[]>>;
export function greyPanelHome(id:GreyPanelId,name:string) {
 const key="kondratovo.podlesnayaGrey."+id,r=source.houses[id],data=baked.owners[id],faces=r.faces as Record<string,unknown>,edges=data.edge as Ranges;
 function draw(s:Survey,cell?:string,card=false):number {
  if(cell!==undefined&&cell!==data.cell)return 0;
  const [e,n,E,N]=data.bounds,ox=card?(e!+E!)*.5:0,on=card?(n!+N!)*.5:0, H=r.heightM,kind=s.baseFacadeLod;
  const at=(p:readonly number[],h:number):XYZ=>[p[0]!-ox,h,p[1]!-on];
  for(const [a,b,c] of card?data.cardRoof:data.cityRoof)
   s.tri(key+".roof","flatArchiveRoof","weatheredAnthraciteRoof",at(a!,H),at(b!,H),at(c!,H),[0,1,0]);
  const ring=r.ring.slice(0,-1);
  const orient=Math.sign(ring.reduce((v,p,i)=>{
   const q=ring[(i+1)%ring.length]!;return v+p[0]!*q[1]!-q[0]!*p[1]!;
  },0));
  for (const [i,a] of ring.entries()) {
   const b=ring[(i+1)%ring.length]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz);
   if(L<.001)continue;
   const ex=dx/L,ez=dz/L,nx=orient*ez,nz=-orient*ex,normal:XYZ=[nx,0,nz];
   const p=(x:number,y:number,d=0):XYZ=>[a[0]!-ox+x*ex+nx*d,y,a[1]!-on+x*ez+nz*d];
   const part=key+".edge."+i;let j=0;
   for(const [start,stop] of card?[[0,L]]:edges[i]??[]){
    const panel=(name:string,mat:Ink,x:number,X:number,y:number,Y:number,d=0)=>{
     const l=Math.max(x,start!),q=Math.min(X,stop!);
     if(q-l<.001||Y-y<.001)return;
     s.quad(part+"."+name+"."+j++,name,mat,p(l,y,d),p(q,y,d),p(q,Y,d),p(l,Y,d),normal);
    };
    if(!faces[i]){panel("unverifiedArchiveWall","baseGray",0,L,0,H);continue;}
    const south=id==="1594678536";
    const plinth=.93,top=H-.28;
    panel("observedAggregateSlab",south?"panelConcrete":"stone",0,L,plinth,H);
    panel("observedConcreteBase","civicFoundation",0,L,0,plinth);
    for(const k of south?[.27,.68]:[.25,.78])
     panel("observedPalerLoggiaStack","chalk",L*(k-.091),L*(k+.091),plinth,top,.005);
    if(kind==="far")continue;
    const cols=south?14:13,u=L/cols,rows=kind==="near"?r.floors:6,g=(top-plinth)/rows;
    for(let i=0;i<rows;i++){
     const y=plinth+i*g;
     if(kind==="near"&&i>0)panel("panelJoint","sill",0,L,y-.015,y+.015,.006);
     for(let j=0;j<cols;j++){
      const m=(j+.5)/cols,stack=(south?[.27,.68]:[.25,.78]).some(t=>Math.abs(t-m)<.09);
      const ph=(i*17+j*7+(south?2:11))%19,x=(j+(stack?.065:.23))*u,X=(j+1-(stack?.065:.23))*u;
      const a=y+g*(stack?.36:.265),b=y+g*(stack?.83:.742);
      const material:Ink=ph<5?"glass2":ph>14?"skyGlass":"glass";
      if(stack)panel("mixedLoggiaLowerPanel",ph===5?"sill":ph===11?"observedLarch":"chalk",x,X,y+.09,a+.009,.010);
      if(kind==="near"&&((i+j)%3===1||stack))panel("originalLightWindowTrim","frame",x-.028,X+.028,a-.034,b+.034,.013);
      panel(stack?"observedSlabLoggiaGlazing":"schematicPanelWindow",material,x,X,a,b,.018);
     }
    }
   }
  }
  return 1;
 }
 const card=observedCard("perm-kondratovo-archive-"+id,name,"Пермь / Кондратово / северо-восток",
  "Архивная геометрия без сдвига, видимый панельный фасад по панорамам. Точный рисунок окон и незаснятое окружение не утверждаются.",
  lod=>{const s=new Survey(lod);draw(s,undefined,true);return s.model({sourceGroup:id,sourceFragments:1,maxHeightM:r.heightM,observedFaces:Object.keys(faces).length});});
 return {draw,card};
}
