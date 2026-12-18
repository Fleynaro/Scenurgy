import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {Survey,XZ} from "../../../../../construction/observed-model";

/** Hand-read canopy masses on the public-facing lawn, not a row of equally
 * spaced planters. u follows the immutable south wall of #7; v runs towards
 * the public street. Values are metres; outer leaf shapes/species are not
 * survey data. Two independent rectifications were used: onto the facade and
 * the ground, each from 15 source road stations. Do not scatter this planting
 * along other streets or the reverse elevation. */
type Mass=readonly [along:number,outward:number,height:number,radius:number];
export const sevenPlantBeds:ReadonlyArray<{id:string,masses:readonly Mass[]}>= [
 {id:"west-broad",masses:[[15.68,1.08,1.18,.68],[16.77,1.12,1.32,.82],[17.78,1.22,.84,.59]]},
 {id:"west-separate",masses:[[22.36,1.16,.83,.69],[23.36,.98,1.08,.61]]},
 {id:"central-mixed",masses:[[37.91,1.13,.69,.59],[38.66,1.04,.52,.45],[40.66,1.23,.57,.60],[41.72,1.24,.81,.74],[42.72,1.16,.68,.65],[44.02,1.10,1.08,.65]]},
 {id:"east-soft",masses:[[57.15,1.27,.53,.57],[58.11,1.24,.54,.53],[59.04,1.09,.34,.46]]},
 {id:"east-low",masses:[[62.72,1.14,.36,.71],[63.63,1.22,.25,.49],[66.36,1.19,.45,.69],[67.02,1.08,.39,.44]]},
 {id:"end",masses:[[79.46,1.14,1.06,.68],[80.34,1.13,.77,.57],[82.37,1.04,1.14,.65],[83.38,1.15,1.57,.82]]},
];
/** Full scene and both independently streamed gameplay cells use the same metre
 * positions. None of these planted strips crosses the x=192m gameplay seam. */
export function drawSevenStreetBeds(s:Survey,at:(u:number,v:number)=>XZ,gameCell?:string){
 const fits=(x:number)=>!gameCell||gameCell===(x<192?"x1-z2":"x2-z2");
 sevenPlantBeds.forEach((g,k)=>{
  const id="nc7street.plants."+g.id;
  if(s.lod==="far"){
   // Preserve two separate crowns across the large gaps in the middle/low beds.
   const runs:Mass[][]=[];for(const m of g.masses){const last=runs.at(-1),prev=last?.at(-1);
    if(!last||!prev||m[0]-prev[0]>1.65)runs.push([m]);else last.push(m);}
   runs.forEach((run,i)=>{const a=run[0]!,b=run[run.length-1]!,u=(a[0]+b[0])/2,h=Math.max(...run.map(v=>v[2])),q=at(u,(a[1]+b[1])/2);
    if(!fits(q[0]))return;deciduousCrown(s,id+".block."+i,[q[0],h*.45,q[1]],[(b[0]-a[0])*.48+Math.max(a[3],b[3])*.73,h*.46,.46],13*k+i,k%2?"canopyOlive":"canopyCool",true);});return;
  }
  g.masses.forEach(([u,v,h,r],i)=>{const q=at(u,v);if(!fits(q[0]))return;
   const near=s.lod==="near",ink=(i+k)%3?"canopyCool":"canopyOlive";const salt=k*19+i;
   deciduousCrown(s,id+".mass."+i,[q[0],h*.52,q[1]],[r*(near?.78:1),h*.50,r*.68],salt,ink,true);
   if(near){
    const l=at(u+(i%2?.28:-.3)*r,v+.16*r);
    deciduousCrown(s,id+".lobe."+i,[l[0],h*.37,l[1]],[r*.68,h*.34,r*.56],salt+8,(i+k)%2?"canopyOlive":"canopyCool",true);
    if(h>.75)s.rod(id+".stem."+i,"shrubStem","bark",[q[0],.025,q[1]],[l[0],h*.42,l[1]],.028,.012,4);
   }
  });
 });
}

