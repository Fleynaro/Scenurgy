import {observedCard,Survey,type LOD} from "../../../../../../../construction/observed-model";
import {archiveDistrict} from "../../../../../area/draw";
import type {AreaFeature,AreaTile} from "../../../../../area/types";
import {nativeModel,obliqueCamera} from "../../../../../native-frame";
export interface CurbsideSource {readonly title:string;readonly lengthM:number;readonly labelId:string|null;readonly main:AreaFeature;readonly context:readonly AreaFeature[];readonly center:readonly[number,number];}
/** Six independently owned physical roads, not extra roads for the district. The district
 * already consumes these exact source IDs. Context is only an individually inspectable
 * crop of measured surrounding map pieces; never a new junction or a parking claim. */
export function streetCard(source:CurbsideSource,photoDetail?:(s:Survey)=>void) {
 const build=(lod:LOD)=>{
  const northSurvey:AreaTile={key:"15/21490/9903",available:true,sourceCount:1,buildings:[],streets:[source.main,...(lod==="far"?[]:source.context)]};
  const meshes=[...archiveDistrict([northSurvey],new Set(),false,undefined,false).meshes];
  if(photoDetail&&lod!=="far"){const s=new Survey(lod);photoDetail(s);meshes.push(...s.model().meshes);}
  const [x,z]=source.center;
  const local=meshes.map(m=>{const p=m.positions.slice();for(let i=0;i<p.length;i+=3){p[i]=p[i]!-x;p[i+2]=p[i+2]!-z;}return {...m,positions:p};});
  const native=nativeModel({meshes:local,facts:{"Map road ID":source.main.id,"Mapped centreline (m)":source.lengthM,"Context surface fragments":lod==="far"?0:source.context.length,"Geometry":"Full measured centreline; road width is a class estimate. No fabricated road paint or stalls."}});
  return {...native,stage:{profile:"landscape" as const,floor:"earth" as const,sky:"day" as const,camera:obliqueCamera(local[0]!)}};
 };
 return {source,card:observedCard("perm-kondratovo-sc-road-"+source.main.id,source.title,"Пермь / Кондратово / 15-21490-9903 / Дороги", "Вся исходная ось проезда 1:1, включая повороты. Ближний план показывает примыкающие картографированные поверхности; ширина задана по классу.",build)};
}
