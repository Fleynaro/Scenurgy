import {Survey,observedCard,type XYZ,type XZ} from "../../../../../construction/observed-model";
import {sceneFrame,outside} from "./source-frame";
import source from "./g6342070266.source.json";
export const podiumSource=source,podiumFrame=sceneFrame(source);
const {a,ownerCell,origin}=podiumFrame;
const id="kondratovo.vodoprovodnaya.podium."+source.id;
function form(s:Survey,local:boolean,detailed:boolean){
 const at=(p:XZ,h:number):XYZ=>[p[0]-(local?origin[0]:0),h,p[1]-(local?origin[1]:0)];
 let bays=0;
 for(const [i,f] of source.parts[0]!.fragments.entries()){
  const h=source.parts[0]!.heightM,k=id+"."+i;
  for(const [p,g] of f.polygons.entries())for(const [x,y,z] of g.top)
   s.tri(k+".cap."+p,"sourceRoof","roof",at(a(g.ring[x!]!),h),at(a(g.ring[y!]!),h),at(a(g.ring[z!]!),h),[0,1,0]);
  for(const [j,l] of f.walls.entries())for(let m=1;m<l.length;m++){
   const x=a(l[m-1]!),y=a(l[m]!),wid=Math.hypot(y[0]-x[0],y[1]-x[1]);if(wid<.002)continue;
   const n=outside(x,y,f.polygons.map(g=>g.ring)),u:XZ=[(y[0]-x[0])/wid,(y[1]-x[1])/wid],no:XYZ=[n[0],0,n[1]],ng=k+".wall."+j+"."+m;
   const from=(x0:number,h:number,d=0):XYZ=>at([x[0]+x0*u[0]-n[0]*d,x[1]+x0*u[1]-n[1]*d],h);
   const patch=(tag:string,ink:"shopCharcoal"|"sill"|"seamConcrete"|"glass2"|"baseGray",l:number,r:number,b:number,t:number,d=0)=>{
    if(r-l>1e-5&&t-b>1e-5)s.quad(ng+"."+tag,tag,ink,from(l,b,d),from(r,b,d),from(r,t,d),from(l,t,d),no);
   };
   const front=detailed&&i===1&&j===0&&[1,3,7].includes(m)&&wid>4.5;
   patch("basePlinth","seamConcrete",0,wid,0,.15);
   patch("charcoalBrick","shopCharcoal",0,wid,2.52,h);
   patch("continuousCoping","sill",0,wid,2.31,2.52);
   if(!front||s.lod==="far"){patch("charcoalBrick","shopCharcoal",0,wid,.15,2.31);continue;}
   // Glazed-looking public frontage without assuming exact entrances:
   // occupy only three street-facing shell sections, no props inside.
   const count=Math.max(1,Math.round(wid/4.5)),w=wid/count;
   for(let j=0;j<count;j++){
    const l=j*w,r=l+w,lo=l+w*.24,hi=r-w*.24;
    patch("charcoalPier","shopCharcoal",l,lo,.15,2.31);
    patch("charcoalPier","shopCharcoal",hi,r,.15,2.31);
    patch("charcoalBrick","shopCharcoal",lo,hi,.15,.43);
    patch("darkGlazedBay","glass2",lo,hi,.43,2.31,.04);
    if(s.lod==="near")patch("slenderMullion","baseGray",(lo+hi)*.5-.032,(lo+hi)*.5+.032,.43,2.31,.025);
    bays++;
   }
  }
 }
 return {sourceGroup:source.id,sourceFragments:2,maximumHeightM:3,publicGlazedBays:bays,archiveEntranceCount:0};
}
export function drawPodium(s:Survey,cell?:string,detailed=true){if(cell!==undefined&&cell!==ownerCell)return;return form(s,false,detailed);}
export const podiumCard=observedCard("perm-kondratovo-vodoprovodnaya-podium","Кондратово / Водопроводная / стилобат","Пермь / Кондратово / Водопроводная",
 "Общий трёхметровый подиум квартала. Видимый ряд тёмного остекления, светлый пояс; внутри пусто, двери не заявлены.",lod=>{const s=new Survey(lod);return s.model(form(s,true,true));});