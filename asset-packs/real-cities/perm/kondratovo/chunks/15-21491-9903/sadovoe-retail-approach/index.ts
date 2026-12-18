import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import {multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import {drawSadovoeGrayKiosk} from "./gray-kiosk";
import layout from "./surface.generated.json";
import source from "./source.json";

export const sadovoeRetailApproachEvidence=source, sadovoeRetailApproachGeometry=layout;
export const sadovoeRetailApproachCell="x4-z-4";
const key="sadovoe.retailApproach",up:XYZ=[0,1,0];
const ink={
 walk:[.056,"footwayLinkPaving","observedShopApproachFromArchive"],
 dirt:[.031,"vergeDirtTread","observedRoughShortParkLink"],
 apron:[.029,"roadWingTarmac","unmarkedObservedTradeApron"],
 grass:[.015,"roadsideTurf","originalShopSideGreenBands"],
} as const satisfies Record<string,readonly [number,Ink,string]>;
export function drawSadovoeRetailApproach(s:Survey,id:string=sadovoeRetailApproachCell){
 if(id!==sadovoeRetailApproachCell)return {apron:0,walk:0,dirt:0,grass:0,kioskFacets:0,trees:0};
 for(const k of ["walk","dirt","apron","grass"] as const){
  const [height,pigment,part]=ink[k],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
  for(const [a,b,c] of layout.triangles[k])if(a&&b&&c)s.tri(key+"."+k,part,pigment,p(a),p(b),p(c),up);
 }
 for(const [k,[x,n,r,h]] of source.trees.entries()){
  if(x===undefined||n===undefined||r===undefined||h===undefined)continue;
  multiStemDeciduous(s,key+".birch"+k,{at:[x,n],spread:[r,r*.87],height:h,crownBase:.68+k*.11,phase:.81+k*2.08,seed:207+k*31,stems:k===0?4:3,drift:[-.15+k*.12,-.12]});
 }
 const kioskFacets=drawSadovoeGrayKiosk(s);
 return {apron:layout.triangles.apron.length,walk:layout.triangles.walk.length,dirt:layout.triangles.dirt.length,grass:layout.triangles.grass.length,kioskFacets,trees:source.trees.length};
}
