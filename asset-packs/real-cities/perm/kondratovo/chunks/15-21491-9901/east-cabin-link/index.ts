import type {Survey,XYZ,Ink} from "../../../../../construction/observed-model";
import {eastPassageBlueCabin} from "../southwest-mid-archive/g4625803333";
import {eastPassagePaleCabin} from "./g6985070910";
import source from "./source.generated.json";
type Box=readonly [number,number,number,number];
const boxes:Record<string,Box>={"x9-z8":[887.35,810.35,891.57,813]};
type Layer=Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
const grounds=source.cells as Layer;
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri){
 const [x,z]=xy as [number,number],old=boxes[id];
 boxes[id]=old?[Math.min(old[0],x),Math.min(old[1],z),Math.max(old[2],x),Math.max(old[3],z)]:[x,z,x,z];
}
export const eastCabinLinkBounds=Object.freeze(boxes);
export const eastCabinLinkCards=[eastPassageBlueCabin.card,eastPassagePaleCabin.card] as const;
export const eastCabinLinkEvidence=source.sources;
export function drawEastCabinLink(s:Survey,id?:string,showBuildings=true,detail=true):number{
 for(const [cell,p] of Object.entries(grounds)){
  if(id!==undefined&&cell!==id)continue;
  for(const [k,tris] of Object.entries(p)){
   const stock:Ink=k==="observedRuts"?"soil":k==="foregroundGrass"?"roadsideTurf":"vergeDirtTread";
   if(k==="observedRuts"&&(!detail||s.lod==="far"))continue;
   const y=k==="observedRuts"?.031:k==="foregroundGrass"?.017:.024;
   for(const [a,b,c] of tris){
    const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
    s.tri("kondratovo.eastCabinLink."+k+"."+cell,k,stock,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(!showBuildings||(id!==undefined&&id!=="x9-z8"))return 0;
 // The blue cabin is drawn by its existing southwest bulk owner, not here.
 eastPassagePaleCabin.place(s,detail?"panorama":"archive");
 return 1;
}
