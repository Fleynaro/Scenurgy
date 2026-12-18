import type {GableRoof} from "../../../construction/gable-roof";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {bank} from "../../../construction/registered-openings";
import {sourcePoint} from "../../../coords";
import source from "./nine-south.json";

const north="1408411395_649009804_23_1759224159",southWest="1408410554_649018506_23_1759224282",
 southEast="1408413626_649018697_23_1759224290",farSouth="1408415452_649019921_23_1691909055",
 westReference="1408408413_649015093_23_1759225627";
const ring=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
const [a,b]=[ring[6]!,ring[7]!],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
const across=[(b[0]-a[0])/len,(b[1]-a[1])/len] as const;
const axis=(p:readonly[number,number])=>across[0]*p[0]+across[1]*p[1],u0=Math.min(...ring.map(axis)),u1=Math.max(...ring.map(axis));

/** Keep the original height separately. The sharply rising two-sided roof is
 * visible above the original archive cap from both ends of the street.
 * Rise is an architectural estimate, not a certified terrain measurement. */
export const nineGableReview={
 sourceHeightM:12,eaveM:16.20,ridgeM:21.55,approximateRangeM:[20.0,23.0],
 across,material:"fadedZincRoof",atticLights:false,stationIds:[north,southWest,southEast],
} as const satisfies GableRoof;
export const no9StreetEvidence={
 group:"105869731",fronts:[4,6],stations:[north,southWest,southEast,farSouth,westReference],
 roofDirections:"opposite north and south public perspectives; west eave corroboration",
 coverage:"Red ends and pale stair spines, localized vertical glazing, and the extant dark gable are observed from public street views. Screened west or lower openings and vertical datum remain approximate.",
} as const;
const coreTiers=[2.42,5.08,7.77,10.48,13.16,15.92] as const;
const ordinary=coreTiers.slice(0,5);
const core=(edge:number,u:number,width=0)=>{
 const b0=ring[edge]!,b1=ring[(edge+1)%ring.length]!,l=Math.hypot(b1[0]-b0[0],b1[1]-b0[1]);
 const at=(d:number)=>{const t=d/l;return axis([b0[0]+t*(b1[0]-b0[0]),b0[1]+t*(b1[1]-b0[1])]);};
 const height=(d:number)=>nineGableReview.eaveM+(nineGableReview.ridgeM-nineGableReview.eaveM)*(1-Math.min(1,Math.abs((at(d)-(u0+u1)/2)/((u1-u0)/2))));
 return Math.min(height(u-width/2),height(u+width/2));
};
function spine(w:ReviewedWall,start:number,end:number){
 w.rect("sc9.paleSpine","sc9PaleMasonrySpine","pale",start,end,w.plinth,w.h,.022);
 // The spine continues up the same gable, not into a second untethered loft.
 // Every cap slice is clipped to the actual profile at both of its corners.
 const samples=Math.ceil((end-start)/(w.lod==="near"?.105:w.lod==="mid"?.19:.36));
 for(let k=0;k<samples;k++){
  const a=start+(end-start)*k/samples,b=start+(end-start)*(k+1)/samples;
  const y=core(w.edgeIndex,(a+b)*.5,b-a)-.042;
  if(y>w.h+.006)w.rect("sc9.paleGableSpine","sc9PaleGableSpine","pale",a,b,w.h,y,.021);
 }
}
export function buildNineHistoricEnds(w:ReviewedWall,mode:StudyHeightMode):number|undefined{
 if(mode==="archive"||w.partId!==no9StreetEvidence.group||![4,6].includes(w.edgeIndex))return;
 const southern=w.edgeIndex===4,extent=w.length;
 // These line up with the archival end walls and no other geographic owner.
 // The southern side survives much closer: its blue apron occurs only once.
 const white=southern?[.437,.699]:[.287,.624],bankX=extent*(southern?.838:.192),shaftX=extent*(southern?.568:.455),sideX=extent*(southern?.304:.806);
 w.rect("sc9.redEnd","sc9ObservedRedBrick","rust",.008,extent-.008,w.plinth,w.h-.018,.008);
 spine(w,extent*white[0]!,extent*white[1]!);
 const gableLow=w.h-.04;
 let count=0;
 for(const [f,y] of ordinary.entries()){
  const cover=core(w.edgeIndex,sideX,2.01)-.10;
  if(cover<y+.44)continue;
  count+=bank({...w,h:Math.max(gableLow,cover)},{id:"sc9.endWindow."+f,centre:sideX,width:f===0?1.54:1.86,
   centreY:y,height:f===0?1.16:1.30,panes:2,depth:.065,glass:["smokeGlass","glass3"]});
 }
 for(const [f,y] of coreTiers.entries()){
  const maxY=core(w.edgeIndex,shaftX,1.31)-.12;
  if(y+.46<maxY)count+=bank({...w,h:maxY},{id:"sc9.stairLight."+f,centre:shaftX,width:f%3===0?.97:1.19,
   centreY:y-.03,height:f===5?1.05:1.28,panes:2,depth:.068,glass:["glass","smokeGlass"]});
 }
 const stackWidth=southern?3.29:3.37,stackTop=core(w.edgeIndex,bankX,stackWidth)-.080;
 for(const [f,y] of coreTiers.entries()){
  if(y+.59>stackTop)continue;
  const blue=southern&&f===2,wood=southern?f===0||f===4: f===1||f===4,frame=wood?"shopWalnut":"frame";
  count+=bank({...w,h:stackTop},{id:"sc9.endLoggia."+f,centre:bankX,width:stackWidth,
   centreY:y,height:1.58,panes:southern?5:4,depth:.35,apron:blue?"darkBlue":wood?"panelConcrete":"sill",lowerPanelH:blue?.62:.39,
   surround:frame,glass:wood?["glass2","smokeGlass","curtain"]:["glass3","skyGlass","smokeGlass"]});
 }
 if(w.lod!=="far")for(const [i,t] of (southern?[.204,.391]:[.706,.883]).entries()){
  const u=t*extent,y=w.h-.67;
  if(core(w.edgeIndex,u,.42)>y+.16)w.rect("sc9.smallVent."+i,"sc9SmallExteriorVent","black",u-.20,u+.20,y-.077,y+.067,.039);
 }
 return count;
}
