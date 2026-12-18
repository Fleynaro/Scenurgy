import {Survey,type Ink,type XYZ} from "../../../../../construction/observed-model";
import layout from "./layout.json";

export const suvorovaFrontageSource=layout;
export const suvorovaFrontageCells=Object.keys(layout.groups);
export const suvorovaFrontageCellBounds:Readonly<Record<string,readonly number[]>>=layout.bounds;
const data=layout.groups as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const profiles:Readonly<Record<string,{material:Ink;kind:string;y:number}>>={
 asphalt:{material:"roadWingTarmac",kind:"archivedSuvorovaCarriageway",y:.025},
 footway:{material:"footwayLinkPaving",kind:"archivedSuvorovaFootway",y:.052},
 verge:{material:"roadsideTurf",kind:"photographicSuvorovaVerge",y:.012},
};
const ids={asphalt:"13565979-11852634",footway:"6155426",verge:"east-visible-verge"} as const;
// Exact clipped plan, unchanged asphalt/footway level and a deliberately narrow photographed verge.
// This street package only adds infrastructure; the existing retail blocks/red-base residences are separate owners.
export function drawSuvorovaFrontage(s:Survey,activeGameCell?:string,overview=false){
 const count={roadTriangles:0,footwayTriangles:0,vergeTriangles:0};
 for(const [cell,layers] of Object.entries(data)){
  if(activeGameCell&&cell!==activeGameCell)continue;
  for(const [layer,triangles] of Object.entries(layers)){
   if(overview&&layer!=="asphalt")continue;
   const v=profiles[layer]!,key=ids[layer as keyof typeof ids],p=(a:number[]):XYZ=>[a[0]!/1000,v.y,a[1]!/1000];
   for(const [a,b,c] of triangles){
    s.tri(`suvorovaFrontage.${key}.${cell}`,v.kind,v.material,p(a!),p(b!),p(c!),[0,1,0]);
    if(layer==="asphalt")count.roadTriangles++;
    else if(layer==="footway")count.footwayTriangles++;
    else count.vergeTriangles++;
   }
  }
 }
 return count;
}
