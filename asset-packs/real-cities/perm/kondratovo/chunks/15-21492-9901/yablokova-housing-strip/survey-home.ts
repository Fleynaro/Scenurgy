import type {GalleryValues} from "@scenurgy/asset-sdk";
import {observedCard,Survey,type XYZ,type XZ} from "../../../../../construction/observed-model";

import {baseFacadeStyle,paintBaseFacade} from "../../../construction/base-facade";
import {shkolnayaCoarsePanorama} from "./coarse-panorama";
import {drawObservedShkolnayaFacade} from "./shkolnaya-observed-facades";
import {drawKrasavinskayaEastHouse} from "../observed-krasavinskaya-east-house";
import {drawObservedArtemyevskayaTower} from "./artemyevskaya-observed-towers";

type Geometry = readonly (readonly number[])[];
type Polygon = {ring:Geometry;top:Geometry;};
type Fragment = {tile:string;index:number;vectorSha256:string;minHeightM:number;polygons:readonly Polygon[];physicalWallRuns:readonly Geometry[]};
export type HomeSource = {id:string;labels:readonly string[];archiveEntranceCount:number;
 parts:readonly {id:string;heightM:number|null;fragments:readonly Fragment[]}[]};
export type Bounds=readonly [number,number,number,number];

/** One compound archive identity and one owner, even when the footprint spans
 * source pages or several 96m streaming cells. Source slices are continuous roof
 * polygons triangulated by the MapToGame roof algorithm (earcut); only the API-confirmed physical exterior runs can cast walls. */
export function surveyHome(source:HomeSource){
 const points=source.parts.flatMap(p=>p.fragments.flatMap(f=>f.polygons.flatMap(g=>g.ring)));
 const x=points.map(p=>p[0]!),z=points.map(p=>p[1]!);
 const exact=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)] as const;
 const cx=(exact[0]+exact[2])/2,cz=(exact[1]+exact[3])/2;
 const cell=`x${Math.floor(cx/96)}-z${Math.floor(cz/96)}`;
 // Wall vertices may include already split points and also need conservative bounds.
 const actual=[...points,...source.parts.flatMap(p=>p.fragments.flatMap(f=>f.physicalWallRuns.flat()))];
 const xs=actual.map(p=>p[0]!),zs=actual.map(p=>p[1]!);
 const bounds:Bounds=[Math.min(...xs)-.0002,Math.min(...zs)-.0002,Math.max(...xs)+.0002,Math.max(...zs)+.0002];
 const prefix="kondratovo."+source.id,evidence=shkolnayaCoarsePanorama[source.id];
 const signed:Readonly<Record<string,readonly XZ[]>>={
  "1562720968":[[879.3931,1131.7066],[912.444,1089.1529],[900.688,1155.5105],[895.62079,1111.08416],[905.45037,1144.08797]], // Last point: signed courtyard entrance 3092193.
  "4556209091":[[1001.3462,1044.1136],[1025.4792,981.883]], // Signed source 2918320 and 2918318.
  "1562720972":[[975.0007,1073.3013],[995.623,1089.49],[1020.6867,1109.2102]],
 };
 const entries=signed[source.id]??[];
 function emit(s:Survey,local=false,detailed=false,observed=true){
  let windows=0,modeledEntrances=0,observedWalls=0;
  const pos=(p:readonly number[],y:number):XYZ=>[p[0]!-(local?cx:0),y,p[1]!-(local?cz:0)];
  for(const [pi,part] of source.parts.entries())for(const [fi,fragment] of part.fragments.entries()){
   const h=part.heightM!==null&&part.heightM>0?part.heightM:undefined,y=h??.013,tag=prefix+".p"+pi+".f"+fi;
   const style=detailed&&h?baseFacadeStyle(source.id,h,Math.max(exact[2]-exact[0],exact[3]-exact[1]),source.id==="4555975471"?"urban-public":"urban-residential",evidence):undefined;
   for(const [j,g] of fragment.polygons.entries())for(const [a,b,c] of g.top)
    s.tri(tag+".roof."+j,h?"archiveRoof":"unmeasuredFootprint",h?style?.roof??"roof":"stone",
     pos(g.ring[a!]!,y),pos(g.ring[b!]!,y),pos(g.ring[c!]!,y),[0,1,0]);
   if(!h)continue; // Unknown elevation is a footprint, never a speculative volume.
   // API wall chains follow the archived boundary. Preserve their orientation.
   for(const [j,run] of fragment.physicalWallRuns.entries())for(let k=1;k<run.length;k++){
    const a=run[k-1]!,b=run[k]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz);
    if(l<1e-5)continue;
    const n:XYZ=[-dz/l,0,dx/l],floor=fragment.minHeightM;
    if(style){
     const pa=pos(a,0),pb=pos(b,0);
     const matches=entries.flatMap(([x,z])=>{
      // Door is a schematic surface marker for the signed point, not copied photography.
      const ex=x-a[0]!,ez=z-a[1]!,at=(ex*dx+ez*dz)/l,away=Math.abs(ex*n[0]+ez*n[2]);
      return away<.95&&at>.65&&at<l-.65?[at]:[];
     });
     const wall={key:source.id+".p"+pi+".f"+fi+"."+j+"."+k,id:tag+".w"+j+"."+k,a:[pa[0],pa[2]],b:[pb[0],pb[2]],outward:[n[0],n[2]],floor,height:h,entries:matches} as const;
     const cut=observed?drawObservedShkolnayaFacade(s,wall)??drawObservedArtemyevskayaTower(s,wall)??drawKrasavinskayaEastHouse(s,wall):undefined;
     if(cut){observedWalls+=cut.observed;windows+=cut.windows;modeledEntrances+=cut.entrances;continue;}
     const painted=paintBaseFacade(s,{id:tag+".w"+j+"."+k,a:[pa[0],pa[2]],b:[pb[0],pb[2]],outward:[n[0],n[2]],bottom:floor,top:h,entriesAt:matches},style);
     windows+=painted.windowCount;modeledEntrances+=painted.schematicEntrances;
     continue;
    }
    s.quad(tag+".wall."+j+"."+k,"archiveWall","baseGray",pos(a,floor),pos(b,floor),pos(b,h),pos(a,h),n);
   }
  }
  return {sourceGroup:source.id,sourceParts:source.parts.length,archiveEntranceAnchors:source.archiveEntranceCount,
   modeledEntrances,observedWalls,maxM:Math.max(...source.parts.map(p=>p.heightM??0)),owner:cell,windows,evidence:detailed?evidence?.basis?"coarse-panorama":"schematic":"archive only"};
 }
 const build=(v:GalleryValues)=>{const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");return s.model(emit(s,true,v.facade==="base"||v.facade==="coarse",v.facade!=="coarse"));};
 const base=observedCard("perm-kondratovo-yablokova-shell-"+source.id,
  "Кондратово, жилой корпус "+source.id,"Пермь / Кондратово / Яблокова",
  "Архивный объём: исходный контур, положение и высоты частей. Фасады и входы не реконструированы.",lod=>build({lod}));
 return {source,cell,bounds,card:{...base,fields:[...base.fields,{key:"facade",kind:"select" as const,label:"Фасад",group:"Модель",options:[{value:"archive",label:"Исходная оболочка"},{value:"base",label:"Фасад по панораме"},{value:"coarse",label:"Первый проход"}]}],build},
  place:(s:Survey,gameCell?:string)=>gameCell===undefined||gameCell===cell?emit(s):undefined,
  placeBase:(s:Survey,gameCell?:string)=>gameCell===undefined||gameCell===cell?emit(s,false,true):undefined,
  placeCoarse:(s:Survey,gameCell?:string)=>gameCell===undefined||gameCell===cell?emit(s,false,true,false):undefined};
}
