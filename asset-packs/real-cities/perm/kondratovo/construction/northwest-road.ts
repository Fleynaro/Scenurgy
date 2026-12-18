import type {GalleryModel} from "@scenurgy/asset-sdk";
import {observedCard} from "../../../construction/observed-model";
import {archiveDistrict} from "../area/draw";
import type {AreaFeature,AreaTile} from "../area/types";
type Piece={owner:string;feature:AreaFeature};
/** Inspection-only road cards share the same source tape and normal-generating path as the
 * assembled district, including its original per-class nominal width and physical end bevels.
 * They never place another copy over the main road. Width, sidewalks, parking capacity and
 * turn directions must not be inferred simply because a centreline is present. */
export function northwestRoad(id:string,pieces:readonly Piece[]){
 const pts=pieces.flatMap(p=>p.feature.lines?.flat()??[]);
 if(!pts.length||pieces.some(p=>p.feature.id!==id||p.feature.kind!=="road"))throw Error("Invalid road owner "+id);
 const ext=(i:0|1)=>(Math.min(...pts.map(p=>p[i]))+Math.max(...pts.map(p=>p[i])))*.005;
 const cx=ext(0),cz=ext(1);
 const byTile=new Map<string,AreaFeature[]>();for(const p of pieces){const list=byTile.get(p.owner)??[];list.push(p.feature);byTile.set(p.owner,list);}
 const t:AreaTile[]=[...byTile].map(([key,streets])=>({key,available:true,sourceCount:streets.length,buildings:[],streets}));
 const buildSurveyed=():GalleryModel=>archiveDistrict(t,new Set(),false,undefined,false);
 const card=observedCard("perm-kondratovo-road-"+id,"Кондратово · дорога "+id,"Пермь / Кондратово / Дороги",
   "Отдельный участок из архива, в метрах 1:1. Улица уже присутствует в общей сцене.",
   ()=>{const m=buildSurveyed();return {meshes:m.meshes.map(g=>({...g,positions:g.positions.map((p,i)=>i%3===0?p-cx:i%3===2?p-cz:p)})),
      facts:{sourceRoad:id,sourceFragments:pieces.length,sourceClass:pieces[0]!.feature.cls,worldCentreEastM:cx,worldCentreNorthM:cz,source:"Selected archive line; width by class (not surveyed)"}};});
 return {card,sourceRoad:id,buildSurveyed,alreadyInDistrict:true as const};
}
