import type {Ink} from "../../../../../construction/observed-model";
import {windows,type FrontWall} from "../../../construction/observed-frontage";

/** MapToGame building 105861557, original 15/21491/9903 #1087. These distinct
 * August 2023 perspectives have been read against their physical edge outlines.
 * The articulated plan already includes the balcony projections: adding a whole
 * balcony depth here would move them away from the building a second time. */
export const threeWestWingStations=[
 "1408446095_649042376_23_1691909440","1408447139_649042387_23_1691909443",
 "1408448225_649042477_23_1691909446","1408448839_649042511_23_1691909448",
] as const;
const centres=[2.09,4.84,7.59,10.34,13.09] as const;
type Glazing={sash:Ink;apron:Ink;panes:number;open?:boolean};
const light=(panes:number):Glazing=>({sash:"frame",apron:"blankDrum",panes});
const grey=(panes:number):Glazing=>({sash:"zinc",apron:"chalk",panes});
const bronze:Glazing={sash:"shopWalnut",apron:"chalk",panes:6};
const open:Glazing={sash:"umber",apron:"chalk",panes:0,open:true};
// Bottom to top. Edge 61 is glazed at the ground, unlike the suspended groups.
const infill:Partial<Record<number,readonly (Glazing|null)[]>>={
 61:[{sash:"umber",apron:"salmonPanel",panes:6},bronze,light(5),open,grey(6)],
 65:[null,light(5),open,bronze,grey(5)],
 69:[null,grey(5),grey(6),light(4),grey(5)],
};

export function drawThreeWesternWing(w:FrontWall):boolean{
 if(w.part!=="105861557"||w.edge<59||w.edge>69)return false;
 const L=w.length,key="westernWing.";
 if(L<1.6)return true; // Real connecting returns, not independent window bays.
 const stack=infill[w.edge];
 const wall=(id:string,role:string,ink:Ink,u:number,v:number,lo:number,hi:number,d:number)=>
  w.wall(key+id,role,ink,u,v,lo,hi,d);
 wall("redPanel","observedRedPanel","salmonPanel",0,L,.54,w.top,.015);
 wall("brownSkirt","observedBasementFinish","darkBrick",0,L,.02,.56,.035);
 if(w.lod!=="far")for(let i=0;i<5;i++){
  const y=3.45+i*2.75;if(y<w.top)wall("bed."+i,"panelJoint","sill",0,L,y,y+.027,.033);
 }
 if(stack){
  for(const [f,row] of stack.entries()){
   const y=centres[f]!,a=.095,b=L-.095;
   if(!row){
    windows(w,key+"plainGroundSash",L*.28,L*.72,y-.66,y+.65,2,"glass2","frame");continue;
   }
   const lo=f===0?.37:y-1.42, sill=y-.60, head=y+.76;
   w.solid(key+"apron."+f,"loggiaApron",row.apron,L*.5,(lo+sill)/2,L-.08,sill-lo,.17);
   if(w.lod!=="far")w.solid(key+"lip."+f,"loggiaMetalLip","zinc",L*.5,sill+.026,L-.05,.054,.21);
   if(row.open){
    // Visible recess above the solid railing. It has no row of glazed sashes.
    wall("recess."+f,"openLoggiaRecess","shutterBuff",a,b,sill+.05,head,.027);
    wall("backLight."+f,"recessedInteriorSash","glass3",L*.29,L*.73,sill+.22,head-.17,.048);
    if(w.lod!=="far")wall("rail."+f,"topRail","shopWalnut",a,b,sill+.24,sill+.285,.18);
   }else{
    wall("frame."+f,"enclosureFrame",row.sash,a,b,sill+.042,head,.14);
    const n=w.lod==="far"?1:row.panes;
    for(let i=0;i<n;i++){
     const l=a+(b-a)*i/n,r=a+(b-a)*(i+1)/n;
     wall("pane."+f+"."+i,"enclosurePane",(["glass2","skyGlass","glass3","curtain"] as const)[(i+f)%4]!,l+.030,r-.030,sill+.092,head-.054,.146);
    }
    if(f===0&&w.lod==="near")for(let i=1;i<17;i++){
     const x=a+(b-a)*i/17;wall("grille."+i,"finePaintedGrille","umber",x-.009,x+.009,sill+.076,head-.04,.168);
    }
   }
  }
  return true;
 }
 const centresX=w.edge===63?[1.57,L-1.47]:w.edge===59?[L*.45]:[L*.26,L*.75];
 for(const [row,y] of centres.entries())for(const [i,u]of centresX.entries())
  windows(w,key+"plain."+row+"."+i,u-.68,u+.68,y-.64,y+.66,2,"glass2","frame");
 if(w.edge===63){
  // The mapped threshold does not move with the canopy. Its visible opening
  // is off-centre inside the broad white portal in all three views.
  const entrance=6.668, centre=entrance-.55, width=6.39, depth=1.30;
  wall("entryBacking","entryInfill","chalk",centre-width*.42,centre+width*.42,.16,2.77,.038);
  w.wall("mappedEntrance","publicMappedDoor","door",entrance-.55,entrance+.55,.16,2.15,.095);
  w.solid(key+"portal","whiteCourtPortal", "chalk",centre,2.94,width,.48,depth);
  for(const side of [-1,1]){
   const x=centre+side*(width*.5-.26);
   w.solid(key+"pier."+side,"portalPier","chalk",x,1.51,.49,2.45,depth*.96);
   if(w.lod!=="far")w.solid(key+"insidePier."+side,"portalPier","chalk",x-side*.73,1.51,.25,2.45,depth*.94);
  }
  w.solid(key+"landing","porchLanding","stone",centre,.12,width-.10,.24,depth+.19);
  for(let i=0;i<4;i++){
   const y=4.12+i*2.75;
   for(const [j,[x,h]] of ([[L*.40,y+.65],[L*.60,y-.38]] as const).entries())
    windows(w,key+"stair."+i+"."+j,x-.72,x+.72,h-.31,h+.31,2,"glass2","frame");
  }
 }
 return true;
}
