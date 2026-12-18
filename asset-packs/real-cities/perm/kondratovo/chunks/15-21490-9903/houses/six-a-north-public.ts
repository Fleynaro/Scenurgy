import type {AddressElevation} from "./address-elevation";
import type { Ink } from "../../../../../construction/observed-model";

/** A measured elevation is an optional addition to one address, not a reconstruction rule.
 * Sources are three independent public street stations. Coordinates are rounded metres
 * along the true north wall. They describe exterior proportions, not survey-grade windows. */
export const sixANorthEvidence = {
  sourceGroup:"57228419", part:"105877677", sourceFacade:"north",
  publicStations:[
    "1408399339_648996319_23_1759223920",
    "1408401499_648996319_23_1759223912",
    "1408404476_648996533_23_1759223903",
  ],
  exposedEdges:[15,14,12,10,8,6,4], // Seven distinct photo-facing walls; the steps and returns stay in the archive.
  limitations:"Ground row and obscured lower eastern glazing remain estimates; no interior or east shop revision.",
} as const;
type Zone={brick:Ink;first:number; groups:readonly WindowGroup[]};
type WindowGroup=readonly [fromX:number,toX:number,minStorey:number,maxStorey:number,lights:number,gallery?:boolean];
const zone:Readonly<Record<number,Zone>>={
  // The left chocolate frontage has long glazed stacks and a narrow, separate window stack.
  15:{brick:"darkBrick",first:1,groups:[[-101.40,-96.92,1,6,4,true],[-94.73,-92.45,1,6,2]]},
  // The stair recess between the left frontage and the first ochre bank is mostly blind.
  14:{brick:"umber",first:1,groups:[[-85.83,-84.56,1,6,2]]},
  // Upper galleries run nearly across the whole ochre wall; the lower left end steps back
  // to a single light and two shorter banks. Do not copy the arrangement at the other end.
  12:{brick:"warmBrick",first:1,groups:[
    [-83.18,-72.47,5,6,10,true],[-72.39,-69.15,3,6,4,true],
    [-79.94,-72.47,3,4,7,true],[-82.51,-81.03,1,4,2],
    [-80.71,-76.55,1,2,4,true],[-75.57,-69.16,1,2,6,true],
  ]},
  // Most of the next stair head is dark. Narrow white sashes are not a ribbon gallery.
  10:{brick:"umber",first:4,groups:[[-64.78,-63.64,4,6,1]]},
  8:{brick:"warmBrick",first:4,groups:[
    [-61.91,-54.62,6,6,7,true],[-61.94,-58.63,4,5,3,true],[-58.47,-55.53,4,5,3,true],
  ]},
  6:{brick:"darkBrick",first:4,groups:[[-53.73,-52.27,4,6,2],[-50.11,-48.40,4,6,2]]},
  // The long eastern ochre wall carries a full-height glazed stack at the west side,
  // then a single sash separated by a broad solid strip. This asymmetry reads at Far.
  4:{brick:"warmBrick",first:4,groups:[[-46.73,-40.37,4,6,7,true],[-38.43,-36.96,4,6,1]]},
};
const centre=[2.92,6.11,9.33,12.53,15.77,18.96,22.17] as const;
const tints=["smokeGlass","glass2","curtain","skyGlass","glass2","smokeGlass","glass"] as const;

/** Only replaces generic bays where the north elevation is legible. The archive model
 * never calls this function. Clipped paint, sills and glazed banks run on the surveyed
 * exterior planes themselves; no replacement walls or second solid footprint are built. */
export function sixANorthElevation(f:AddressElevation):{windows:number;replacesLevel:(floor:number)=>boolean}|undefined{
  const q=zone[f.edge];
  if(f.partId!==sixANorthEvidence.part||f.ring!==0||!q||Math.abs(f.tangentX)<.94)return;
  const {face,rect,box,lod,length}=f;
  const clip=(x0:number,x1:number):readonly[number,number]=>{
    const v=(x0-f.originX)/f.tangentX,w=(x1-f.originX)/f.tangentX;
    return [Math.max(0,Math.min(v,w)),Math.min(length,Math.max(v,w))];
  };
  const top=f.height-.17,base= q.first===1?4.26:10.90;
  rect(face+".northMeasured.masonry","photoMasonry",q.brick,length/2,(top+base)/2,length,top-base,.033);
  // These are brick-colour bands on the published shell; no guessed trims around the courtyard.
  function stripe(name:string,x0:number,x1:number,y0:number,y1:number,material:Ink){
    const [a,b]=clip(x0,x1);if(b-a>.06)rect(face+".northMeasured."+name,"photoBrickField",material,(a+b)/2,(y0+y1)/2,b-a,y1-y0,.041);
  }
  if(f.edge===12){
    stripe("stairLip",-69.08,-67.61,base,top,"russet");
    stripe("lowerOchreBalconyCheek",-80.91,-75.46,4.26,10.48,"balconyBrick");
    stripe("lowerStairBacking",-83.82,-80.94,base,17.42,"deepBrick");
  }
  if(f.edge===10)stripe("lightRiser",-64.25,-62.12,12.71,top,"warmBrick");
  let windows=0;
  for(const [g,[x0,x1,lower,upper,lights,gallery]] of q.groups.entries()){
    if(upper>6||lower<q.first)throw Error("Invalid 6A north elevation");
    const [a,b]=clip(x0,x1),w=b-a;if(w<.18)continue;
    for(let fl=lower;fl<=upper;fl++){
      const tag=face+".northMeasured.open."+g+"."+fl,sashHeight=gallery?1.66:1.55,
        y=centre[fl]!,u=(a+b)*.5,depth=gallery?.104:.072;
      // The deep envelope of a glazed gallery is already in the footprint. A shallow jamb
      // captures its outward reveal, without extruding an extra balcony a metre into the road.
      if(lod==="near"&&gallery)box(tag+".reveal","photoGlazedReveal","sill",u,y,depth*.5,w,sashHeight+.077,depth);
      rect(tag+".frame","photoSashFrame","frame",u,y,w,sashHeight,depth+.003);
      const n=lod==="far"?Math.min(lights,gallery?3:2):lights;
      const pane=w/n,gap=lod==="far"?.079:.060;
      for(let j=0;j<n;j++)
        rect(tag+".pane."+j,"photoWindow",tints[(g*3+j+fl*2+f.edge)%tints.length]!,
          a+(j+.5)*pane,y,pane-gap,sashHeight-.12,depth+.013);
      // A repeated glazed lattice only on the two enrolled gallery stacks which actually
      // have a lower transom; ordinary double casements do not acquire a uniform grid.
      if(gallery&&lod!=="far"&&(f.edge===4&&g===0||f.edge===12&&g===1))
        rect(tag+".transom","photoTransom","frame",u,y-.16,w,.042,depth+.021);
      if(lod==="near")rect(tag+".sill","photoWindowSill","sill",u,y-sashHeight*.5-.045,w+.039,.074,depth+.014);
      windows++;
    }
  }
  return {windows,replacesLevel:(floor)=>floor>=q.first&&floor<=6};
}
