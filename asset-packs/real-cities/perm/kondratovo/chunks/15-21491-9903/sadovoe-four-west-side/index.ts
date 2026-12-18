import type {Survey,XYZ,Ink,XZ} from "../../../../../construction/observed-model";
import {multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import type {AreaTile} from "../../../area/types";
import source from "./source.json";
import geometry from "./walk.generated.json";

export const sadovoeFourWestSideSource=source, sadovoeFourWestSideGeometry=geometry;
export const sadovoeFourWestSideCells=["x3-z-3","x3-z-4"] as const;
type Surface="road"|"walk"|"turf"|"curb";
const cells:Readonly<Record<string,Partial<Record<Surface,number[][][]>>>>=geometry.cells;
const inks:Readonly<Record<"road"|"walk"|"turf",readonly [number,Ink,string]>>={
 road:[.029,"roadWingTarmac","photographedAsphaltLaneEdge"],
 walk:[.063,"pavement","continuousWestFacadeWalk"],
 turf:[.016,"roadsideTurf","verifiedPlantedEntranceVerge"],
};
const key="sadovoe.no4.westSide", up:XYZ=[0,1,0];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const point=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
function curb(s:Survey,a:XZ,b:XZ,j:number){
 const dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[-u[1],u[0]],tag=key+".curb";
 // Same measured edge, shaded bevel from carriageway to the sidewalk. The
 // palette changes by cast section, not by game tile or number of samples.
 const at=(f:number,h:number,t:number):XYZ=>[a[0]+f*dx+t*n[0],h,a[1]+f*dz+t*n[1]];
 s.quad(tag,"roadFacingCurb","panelConcrete",at(0,.026,.057),at(1,.026,.057),at(1,.124,.057),at(0,.124,.057),[n[0],0,n[1]]);
 s.quad(tag+".top","castCurbCrown",j%13===7?"stone":"sill",at(0,.124,.057),at(1,.124,.057),at(1,.136,-.064),at(0,.136,-.064),up);
 s.quad(tag+".rear","walkFacingCurb","seamConcrete",at(0,.063,-.064),at(1,.063,-.064),at(1,.136,-.064),at(0,.136,-.064),[-n[0],0,-n[1]]);
}
function bin(s:Survey,[x,z]:XZ,i:number){
 const tag=key+".bin"+i, u:XZ=[1,0],v:XZ=[0,1],p=(dx:number,y:number,dz:number):XYZ=>[x+dx,y,z+dz];
 s.rod(tag+".stem","squareBinPost","shopCharcoal",p(0,.004,.094),p(0,.60,.094),.031,.028,5);
 s.box(tag+".base","greenRefuseBinFoot","weatheredGreenRoof",p(0,.34,0),u,v,.275,.073,.237);
 s.box(tag+".opening","darkBinInterior","black",p(0,.64,0),u,v,.237,.019,.209);
 for(const d of [-1,1]){
  s.box(tag+".end","greenRefuseBinSteelEnd","storefrontGreen",p(d*.132,.54,0),u,v,.019,.36,.25);
  s.box(tag+".side","greenRefuseBinSteelSide",d===i%2?"weatheredGreenRoof":"storefrontGreen",p(0,.54,d*.114),u,v,.258,.36,.019);
 }
 s.box(tag+".hood","greenRainHood","weatheredGreenRoof",p(0,.764,.024),u,v,.327,.055,.267);
}
/** Small low plants under the two centres actually visible on the photos.
 * The thin scatter leaves the existing grassy soil visible between stems. */
function flowers(s:Survey,[x,z]:XZ,i:number){
 const tag=key+".flowers"+i,n=s.lod==="near"?29:11;
 for(let j=0;j<n;j++){
  const a=2.39996*j+.87*i, r=Math.sqrt((j+.5)/n), px=x+Math.sin(a)*r*.20,pz=z+Math.cos(a)*r*.77;
  const h=.12+.16*((j*13%27)/27), p:XYZ=[px+.04*Math.sin(a),h,pz-.024*Math.cos(a)];
  s.rod(tag+".stem","shortPlantedStem","leaf2",[px,.016,pz],p,.006,.003,4);
  const u:XZ=[Math.cos(a),Math.sin(a)],v:XZ=[-u[1],u[0]];
  if(j%4!==0)s.box(tag+".bloom","smallFlowerHead",j%5===1?"marketRoseFascia":"chalk",p,u,v,.052,.022,.042);
  if(s.lod==="near"){
   const t:XYZ=[px+.09*u[0],h*.8,pz+.09*u[1]];
   s.tri(tag+".leaf","lowGardenLeaf","leaf3",[px,.043,pz],t,[px+.041*v[0],h*.57,pz+.041*v[1]],up);
  }
 }
}
export function drawSadovoeFourWestSide(s:Survey,cell?:string){
 let triangles=0,sections=0,trees=0,bins=0,flowerBeds=0;
 for(const id of cell!==undefined?[cell]:sadovoeFourWestSideCells){
  const piece=cells[id];if(!piece)continue;
  for(const kind of ["road","walk","turf"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of piece[kind]??[]){if(a&&b&&c){s.tri(key+"."+kind+"."+id,part,ink,p(a),p(b),p(c),up);triangles++;}}
  }
  for(const [i,[a,b]] of (piece.curb??[]).entries())if(a&&b){curb(s,point(a),point(b),i+(id==="x3-z-4"?35:0));sections++;}
  for(const [i,t] of source.landscape.entries()){
   const at=point(t.tree);if(cellAt(...at)!==id)continue;
   multiStemDeciduous(s,key+".tree"+i,{at,spread:point(t.size),height:t.h,crownBase:i===2?2.45:1.55,
     stems:i===2?3:2,phase:.81+i*.98,seed:483+i*271,drift:[-.16,.19]});
   trees++;
  }
  if(s.lod!=="far")for(const [i,f] of source.flowers.entries()){const at=point(f);if(cellAt(...at)===id){flowers(s,at,i);flowerBeds++;}}
  if(s.lod!=="far")for(const [i,b] of source.bins.entries()){const at=point(b);if(cellAt(...at)===id){bin(s,at,i);bins++;}}
 }
 return {triangles,sections,trees,bins,flowerBeds};
}

/** Visual-only treatment of the four observed pedestrian mouths. Their
 * source records remain in the archive and their graph is not altered.
 * Apply only alongside drawSadovoeFourWestSide, never in archive mode. */
export function sadovoeFourWestSideTiles(tiles:readonly AreaTile[]):readonly AreaTile[]{
 const masked=new Set(Object.keys(source.walkFlareWidths));
 return tiles.map(t=>t.key!=="15/21491/9903"||!t.streets.some(f=>f.kind==="walk"&&masked.has(f.id))?t:
   {...t,streets:t.streets.filter(f=>f.kind!=="walk"||!masked.has(f.id))});
}
