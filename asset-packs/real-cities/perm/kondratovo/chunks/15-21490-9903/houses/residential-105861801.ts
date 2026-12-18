import type {GalleryModel} from "@scenurgy/asset-sdk";
import {Survey,observedCard,type LOD,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import record from "./residential-105861801.source.json";import type {ArchiveBuilding} from "../../../area/types";
import type {CM} from "../../../area/types";
import {drawRedResidenceObservedWall,redResidenceStudy} from "./fourteen-observed-frontages";
import type {HeightMode} from "./vertical-survey";
export const redResidenceId="105861801";
/** Three aligned outdoor panoramas A/G/H show this particular red block behind №6A.
 * The neighbouring mixed ochre building has a different identity. Its balconies and
 * mass are never given to this address. The interior courtyard and rear retain a
 * simpler inferred finish; the source polygon, including courtyard recess, is exact. */
const group=record as unknown as ArchiveBuilding;
if(!group||group.parts.length!==1)throw Error("Missing surveyed red residential shell");
const part=group.parts[0]!,height=part.h;
if(height===null)throw Error("Missing source elevation for outer red residence");
const H=height;
const pts=part.polys.flatMap(shape=>shape.rings[0]??[]);
const center:XZ=[(Math.min(...pts.map(p=>p[0]))+Math.max(...pts.map(p=>p[0])))/200,(Math.min(...pts.map(p=>p[1]))+Math.max(...pts.map(p=>p[1])))/200];
export function drawRedResidence(d:Survey,centred=false,mode:HeightMode="panorama"){
 const c=centred?center:[0,0],at=(p:CM,y:number):XYZ=>[p[0]/100-c[0]!,y,p[1]/100-c[1]!];
 let facadeRows=0;
 for(const [pi,poly] of part.polys.entries()){
  const base="red"+redResidenceId+".p"+pi,verts=[...poly.rings.flat(),...(poly.extra??[])];
  for(let j=0;j<poly.roof.length;j+=3)d.tri(base+".roof","roof","roof",at(verts[poly.roof[j]!]!,H),at(verts[poly.roof[j+1]!]!,H),at(verts[poly.roof[j+2]!]!,H),[0,1,0]);
  for(const [ri,r] of poly.rings.entries()){
   let signed=0;for(let j=0;j<r.length;j++){const a=r[j]!,b=r[(j+1)%r.length]!;signed+=a[0]*b[1]-a[1]*b[0];}
   const out=Math.sign(signed)*(ri===0?1:-1);
   for(let j=0;j<r.length;j++){
    const a=r[j]!,b=r[(j+1)%r.length]!,u=at(a,0),v=at(b,0),len=Math.hypot(v[0]-u[0],v[2]-u[2]);if(len<.06)continue;
    const dir:XZ=[(v[0]-u[0])/len,(v[2]-u[2])/len],n:XZ=[dir[1]*out,-dir[0]*out],id=base+".e"+j;
    const xyz=(x:number,y:number,off=0):XYZ=>[u[0]+dir[0]*x+n[0]*off,y,u[2]+dir[1]*x+n[1]*off],
     quad=(sub:string,kind:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,offset=0)=>d.quad(id+"."+sub,kind,ink,xyz(x0,y0,offset),xyz(x1,y0,offset),xyz(x1,y1,offset),xyz(x0,y1,offset),[n[0],0,n[1]]);
    quad("brick","wall","russet",0,len,0,H);
    if(mode==="panorama"&&pi===0&&ri===0){
      const reviewed=drawRedResidenceObservedWall({edge:j,length:len,height:H,lod:d.lod,
        rect:(name,kind,ink,left,right,bottom,top,depth)=>quad("photo."+name,kind,ink,left,right,bottom,top,depth),
        box:(name,kind,ink,u,y,width,height,depth)=>d.box(id+".photo."+name,kind,ink,
          xyz(u,y,depth*.5),dir,n,width,height,depth),
      });
      if(reviewed!==undefined){facadeRows+=reviewed;continue;}
    }
    // North-facing five-metre returns on each leg carry the conspicuous light bay of glazing.
    // G/H also resolve the dark individual windows beside those stacks. The narrow
    // side reveals stay solid; no rows projected around corners or across the court.
    const northerly=n[1]>.68,photoEnd=northerly&&len>=4.5&&len<=5.55,photoSide=n[0]>.70&&len>15,
     windowable=len>5.8||photoEnd;
    if(!windowable)continue;
    const floors=7,cols=photoEnd?4:Math.max(1,Math.floor(len/(photoSide?3.75:4.3))),slot=len/cols;
    if(photoEnd){
      quad("facePanel","balcony","baseGray",.12,len-.12,.9,H-.12,.045);
    }
    for(let f=0;f<floors;f++){
     const y=.76+f*(H-.18)/floors,w=photoEnd?Math.min(1.04,slot-.15):Math.min(1.48,.5*slot),hh=photoEnd?1.61:1.43;
     if(photoEnd){quad("course"+f,"balcony","chalk",.13,len-.13,y-.35,y-.09,.060);facadeRows++;}
     for(let k=0;k<cols;k++){
       const x=slot*(k+.5),q="r"+f+".w"+k,ink:Ink=(f*5+k*3+j)%9===0?"skyGlass":(f+k)%5===1?"glass2":"smokeGlass";
       if(d.lod!=="far")quad(q+"rim","frame",photoEnd?"chalk":"sill",x-w/2-.065,x+w/2+.065,y-.055,y+hh+.065,photoEnd?.075:.055);
       quad(q,"window",ink,x-w/2,x+w/2,y,y+hh,photoEnd?.11:.085);
       if(d.lod==="near"&&photoEnd)quad(q+"divide","frame","frame",x-.022,x+.022,y,y+hh,.145);
     }
    }
   }
  }
 }
 return {sourceGroup:redResidenceId,nominalRoofMetres:H,photoVisibleLightLoggiaRows:facadeRows,...(mode==="panorama"?{facadeStations:redResidenceStudy.stations.length}:{}),quality:mode==="panorama"?"Street facades matched at six public stations; rear and courtyard provisional":"Exterior matched in three panoramas; unobserved courtyard finish inferred"};
}
const redCard=observedCard("perm-kondratovo-residence-105861801","Д. 14 · краснокирпичный корпус","Пермь / Кондратово / Дома",
 "Внутри этого контура карта однозначно указывает №14; улица отдельно не подписана. П-образный корпус за №6А на южном виде. Местоположение и высота 21 м из карты; светлые лоджии и красный кирпич подтверждены тремя панорамами.",
 (lod:LOD):GalleryModel=>{const d=new Survey(lod);return d.model(drawRedResidence(d,true));});
/** One catalog owner; Archive and Panorama retain identical identity and plan. */
export const redResidenceCard={...redCard,
  fields:[...redCard.fields,{key:"heightMode",label:"Источник",group:"Модель",kind:"select" as const,
    options:[{value:"panorama",label:"Фасады по панорамам"},{value:"archive",label:"Исходный Archive"}]}],
  build:(v:Parameters<typeof redCard.build>[0])=>{
    const d=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");
    return d.model(drawRedResidence(d,true,v.heightMode==="archive"?"archive":"panorama"));
  },
};
