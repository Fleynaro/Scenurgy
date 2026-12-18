import {courtyardCrownCoverage} from "./leaf-coverage";
import {drawNorthwestPlayPlanting} from "./planting";
import {type GalleryModel,type GalleryMesh} from "@scenurgy/asset-sdk";
import {parseSymbol} from "@scenurgy/contracts";
import {Survey,observedCard,type LOD,type XZ} from "../../../../../construction/observed-model";
import {sourcePoint} from "../../../coords";
import {nativeModel} from "../../../native-frame";
import east from "./209585.json";import west from "./209586.json";
import {drawEastFixtures} from "./east";import {drawWestFixtures} from "./west";
import {at,up,y0} from "./equipment";
export const northwestPlaygrounds={"209585":east,"209586":west} as const;
export type PlaygroundId=keyof typeof northwestPlaygrounds;
export const playgroundIds=["209585","209586"] as const;
export const playgroundRing=(id:PlaygroundId):XZ[]=>northwestPlaygrounds[id].rawRingUV.map(([u,v])=>sourcePoint(9902,u!,v!,21490,15));
/** Read archive polygon vertices directly. Concavity at 209585 rules out a simple
 * centroid fan; only fitted triangles inside the source are drawn. A local extension
 * derived from public street photos is explicitly clipped OFF the archive polygon. */
export function drawNorthwestPlayground(s:Survey,id:PlaygroundId){
 const q=playgroundRing(id),rec=northwestPlaygrounds[id],base="nw.play.s"+id;
 for(const [a,b,c] of rec.triangleVertexIndices)s.tri(base+".archiveGround","surveyedPlaySurface","soil",at(q[a!]!,y0),at(q[b!]!,y0),at(q[c!]!,y0),up);
 for(const tri of rec.estimatedApronTrianglesENU){const t=tri.map(p=>at([p[0]!,p[1]!],y0));s.tri(base+".observedApron","estimatedPlaygroundGround","soil",t[0]!,t[1]!,t[2]!,up);}
 if(id==="209585")drawEastFixtures(s);else drawWestFixtures(s);
}
function palette(m:GalleryMesh):GalleryMesh{if(m.material==="real-cities:soil")return {...m,material:"real-cities:kondratovoPlayCompactedEarth",color:[.50,.444,.353],stock:"stone",stockStrength:.36,roughness:.985};if(m.material==="real-cities:courtyardPaver")return {...m,material:"real-cities:kondratovoPlayLooseSand",stock:"stone",stockStrength:.21,color:[.718,.621,.468],roughness:.984,...(m.surfaces?{surfaces:m.surfaces.map(r=>({...r,substance:parseSymbol("real-cities:sand","/real-cities")}))}:{})};if(m.material==="real-cities:yellow")return {...m,color:[.901,.737,.136]};return m;}
/** Unmirrored, real metre ENU for the existing streaming provider. Each site
 * belongs to a different cell; every fixture stays with its original yard. */
export function buildNorthwestYardPlay(lod:LOD,cell:string):GalleryModel{
 const s=new Survey(lod),ids=playgroundIds.filter(id=>northwestPlaygrounds[id].placementCell===cell);
 for(const id of ids){drawNorthwestPlayground(s,id);drawNorthwestPlayPlanting(s,id);}return {meshes:s.model().meshes.map(m=>courtyardCrownCoverage(palette(m),lod)),facts:{publicPlaygrounds:ids.length}};
}
export function northwestPlaygroundCard(id:PlaygroundId){
 const label=id==="209585"?"Двор с детским домиком":"Двор с каруселью";
 return observedCard("perm-kondratovo-public-play-"+id,label,"Пермь / Кондратово / Дворы","Public playground on its mapped ground, with separate estimated details from street views.",lod=>{
  const q=playgroundRing(id),cx=q.reduce((n,p)=>n+p[0],0)/q.length,cz=q.reduce((n,p)=>n+p[1],0)/q.length,s=new Survey(lod);drawNorthwestPlayground(s,id);
  const local=s.model().meshes.map(palette).map(m=>({...m,positions:m.positions.map((p,i)=>i%3===0?p-cx:i%3===2?p-cz:p)}));
  return nativeModel({meshes:local,facts:{sourcePlayground:id,worldCentreEastM:cx,worldCentreNorthM:cz,photoStations:northwestPlaygrounds[id].photoStations.length}});
 });}

