import type {GalleryValues} from "@scenurgy/asset-sdk";
import {observedCard,Survey,type XYZ} from "../../../../../construction/observed-model";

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
 const prefix="kondratovo."+source.id;
 function emit(s:Survey,local=false){
  const pos=(p:readonly number[],y:number):XYZ=>[p[0]!-(local?cx:0),y,p[1]!-(local?cz:0)];
  for(const [pi,part] of source.parts.entries())for(const [fi,fragment] of part.fragments.entries()){
   const h=part.heightM!==null&&part.heightM>0?part.heightM:undefined,y=h??.013,tag=prefix+".p"+pi+".f"+fi;
   for(const [j,g] of fragment.polygons.entries())for(const [a,b,c] of g.top)
    s.tri(tag+".roof."+j,h?"archiveRoof":"unmeasuredFootprint",h?"roof":"stone",
     pos(g.ring[a!]!,y),pos(g.ring[b!]!,y),pos(g.ring[c!]!,y),[0,1,0]);
   if(!h)continue; // Unknown elevation is a footprint, never a speculative volume.
   // API wall chains follow the archived boundary. Preserve their orientation.
   for(const [j,run] of fragment.physicalWallRuns.entries())for(let k=1;k<run.length;k++){
    const a=run[k-1]!,b=run[k]!,dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz);
    if(l<1e-5)continue;
    const n:XYZ=[-dz/l,0,dx/l],floor=fragment.minHeightM;
    s.quad(tag+".wall."+j+"."+k,"archiveWall","baseGray",pos(a,floor),pos(b,floor),pos(b,h),pos(a,h),n);
   }
  }
  return {sourceGroup:source.id,sourceParts:source.parts.length,archiveEntranceAnchors:source.archiveEntranceCount,
   modeledEntrances:0,maxM:Math.max(...source.parts.map(p=>p.heightM??0)),owner:cell,evidence:"archive only"};
 }
 const build=(v:GalleryValues)=>{const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");return s.model(emit(s,true));};
 const base=observedCard("perm-kondratovo-yablokova-shell-"+source.id,
  "Кондратово, жилой корпус "+source.id,"Пермь / Кондратово / Яблокова",
  "Архивный объём: исходный контур, положение и высоты частей. Фасады и входы не реконструированы.",lod=>build({lod}));
 return {source,cell,bounds,card:{...base,build},place:(s:Survey,gameCell?:string)=>gameCell===undefined||gameCell===cell?emit(s):undefined};
}
