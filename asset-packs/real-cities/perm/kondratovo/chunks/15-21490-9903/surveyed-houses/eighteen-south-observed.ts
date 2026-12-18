import type {ReviewedWall} from "../../../construction/surveyed-house";

/** Independently observed south end of No.18. Edges 10/12 are respectively
 * the projecting nine-metre ochre face and the recessed five-metre blind red
 * face. Other owners, other elevations, the roof and the mapped door on edge 3
 * must continue through the existing house unchanged. */
export function drawEighteenSouthFace(w:ReviewedWall):number|undefined{
 if(w.partId!=="105866995"||w.outward[1]>-.96||w.base!==0)return undefined;
 const gold=w.edgeIndex===10&&Math.abs(w.length-8.62)<.12,red=w.edgeIndex===12&&Math.abs(w.length-5.09)<.12;
 if(!gold&&!red)return undefined;
 const high=w.h,tag=gold?"swSouth.ochre":"swSouth.red",u=w.length*.507;
 w.rect(tag+".skin","surveyedEndBrick",gold?"goldBrick":"russet",0,w.length,w.plinth,high-.09,.019);
 // The ground floor belt is visible in all angles; neither stroke is a road decal.
 w.rect(tag+".course","surveyedEndBrickBelt",gold?"warmBand":"deepBrick",0,w.length,high*.150,high*.156,.027);
 const vent=(id:string,v:number,h:number)=>{
  if(w.lod==="far"||!w.showAt(v,h))return;
  w.box(tag+".cooler."+id,"surveyedFacadeCondenser","sill",v,h,.59,.40,.245);
  if(w.lod==="near")w.rect(tag+".fan."+id,"surveyedFacadeFanGrille","seamConcrete",v-.22,v+.10,h-.15,h+.15,.253);
 };
 if(red){vent("upper",w.length*.30,high*.864);return 0;}
 let drawn=0;
 // The seven photographed rows share *one* axis. Existing nominal 21 m height
 // is deliberately retained; relative row heights follow the photographic ends.
 const levels=[.108,.239,.370,.501,.632,.763,.894] as const;
 for(const [i,t] of levels.entries()){
  const y=high*t;if(!w.showAt(u,y))continue;
  const half=Math.min(.99,w.length*.132),dy=.658,stem=tag+".row."+i;
  w.rect(stem+".frame","surveyedEndWindowFrame","frame",u-half,u+half,y-dy,y+dy,.047);
  const mid=u+half*.15;
  w.rect(stem+".left","surveyedEndWindowPane",i===0?"smokeGlass":"glass",u-half+.065,mid-.036,y-dy+.055,y+dy-.055,.053);
  w.rect(stem+".right","surveyedEndWindowPane",i===1?"curtain":"glass2",mid+.036,u+half-.065,y-dy+.055,y+dy-.055,.053);
  if(w.lod==="near")w.box(stem+".sill","surveyedEndWindowSill","sill",u,y-dy+.01,2*half+.07,.056,.104);
  drawn++;
 }
 // Five distinct outdoor units can be matched between independent street photos.
 // Only three are near the repeated window left edge; the others (lower/blank
 // red face) have their own offsets. No interior, use, or apartment data inferred.
 for(const [id,v,t] of [["top",.685,.90],["middle",.694,.52],["lower-middle",.750,.399],["ground",.802,.126]] as const)vent(id,w.length*v,high*t);
 return drawn;
}
