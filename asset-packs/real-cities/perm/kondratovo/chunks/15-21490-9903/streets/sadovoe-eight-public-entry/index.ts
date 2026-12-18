import type {Survey,XYZ,Ink,XZ} from "../../../../../../construction/observed-model";
import source from "./source.json";
import geometry from "./entry.generated.json";
export {geometry as sadovoeEightPublicEntryGeometry,source as sadovoeEightPublicEntrySource};
export const sadovoeEightPublicEntryCells=["x1-z-4","x2-z-4"] as const;
type Kind="apron"|"turf";
const cells:Readonly<Record<string,Partial<Record<Kind,number[][][]>>>>=geometry.cells;
const inks:Readonly<Record<Kind,readonly [number,Ink,string]>>={
 apron:[.029,"pavement","observedAsphaltPublicForecourt"],
 turf:[.016,"roadsideTurf","photographedMunicipalVerge"],
};
const key="sadovoe.no8.entry", up:XYZ=[0,1,0];
const normal=(a:number,b:number):XYZ=>[Math.cos((a+b)/2),.15,Math.sin((a+b)/2)];
function planter(s:Survey,[x,z]:readonly number[],j:number){
 if(x===undefined||z===undefined)return;
 const at=(a:number,r:number,y:number):XYZ=>[x+Math.cos(a+j*.32)*r,y,z+Math.sin(a+j*.32)*r];
 const id=key+".planter"+j,count=s.lod==="near"?8:6;
 for(let k=0;k<count;k++){
  const a=k*2*Math.PI/count,b=(k+1)*2*Math.PI/count,n=normal(a+j*.32,b+j*.32);
  s.quad(id+".cast","octagonalCastConcretePlanter",k%3===0?"stone":"sill",at(a,.47,.073),at(b,.47,.073),at(b,.55,.60),at(a,.55,.60),n);
  s.quad(id+".rim","castPlanterRim","stone",at(a,.55,.60),at(b,.55,.60),at(b,.445,.60),at(a,.445,.60),up);
  s.tri(id+".soil","openPlanterSoil","soil",[x,.553,z],at(a,.483,.553),at(b,.483,.553),up);
 }
 const clumps=s.lod==="near"?13:6;
 for(let i=0;i<clumps;i++){
  const a=i*2.399,jitter=(i%3)*.039, r=.14+(i%4)*.060;
  const [a0,,b0]=at(a,r,0),leaf:Ink=i%3===0?"leaf3":"leaf";
  const tip:XYZ=[a0+.012*Math.sin(a),.737+jitter,b0+.014*Math.cos(a)];
  s.rod(id+".stem","planterStem",leaf,[a0,.554,b0],tip,.012,.008,4);
  const u:XZ=[Math.cos(a),Math.sin(a)],v:XZ=[-u[1],u[0]];
  if(i%3!==1)s.box(id+".petals","tinySeasonalFlower",i%3===0?"warmBand":"honey",tip,u,v,.078,.028,.052);
 }
}
export function drawSadovoeEightPublicEntry(s:Survey,cell?:string){
 let triangles=0,planters=0;
 for(const id of cell!==undefined?[cell]:sadovoeEightPublicEntryCells){
  const piece=cells[id];if(!piece)continue;
  for(const kind of ["apron","turf"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of piece[kind]??[]){if(a&&b&&c){s.tri(key+"."+kind+"."+id,part,ink,p(a),p(b),p(c),up);triangles++;}}
  }
  if(id==="x2-z-4"&&s.lod!=="far")for(const [i,p] of source.planters.entries()){planter(s,p,i);planters++;}
 }
 return {triangles,planters};
}
