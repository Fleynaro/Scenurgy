import {multiStemDeciduous,deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import type {Survey} from "../../../../../construction/observed-model";

/** These three nearby masses can be assigned from pairs or triplets of archived public
 * views. The great mass across the court is visibly present but differs by over 5 m
 * between incomplete rays, so no distant surrogate is placed on a guessed plot. */
export function drawFourCourtPlanting(s:Survey,cell?:string){
 if(!cell||cell==="x0-z-1"){
  // Four independent frames for the conspicuous fan of stems beside the western street.
  // Crown peaks triangulate to 7.6–7.9 m; horizontal stem residual about 0.3 m.
  multiStemDeciduous(s,"fourcourt.plant.west-fan",{at:[82.06,-41.68],spread:[2.34,2.14],height:7.74,crownBase:.73,stems:4,phase:2.18,seed:44,drift:[-.42,-.01]});
 }
 if(!cell||cell==="x1-z-1"){
  // The eastern street sees a low shrub and a taller, narrower canopy behind it.
  // Species and crown shapes are visual estimates, not botanical identification.
  multiStemDeciduous(s,"fourcourt.plant.east-tree",{at:[155.68,-41.05],spread:[1.80,1.66],height:5.76,crownBase:1.04,stems:2,phase:1.69,seed:59,drift:[.17,-.16]});
  const base="fourcourt.plant.east-shrub";
  s.rod(base+".branch","residentialShrubStem","bark",[155.90,.06,-45.21],[155.94,1.47,-45.24],.064,.015,s.lod==="near"?7:5);
  for(const [x,y,z,rx,ry,rz] of (s.lod==="far"?[[155.89,1.29,-45.22,1.69,1.45,1.26]]:
   [[155.56,1.09,-45.32,1.37,1.12,1.04],[156.22,1.34,-45.34,1.06,1.44,.95],[155.78,1.99,-44.92,.82,1.09,.77],[155.27,.64,-44.97,.78,.62,.94]]))
   deciduousCrown(s,base+".crown",[x!,y!,z!],[rx!,ry!,rz!],1.22+y!*.62,y!>1.5?"canopyOlive":"canopyCool",true);
 }
}
