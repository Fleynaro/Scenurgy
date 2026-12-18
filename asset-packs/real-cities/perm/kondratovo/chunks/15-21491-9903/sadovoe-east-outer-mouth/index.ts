import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {deciduousCrown,multiStemDeciduous} from "../../../../../construction/multi-stem-deciduous";
import source from "./source.json";
import geometry from "./surface.generated.json";

export const sadovoeEastOuterMouthEvidence=source, sadovoeEastOuterMouthGeometry=geometry;
const cells=geometry.cells as Readonly<Record<string,Partial<Record<"road"|"grass"|"dirt",number[][][]>>>>;
const curbs=geometry.curbs as Readonly<Record<string,number[][][]>>;
export const sadovoeEastOuterMouthCells=[...new Set([...Object.keys(cells),...Object.keys(curbs)])].sort();
const key="sadovoe.eastOuter",up:XYZ=[0,1,0];
const cellAt=(e:number,n:number)=>"x"+Math.floor(e/96)+"-z"+Math.floor(n/96);
const to=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const inks={
 road:[.026,"roadWingTarmac","exactArchiveOuterDriveAndObservedApronTarmac"],
 grass:[.015,"roadsideTurf","originalCornerGrassAndPhotographedLowVerge"],
 dirt:[.031,"vergeDirtTread","observedCompactedEarthSideApproach"],
} as const satisfies Record<string,readonly [number,Ink,string]>;
function curb(s:Survey,k:number,a:XZ,b:XZ){
 const e=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(e,z),u:XZ=[e/l,z/l],n:XZ=[-u[1],u[0]],tag=key+".curb"+k;
 const at=(d:number,h:number,t:number):XYZ=>[a[0]+u[0]*d+n[0]*t,h,a[1]+u[1]*d+n[1]*t];
 const h=.104+(k%7===2?.007:0);
 s.quad(tag+".face","roundedPublicJunctionCurbFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,h,.057),at(0,h,.057),[n[0],0,n[1]]);
 s.quad(tag+".top","bevelledConcreteReturnCurb",k%9===1?"stone":"sill",at(0,h,.057),at(l,h,.057),at(l,h+.013,-.064),at(0,h+.013,-.064),up);
 s.quad(tag+".back","roundedPublicJunctionCurbBack","seamConcrete",at(0,.014,-.064),at(l,.014,-.064),at(l,h+.013,-.064),at(0,h+.013,-.064),[-n[0],0,-n[1]]);
}
function foliage(s:Survey,row:readonly number[],k:number,north:boolean){
 const [x,z,r,h]=row;if(x===undefined||z===undefined||r===undefined||h===undefined)return;
 const id=key+".planted."+k;
 if(north&&k===1){
  // Separate low conical ornamental planting visible at the north return.
  s.rod(id+".trunk","lowConiferTrunk","bark",[x,.012,z],[x,h*.96,z],.085,.024,6);
  for(let i=0;i<5;i++){
   const height=h*(.12+i*.135),r0=r*(1-.143*i);
   s.rod(id+".whorl"+i,"individualConiferWhorl",i%2===0?"canopyCool":"canopyOlive",[x,height,z],[x,height+h*.37,z],r0,r0*.15,s.lod==="near"?11:7);
  }
  return;
 }
 if(h>=2.4){
  // Keep the photographed tall shrub visibly grounded in its island.
  multiStemDeciduous(s,id,{at:[x,z],spread:[r*.80,r*.73],height:h,crownBase:.39,stems:3+(k%2),
   phase:.89*k,seed:104+k*17,drift:[Math.cos(k)*.11,Math.sin(k)*.09]});
  return;
 }
 const N=s.lod==="near"?7:s.lod==="mid"?5:3;
 deciduousCrown(s,id,[x,h*.46,z],[r*.71,h*.40,r*.66],k,"canopyOlive");
 for(let j=0;j<N;j++){
  const a=2.39996*j+.81*k,d=.17+r*.17*(j%3),xx=x+Math.sin(a)*d,zz=z+Math.cos(a)*d*.84,y=h*(.36+.10*(j%6));
  s.rod(id+".stem","streetfrontShrubStem","bark",[x,.012,z],[xx,y,zz],.018,.009,s.lod==="near"?5:4);
  deciduousCrown(s,id,[xx,y,zz],[r*(.46+(j%3)*.040),h*.24,r*.47],a,j%5===3?"canopyFadedOchre":j%3===0?"canopyCool":"canopyOlive",true);
 }
}
export function drawSadovoeEastOuterMouth(s:Survey,activeGameCell?:string){
 let road=0,grass=0,dirt=0,sections=0,gardenMasses=0;
 const painted=activeGameCell?[activeGameCell]:sadovoeEastOuterMouthCells;
 for(const id of painted){
  for(const kind of ["road","grass","dirt"] as const){
   const [height,ink,part]=inks[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of cells[id]?.[kind]??[])if(a&&b&&c){
    s.tri(key+"."+kind+"."+id,part,ink,p(a),p(b),p(c),up);
    if(kind==="road")road++;if(kind==="grass")grass++;if(kind==="dirt")dirt++;
   }
  }
  for(const [k,[a,b]] of (curbs[id]??[]).entries())if(a&&b){curb(s,k,to(a),to(b));sections++;}
  for(const [j,lane] of [source.northBankEyes,source.southBankEyes].entries())
   for(const [i,p] of lane.entries())if(cellAt(...to(p))===id){foliage(s,p,i+j*20,j===0);gardenMasses++;}
 }
 return {road,grass,dirt,sections,gardenMasses};
}