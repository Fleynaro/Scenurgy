import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import bake from "./generated.json";

type Box=readonly [number,number,number,number];
type Plant=Readonly<{owner:string;id:string;at:readonly number[];h:number;r:number;seed:number;reach:number;clearanceM:number}>;
const cells:Readonly<Record<string,Readonly<Record<string,number[][][]>>>>=bake.cells;
const props=Object.entries(bake.plant as Readonly<Record<string,Plant>>);
const byCell=new Map<string,(typeof props)[number][]>();
for(const prop of props){const key=prop[1].owner,q=byCell.get(key);if(q)q.push(prop);else byCell.set(key,[prop]);}
export const krasavinskayaSouthHedgeBounds=bake.bounds as unknown as Readonly<Record<string,Box>>;
export const krasavinskayaSouthHedgeEvidence={
 newM2:bake.newM2,retained:bake.retained,bands:bake.hedgeBands,plantCount:props.length,noNewAccess:bake.noNewAccess,
};
const up:XYZ=[0,1,0];
const p=(a:number[],y:number):XYZ=>[a[0]!/1000,y,a[1]!/1000];
const pulse=(j:number)=>.5+.5*Math.sin(j*23.511+2.736);
const prefix="kondratovo.krasavinskaya.southHedge.";

function hedge(d:Survey,key:string,e:Plant){
 const [x,z]=e.at as readonly [number,number],{r,h,seed}=e,lod=d.wholeDistrictPreview?d.baseFacadeLod:d.lod;
 const far=lod==="far",near=lod==="near",phase=seed*2.399963,reach=r;
 const ink:Ink=seed%9===1?"canopyFadedOchre":seed%6===3?"canopyCool":"canopyOlive";
 // The fork starts inside its supporting lawn. Individual branch shapes are
 // procedural estimates, while the allowable crown envelope is prechecked.
 const origin:XYZ=[x,.012,z],fork:XYZ=[x+.10*r*Math.cos(phase),.38*h,z+.085*r*Math.sin(phase)];
 if(!far)d.rod(key+".base","hedgeRootStem","bark",origin,fork,.034,.021,near?6:5);
 deciduousCrown(d,key,[x,.61*h,z],[reach*.78,.35*h,reach*.69],phase,ink,far);
 if(far)return;
 for(let j=0;j<(near?3:2);j++){
  const a=phase+j*2.0944,w=.30+.08*pulse(seed+j),u=x+w*r*Math.cos(a),v=z+w*r*Math.sin(a),y=h*(.49+.26*pulse(seed+2*j));
  const top:XYZ=[u,y,v],start:XYZ=j===1?origin:fork;
  d.rod(key+".stem"+j,"hedgeBranch","bark",start,top,j===1?.027:.019,.008,near?5:4);
  const local:Ink=j===1&&seed%5===3?"canopyOchreLight":j===2&&seed%4===0?"canopyLeafTip":ink;
  deciduousCrown(d,key,top,[r*.57,h*(.18+.04*pulse(seed+j+12)),r*.52],a,local,true);
 }
}

/** Signed existing and restored lawn supports with layered foliage. No drive,
 * path, fence, entrance, or additional plate under previously drawn turf. */
export function drawKrasavinskayaSouthHedge(d:Survey,cell?:string):{ground:number;plants:number}{
 let ground=0,plants=0;
 for(const [,part] of cell?(cells[cell]?[[cell,cells[cell]!] as const]:[]):Object.entries(cells))
  for(const [id,faces] of Object.entries(part))for(const t of faces){
   d.tri(prefix+"lawn."+id,"signedHedgeLawn","roadsideTurf",p(t[0]!,.018),p(t[1]!,.018),p(t[2]!,.018),up);ground++;
  }
 for(const [tag,e] of cell?(byCell.get(cell)??[]):props){hedge(d,prefix+tag,e);plants++;}
 return {ground,plants};
}