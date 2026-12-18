import type {Ink,Survey,XYZ} from "../../../../../../construction/observed-model";
import {measuredFoliage,type CrownKnot} from "../../../../../../construction/foliage-envelope";
import {multiStemDeciduous} from "../../../../../../construction/multi-stem-deciduous";
import plan from "./lane2293416-verge.json";

const part="sc.lane2293416";
export const southCentralLaneCells=["x0-z-3","x1-z-3"] as const;
type Cell=typeof southCentralLaneCells[number];
type Ribbon={v:number[][];ix:number[]};
export const scLane2293416Evidence={
 road:plan.road,building:plan.house,stations:plan.stations,approachSources:plan.entryPairs,
 surveyedExtentM:[62.65,178.45] as const,
 note:"Street snapshots confirm pavement, planting bands and approaches. Fine shrub shapes approximate, not a counted tree census.",
} as const;
function sourceNorthAt(x:number) {
 const p=plan.roadProfile;const [a,b]=x<=p[1]![0]! ? [p[0]!,p[1]!] : [p[1]!,p[2]!];
 return a[1]!+(x-a[0]!)*(b[1]!-a[1]!)/(b[0]!-a[0]!);
}
function wallAt(x:number) {
 let z=Infinity;
 for(let i=1;i<plan.wallLine.length;i++){
  const a=plan.wallLine[i-1]!,b=plan.wallLine[i]!;
  if(x>Math.max(a[0]!,b[0]!)||x<Math.min(a[0]!,b[0]!))continue;
  const dx=b[0]!-a[0]!;z=Math.min(z,dx?a[1]!+(x-a[0]!)/dx*(b[1]!-a[1]!):Math.min(a[1]!,b[1]!));
 }
 return z;
}
function ribbon(s:Survey,path:Ribbon,key:string,type:string,mat:Ink,y:number) {
 const v=(i:number):XYZ=>{const p=path.v[i]!;return [p[0]!/1000,y,p[1]!/1000];};
 for(let j=0;j<path.ix.length;j+=3)s.tri(part+"."+key,type,mat,v(path.ix[j]!),v(path.ix[j+1]!),v(path.ix[j+2]!),[0,1,0]);
}
export function drawLane2293416Ground(s:Survey,onlyCell?:string) {
 for(const i of southCentralLaneCells){if(onlyCell&&i!==onlyCell)continue;const g=plan.cells[i];
  // Every triangle is a clipped addition: no second surface inside the archive road,
  // walk, lawn or building. The 96 m cell edge retains identical X values in both cells.
  ribbon(s,g.walk,"walk","observedFrontageFootway","pavement",.052);
  ribbon(s,g.grass,"verge","frontagePlantingGround","roadsideTurf",.010);
  for(const [a,b] of g.curb){const e1=a![0]!/1000,n1=a![1]!/1000,e2=b![0]!/1000,n2=b![1]!/1000;
   // Short revetment under the south-facing edge of the raised pedestrian surface.
   // Preserve interruptions at the native rear/access paths rather than crossing them.
   s.quad(part+".lip","footwayEdgeFace","seamConcrete",[e1,.023,n1],[e2,.023,n2],[e2,.052,n2],[e1,.052,n1],[n2-n1,0,e1-e2]);
  }
 }
}
const highTrees=[
 // Section centres correspond to the same foreground silhouette intervals from left/right public stations.
 // Dimensions are estimated within the lower facade floors; individual limb profiles are illustrative.
 [64.55,4.91,7.35,2.50,31],[79.42,5.08,4.65,2.23,12],[92.70,4.98,5.52,2.31,114],
 [120.14,4.99,5.28,1.98,123],[134.73,5.16,4.42,2.38,9],[161.85,4.733,6.45,2.70,56],
 [174.33,4.96,4.75,2.25,17],
] as const;
const plantedGroups=[
 // Ragged assemblages separated by the actual entrance approaches, not a continuous wall.
 [64.2,68.2,1.26],[73.0,82.2,1.57],[87.0,96.6,2.13],[101.7,110.3,2.22],
 [115.1,125.0,1.72],[129.5,138.6,1.57],[143.8,151.8,1.06],
 [157.7,167.1,2.20],[171.9,177.0,1.31],
] as const;
const noise=(t:number)=>{const a=Math.sin(t*46.163+11.87)*43758.546;return a-Math.floor(a);};
const own=(x:number):Cell=>x<96?"x0-z-3":"x1-z-3";
function tree(s:Survey,m:typeof highTrees[number],i:number){
 const [x,o,h,w,n]=m,z=sourceNorthAt(x)+o,key=part+".plant.tree"+i;
 const side=Math.min(wallAt(x-w),wallAt(x),wallAt(x+w))-z;
 // Keep the outside lobes airy and push the larger crowns away from the façade.
 // Only foliage above the clear walking height may lean beyond the narrow verge.
 const rz=Math.min(1.48,Math.max(.79,side*.73)),cx=.33*(noise(n)-.48),cz=-.38-.25*noise(n+3);
 multiStemDeciduous(s,key,{at:[x,z],spread:[w*.78,rz],height:h,crownBase:h<5?2.45:2.60,
  stems:i===1||i===4?2:3,phase:n*.441,seed:n,drift:[cx,cz]});
}
function shrubs(s:Survey,from:number,to:number,h:number,n:number){
 const length=to-from;if(length<1)return;
 // Merge whole plant clusters into observed uneven envelopes; avoid a row of isolated spheres.
 // Three low/middle/tall profiles use real gaps between approaches, retaining the original paving.
 const knots:CrownKnot[]=[];
 for(let i=0;i<5;i++){
  const t=i*.25,x=from+(length-.48)*t+.24,offset=4.78+.17*noise(n*27+i+4),z=sourceNorthAt(x)+offset;
  const wall=Math.min(wallAt(x-.7),wallAt(x+.70))-z,limits=Math.min((offset-3.85)/1.32,(wall-.16)/1.38);
  const r=Math.max(.15,Math.min(limits,(i===0||i===4?.44:.68)*(.85+.26*noise(n*11+i+7))));
  const tip=(.72+.61*noise(n*11+i+53))*h;
  knots.push([x,z,r,Math.max(.48,tip),.13+.14*noise(i+n)]);
  if(s.lod!=="far"&&i%2===1){
   const tkey=part+".plant.band"+n+".stem";
   s.rod(tkey,"vergeShrubStem","bark",[x,.012,z],[x+.09,tip*.67,z-.06],.025,.009,s.lod==="near"?6:4);
  }
 }
 measuredFoliage(s,part+".plant.band"+n,knots,n===15?"warm":"cool");
}
export function drawSouthCentralLane(s:Survey,onlyCell?:string) {
 drawLane2293416Ground(s,onlyCell);
 highTrees.forEach((g,i)=>{if(!onlyCell||own(g[0])===onlyCell)tree(s,g,i);});
 // Split interior bands once at the cut, which also makes flat build output and sum
 // of streamed outputs equal at every detail level. A shrub never has two owners.
 plantedGroups.forEach(([a,b,h],i)=>{
  if(a<96&&(!onlyCell||onlyCell==="x0-z-3"))shrubs(s,a,Math.min(96,b),h,2*i);
  if(b>96&&(!onlyCell||onlyCell==="x1-z-3"))shrubs(s,Math.max(96,a),b,h,2*i+1);
 });
}
