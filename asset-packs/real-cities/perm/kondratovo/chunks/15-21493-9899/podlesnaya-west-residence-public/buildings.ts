import type {Ink,XYZ} from "../../../../../construction/observed-model";
import {observedCard,Survey} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";

export type PodlesnayaWestId=keyof typeof source.houses;
export const podlesnayaWestSource=source, podlesnayaWestBake=baked;
type Point=(x:number,y:number,d?:number)=>XYZ;

export function westOwner(id:PodlesnayaWestId,name:string) {
 const key="kondratovo.podlesnayaWest."+id, r=source.houses[id], data=baked.owners[id];
 const residential=id==="105862297", faces=r.faces as Readonly<Record<string,{style:string}>>;
 function draw(s:Survey,cell?:string,card=false):number {
  if(cell!==undefined&&cell!==data.cell)return 0;
  const [e,n,E,N]=data.bounds,ox=card?(e!+E!)*.5:0,on=card?(n!+N!)*.5:0;
  const at=(p:readonly number[],h:number):XYZ=>[p[0]!-ox,h,p[1]!-on];
  const H=r.heightM,kind=s.baseFacadeLod;
  for(const [a,b,c] of data.roof)
   s.tri(key+".roof","flatArchiveRoof","weatheredAnthraciteRoof",at(a!,H),at(b!,H),at(c!,H),[0,1,0]);
  const ring=r.ring.slice(0,-1);
  const orient=Math.sign(ring.reduce((v,p,i)=>{
   const q=ring[(i+1)%ring.length]!;return v+p[0]!*q[1]!-q[0]!*p[1]!;
  },0));
  for (const [i,a] of ring.entries()) {
   const b=ring[(i+1)%ring.length]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,L=Math.hypot(dx,dz);
   if(L<.001)continue;
   const ex=dx/L,ez=dz/L,nx=orient*ez,nz=-orient*ex,normal:XYZ=[nx,0,nz];
   const p:Point=(x,y,d=0)=>[a[0]!-ox+x*ex+nx*d,y,a[1]!-on+x*ez+nz*d];
   const style=faces[i]?.style, part=key+".edge."+i;
   let j=0;
   const panel=(name:string,mat:Ink,x:number,X:number,y:number,Y:number,d=0)=>{
    if(X-x<.001||Y-y<.001)return;
    s.quad(part+"."+name+"."+j++,name,mat,p(x,y,d),p(X,y,d),p(X,Y,d),p(x,Y,d),normal);
   };
   if(!style){panel("unverifiedArchiveWall","baseGray",0,L,0,H);continue;}
   const lower=residential?.64:.52,top=H-.28;
   const brick=style==="brick"||style==="tower";
   const paint:Ink=residential?(style==="street"?"civicCream":"chalk"):(brick?"rust":"civicCream");
   panel("sourceReconstructedMasonry",paint,0,L,lower,H);
   panel("observedFoundation",residential?"rust":"sill",0,L,0,lower);
   if(kind==="far")continue;
   const count=kind==="near"?r.floors:Math.min(r.floors,residential?6:4), gap=(top-lower)/count;
   const cols=Math.max(1,Math.min(residential?20:13,Math.round(L/(residential?3.55:2.7)))), width=L/cols;
   for(let f=0;f<count;f++){
    const y=lower+f*gap;
    if(!residential&&!brick)panel("observedPaleApricotRibbon","pale",0,L,y+.03,y+gap*.23,.004);
    if(residential&&kind==="near"&&f>0)panel("panelJoint","sill",0,L,y-.014,y+.014,.004);
    for(let k=0;k<cols;k++){
     const ph=(i*17+f*11+k*5)%17;
     const balcony=residential&&width>2.65&&(
      i===15?k%6===2||k%6===3:i===17?k===0:style==="street"&&(k+i)%4===1);
     const narrow=!residential&&brick;
     const u=k*width;
     let x=u+width*(balcony?.075:narrow?.34:.24),X=u+width*(balcony?.925:narrow?.66:.76);
     const a=y+gap*(balcony?.37:.265),b=y+gap*(balcony?.82:.728);
     if(balcony&&kind==="near"&&i===15){
      // Rounded panel loggias are modelled shallow, from the silhouette of the documented
      // facade. This deliberately does not move the archived core or create an interior.
      const bend=(X-x)*.16,d=.22;
      const frame:Ink=ph===7?"observedLarch":"frame", glass:Ink=ph<5?"glass2":ph>12?"skyGlass":"smokeGlass";
      const corners:[[number,number],[number,number],[number,number],[number,number]]=[[x,0],[x+bend,d],[X-bend,d],[X,0]];
      for(let t=0;t<3;t++){
       const [l,ld]=corners[t]!,[h,hd]=corners[t+1]!;
       const facet=(name:string,mat:Ink,y0:number,y1:number)=>s.quad(part+"."+name+"."+j++,name,mat,p(l,y0,ld+.018),p(h,y0,hd+.018),p(h,y1,hd+.018),p(l,y1,ld+.018),normal);
       facet("observedCurvedBalconyApron",frame,y+.065,a+.013);
       facet("observedCurvedBalconyGlass",glass,a,b);
      }
      continue;
     }
     if(balcony)panel("observedBalconyApron","frame",x,X,y+.065,a+.013,.009);
     const glass:Ink=ph<3?"glass2":ph>14?"skyGlass":"glass";
     if(kind==="near"&&!balcony&&(f<1||(!residential&&k%3===0)))panel("windowFrame","frame",x-.039,X+.039,a-.041,b+.041,.007);
     panel(balcony?"observedGlazedLoggia":"schematicWindow",glass,x,X,a,b,.018);
    }
   }
  }
  return 1;
 }
 const card=observedCard("perm-kondratovo-archive-"+id,name,"Пермь / Кондратово / северо-восток",
  "Архивная геометрия без сдвига, видимые фасады по панорамам. Точный рисунок окон и незаснятое окружение не утверждаются.",
  lod=>{const s=new Survey(lod);draw(s,undefined,true);return s.model({sourceGroup:id,sourceFragments:1,maxHeightM:r.heightM,observedFaces:Object.keys(faces).length});});
 return {draw,card};
}
