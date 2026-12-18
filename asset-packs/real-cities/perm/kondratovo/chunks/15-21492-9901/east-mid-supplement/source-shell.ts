import {Survey,observedCard,type XYZ} from "../../../../../construction/observed-model";
import {archiveOwner as measuredOwner} from "../east-mid-archive/source-shell";

interface Source {id:string;parts:{id:string;h:number|null;minH:number;polys:{rings:number[][][];roof:number[]}[]}[]}

/** The map vector page need not publish a height. Preserve that plan without
 * promoting the MapToGame display fallback to a claimed architectural height. */
export function archiveOwner(src:Source){
 const measured=src.parts.flatMap(p=>p.h===null?[]:[{...p,h:p.h}]);
 if(measured.length===src.parts.length)return measuredOwner({id:src.id,parts:measured});
 if(measured.length!==0)throw Error("Keep measured and missing-height parts distinct");
 const points=src.parts.flatMap(p=>p.polys.flatMap(s=>s.rings.flat()));
 const xy=(axis:number)=>points.map(p=>p[axis]!/100);
 const axisCenter=(a:number[])=>.5*(Math.min(...a)+Math.max(...a));
 const cx=axisCenter(xy(0)),cz=axisCenter(xy(1));
 function draw(s:Survey,center=false){
  // 13 mm clears the ground z-buffer; every triangle remains horizontal.
  const pos=(p:number[]):XYZ=>[p[0]!/100-(center?cx:0),.013,p[1]!/100-(center?cz:0)];
  for(const p of src.parts) for(const [j,g] of p.polys.entries()){
   const pts=g.rings.flat();
   const id="archiveEastSupplement."+src.id+"."+p.id+"."+j+".plan";
   for(let i=0;i<g.roof.length;i+=3)s.tri(id,"archiveFootprint","stone",pos(pts[g.roof[i]!]!),pos(pts[g.roof[i+1]!]!),pos(pts[g.roof[i+2]!]!),[0,1,0]);
  }
  return {sourceGroup:src.id,sourcePartCount:src.parts.length,missingHeightParts:src.parts.length,sourceFrame:"perm-kondratovo-enu-v1"};
 }
 const card=observedCard("perm-kondratovo-archive-"+src.id,"Кондратово · "+src.id,"Пермь / Кондратово / Дома","Исходный контур; высота в архиве не указана.",lod=>{const s=new Survey(lod);return s.model(draw(s,true));});
 return {place:(s:Survey,_mode?:"panorama"|"archive",_detail?:boolean)=>draw(s),card};
}
