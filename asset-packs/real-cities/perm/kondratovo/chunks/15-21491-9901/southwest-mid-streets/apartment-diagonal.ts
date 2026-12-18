import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import source from "./apartment-diagonal.generated.json";

const cell="x6-z10";
const data=source.cells[cell];
const coords=[...data.drive.flat(),...data.lawn.flat(),...data.curbs.flat()];
const xs=coords.map(p=>p[0]!),zs=coords.map(p=>p[1]!);
export const southwestApartmentDiagonalBounds={
 [cell]:[Math.min(...xs)-.075,Math.min(...zs)-.075,Math.max(...xs)+.075,Math.max(...zs)+.075],
} as const;
export const southwestApartmentDiagonalEvidence=Object.freeze({
 ...source.metrics,tile:source.tile,axis:source.axis,lawn:source.lawn,witnesses:source.witnesses,
});
/** Render only the visible public interface. The open diagonal shares both
 * boundaries with already emitted 2298974 at the same grade. It is not a
 * duplicate polygon, a height guess, or a claim about driveability controls. */
export function drawSouthwestApartmentDiagonal(s:Survey,id?:string):number{
 if(id!==undefined&&id!==cell)return 0;
 let n=0;
 for(const [triangles,kind,ink,y] of [[data.drive,"sourceDiagonal2298978","roadWingTarmac",.027],[data.lawn,"sourceLawn2261426","roadsideTurf",.043]] as const){
  for(const [a,b,c] of triangles){
   const at=(p:number[]):XYZ=>[p[0]!,y,p[1]!];
   s.tri("kondratovo.vodoprovodnaya.apartmentCourt."+kind,kind,ink as Ink,at(a!),at(b!),at(c!),[0,1,0]);
   n++;
  }
 }
 for(const [i,line] of data.curbs.entries())for(const [j,b] of line.entries()){
  const a=line[j-1];if(!a)continue;
  const dx=b[0]!-a[0]!,dz=b[1]!-a[1]!,l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],v:XZ=[-u[1],u[0]];
  if(l<.065)continue;
  s.box("kondratovo.vodoprovodnaya.apartmentCourt.visibleLawnCurb."+i+"."+j,"lowCurb","sill",[(a[0]!+b[0]!)/2,.072,(a[1]!+b[1]!)/2],u,v,l,.112,.12);
  n++;
 }
 return n;
}
