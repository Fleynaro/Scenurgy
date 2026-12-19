import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import data from "./raduzhnaya-junction.generated.json";

type Tri=readonly [XZ,XZ,XZ];
type Bounds=readonly [number,number,number,number];
const cells=data.cells as unknown as Readonly<Record<string,readonly Tri[]>>;
const throughCells=data.through.cells as unknown as Readonly<Record<string,readonly Tri[]>>;
export function drawRaduzhnayaThrough(s:Survey,cell?:string,overview=false):number{
 let count=0;
 const v=(p:XZ):XYZ=>[p[0],.027,p[1]];
 for(const [owner,ts] of Object.entries(throughCells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   s.tri("kondratovo.kamskaya.raduzhnaya-through."+owner,"signedRaduzhnayaThroughRoad",overview?"vergeDirtTread":"raduzhnayaLocalGravel",v(a),v(b),v(c),[0,1,0]);
   count++;
  }
 }
 return count;
}
export const raduzhnayaJunctionEvidence=data;
export const raduzhnayaJunctionBounds=data.bounds as unknown as Readonly<Record<string,Bounds>>;
export function drawRaduzhnayaJunction(s:Survey,cell?:string,overview=false):number{
 const through=drawRaduzhnayaThrough(s,cell,overview);
 let count=0;
 const [x,z]=data.junctions.main.point;
 const v=(p:XZ):XYZ=>[p[0],.027,p[1]];
 // Same vertical convention as the existing Kamskaya geometry. This is a
 // separate unsealed road triangle set, not dirt painted on the arterial.
 for(const [owner,ts] of Object.entries(cells)){
  if(cell!==undefined&&owner!==cell)continue;
  for(const [a,b,c] of ts){
   const mx=(a[0]+b[0]+c[0])/3,mz=(a[1]+b[1]+c[1])/3,nearMouth=Math.hypot(mx-x!,mz-z!)<25;
   s.tri("kondratovo.kamskaya.raduzhnaya."+owner,nearMouth?"observedUnsealedRaduzhnayaMouth":"signedRaduzhnayaLocalRoad",
    overview?"vergeDirtTread":nearMouth?"raduzhnayaMouthGravel":"raduzhnayaLocalGravel",v(a),v(b),v(c),[0,1,0]);
   count++;
  }
 }
 if(overview)return count+through;
 const g=(v:XZ):XYZ=>[v[0],.024,v[1]];
 for(const [owner,ts] of Object.entries(data.verge as unknown as Readonly<Record<string,readonly Tri[]>>)){
  if(cell!==undefined&&cell!==owner)continue;
  for(const [a,b,c] of ts)s.tri("kondratovo.kamskaya.raduzhnaya-verge."+owner,"observedRaduzhnayaGrass","roadsideTurf",g(a),g(b),g(c),[0,1,0]);
 }
 // Only low clumps visible beside the mouth and the broad canopy on the
 // north edge of the opening. Nothing is placed along the unseen rear plots.
 if(cell===undefined||cell==="x-3-z11")for(const [i,[x,z,w,h]] of [
  [-255.6,1075.2,.82,1.02],[-257.1,1074.6,1.21,1.42],[-259.4,1073.4,1.64,1.81],
  [-260.9,1088.3,1.1,1.54],[-263.2,1088.6,1.71,2.50],[-264.67,1090.78,1.66,3.8],
  [-266.0,1091.4,1.7,3.45],[-267.41,1091.35,1.42,2.70],
 ].entries()){
  if(x===undefined||z===undefined||w===undefined||h===undefined)continue;
  const k="kondratovo.raduzhnaya.wooded-verge."+i,far=s.lod==="far";
  deciduousCrown(s,k,[x,h*.61,z],[w,h*.58,w*.71],i*1.41,i<3?"canopyOlive":"canopyFadedOchre",far);
  if(!far)deciduousCrown(s,k+".low",[x+.53,h*.42,z+.48],[w*.77,h*.3,w*.7],i*2.9,"canopyOlive",true);
 }
 return count;
}
