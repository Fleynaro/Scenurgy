import type {GalleryValues} from "@scenurgy/asset-sdk";
import {observedCard,Survey,type Ink,type LOD,type XYZ,type XZ} from "../../../../../construction/observed-model";
import source from "./yablokova-six.source.json";

export const yablokovaSixSource = source;
const ring:XZ[] = source.fragment.ring.map(([x,z])=>[x!,z!]);
const height=source.heightM;
const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]);
const exact=[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)] as const;
const center:XZ=[(exact[0]+exact[2])/2,(exact[1]+exact[3])/2];
const owner=`x${Math.floor(center[0]/96)}-z${Math.floor(center[1]/96)}` as const;
export const yablokovaSixCells=[owner] as const;
// All raised plates have a larger lateral inset than their surface offset.
// Outward-round for renderer float32 conversion at district-scale coordinates.
export const yablokovaSixCellBounds={ [owner]:[exact[0]-.00008,exact[1]-.00008,exact[2]+.00008,exact[3]+.00008] as const };
type Mode="archive"|"panorama";
const id="kondratovo."+source.id;
const gold:[[number,number,number],...[number,number,number][]]=[
 [.15,.10,1.08],[.36,.10,1.55],[.64,.09,1.69],[.85,.13,1.04],[.18,.19,1.36],
 [.51,.19,1.66],[.75,.22,1.03],[.37,.28,1.41],[.62,.31,.93],[.76,.36,1.27],
 [.48,.42,1.2],[.70,.47,.89],[.58,.57,1.08],[.80,.64,.78],[.72,.75,1.03],[.87,.82,.62],
];
/** Exact fixed ENU shell / roof. Surface fit is derived only on the two
 * elevations seen from public streets. A missing entrance is not inferred. */
function make(d:Survey,mode:Mode,local=false){
 const origin:XZ=local?center:[0,0],world=(p:XZ,y:number):XYZ=>[p[0]-origin[0],y,p[1]-origin[1]];
 for(const [a,b,c] of source.fragment.roofTriangles)
  d.tri(id+".roof","roof","roof",world(ring[a!]!,height),world(ring[b!]!,height),world(ring[c!]!,height),[0,1,0]);
 let bays=0;
 for(let side=0;side<ring.length;side++){
  const a=ring[side]!,b=ring[(side+1)%ring.length]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l,n:XYZ=[-dz,0,dx],pre=id+".s"+side+".";
  const pos=(u:number,y:number,offset:number):XYZ=>[a[0]-origin[0]+dx*u+n[0]*offset,y,a[1]-origin[1]+dz*u+n[2]*offset];
  const plate=(tag:string,kind:string,ink:Ink,u:number,v:number,lo:number,hi:number,offset:number)=>
   d.quad(pre+tag,kind,ink,pos(u,lo,offset),pos(v,lo,offset),pos(v,hi,offset),pos(u,hi,offset),n);
  const supported=side===19||side<=8;
  plate("body","wall",mode==="archive"?"stone":side===19?"baseGray":supported?"chalk":"baseGray",0,l,0,height,0);
  if(mode==="archive"||!supported)continue;
  if(l>2)plate("plinth","plinth","seamConcrete",.14,l-.14,.03,1.18,.032);
  if(side===19){
   // Approximate broad ochre shapes only, no trace copied from the neighbouring
   // tower. Paint fades upward and has no specular/baked highlights.
   for(const [i,[at,rise,r]] of gold.entries()){
    if(d.lod==="far"&&i%2===1)continue;
    const u=.18+r+(l-.36-2*r)*at, y=rise*height;
    // At the visible end shapes read as contiguous faceted patches, not outlined rings.
    const corners=Array.from({length:6},(_,k)=>{const angle=(k+.5)*Math.PI/3;return pos(u+Math.cos(angle)*r,y+Math.sin(angle)*r,.015+i*.0008);});
    for(let k=1;k<5;k++)d.tri(pre+"paint."+i,"paintedPanel",i%5===1?"mustardPanel":"yablokovaMuralGold",corners[0]!,corners[k]!,corners[k+1]!,n);
   }
   continue;
  }
  if(side%2!==0)continue; // real projecting returns between the strip bays
  const projected=side===2||side===6;
  // Long central recess contains glazing to either side of a pale core;
  // two measured projecting blocks instead carry the continuous silver strips.
  const ranges = side===4?[[.04,.37],[.65,.96]]:projected?[[.025,.975]]:[[.08,.77]];
  for(const [k,[left,right]] of ranges.entries()){
   const lo=Math.max(.16,l*left!),hi=Math.min(l-.16,l*right!);bays++;
   plate("recess."+k,"glazingReveal",projected?"glass3":"glass2",lo,hi,1.25,height-.86,.041);
   // Count inferred from visible repetition with the signed 48m envelope;
   // not presented as a verified cadastral floor count.
   for(let f=0;f<16;f++){
    const y=1.28+f*2.88,tag=k+"."+f;
    if(d.lod!=="far")plate("glass."+tag,"loggiaGlazing",projected?(f%5===1?"skyGlass":"glass3"):(f%4===0?"glass":"glass2"),lo+.10,hi-.10,y+.52,y+2.47,.054);
    plate("course."+tag,"balconySlab",projected?"baseGray":"zinc",lo,hi,y+.02,y+(projected?.67:.39),.072);
    if(d.lod==="near"){
     for(let j=1;j<=4;j++){const u=lo+(hi-lo)*j/5;plate("frame."+tag+"."+j,"windowMullion",projected?"frame":"zinc",u-.035,u+.035,y+.63,y+2.48,.085);}
     plate("rail."+tag,"windowTransom","zinc",lo+.04,hi-.04,y+1.49,y+1.545,.083);
    }
   }
  }
  if(d.lod!=="far"&&side===4)for(let f=0;f<16;f++){
   const y=1.99+f*2.88;plate("coreWindow."+f,"window","smokeGlass",l*.48,l*.54,y,y+1.61,.045);
  }
 }
 return {group:source.id,archiveHeightM:height,registeredEntrances:source.registeredEntrances,
  visibleBays:bays,stationCount:source.stationIds.length,owner,appearance:mode};
}
export function drawKondratovoYablokovaSix(d:Survey,cell?:string,mode:Mode="panorama"){
 if(cell!==undefined&&cell!==owner)return;
 return make(d,mode);
}
function model(v:GalleryValues){const lod:LOD=v.lod==="far"?"far":v.lod==="mid"?"mid":"near",d=new Survey(lod);
 return d.model(make(d,v.heightMode==="archive"?"archive":"panorama",true));}
const base=observedCard("perm-kondratovo-yablokova-6","Кондратово, Яблокова, дом №6","Пермь / Кондратово / Яблокова",
 "Жилой дом с полосами лоджий и расписанным торцом. Контур и высота архивные; видимые фасады сверены по трём уличным панорамам.",lod=>model({lod}));
export const yablokovaSix={card:{...base,fields:[...base.fields,{key:"heightMode",kind:"select" as const,label:"Источник",group:"Модель",options:[
 {value:"panorama",label:"Фасады по панорамам"},{value:"archive",label:"Исходная оболочка"}]}],build:model}};
