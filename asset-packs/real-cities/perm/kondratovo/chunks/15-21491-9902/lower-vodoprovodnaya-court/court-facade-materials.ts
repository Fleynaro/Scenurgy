import {windows,type FrontWall} from "../../../construction/observed-frontage";

export type MappedEntry={readonly edge:number;readonly alongM:number;readonly sourceRow:number;readonly sourcePoint:readonly number[];readonly owner:string};
/** An architectural detail, not a configurable building. Only used on
 * frontages assigned to a specific real source edge in each builder. */
export function bronzeBrickLoggia(w:FrontWall,layer:string,meters:number,margin:number,first=3.11){
 const l=w.length;
 if(l>2.6){
  const n=l>8.6?3:2;
  for(let i=1;i<=n;i++){
   const u=i*l/(n+1);
   windows(w,"groundSash"+i,u-.43,u+.43,1.10,2.49,2,"glass2","frame");
  }
 }
 for(let f=0;f<8;f++){
  const y=first+f*meters;
  w.wall(layer+"WhiteBase"+f,"whiteLoggiaBand","frame",.015,l-.016,y+.16,y+.28,.068);
  if(w.lod!=="far")w.wall(layer+"UpperEave"+f,"whiteWindowHead","chalk",.01,l-.01,y+2.60,y+2.70,.049);
  windows(w,layer+"Glass"+f,l*margin,l*(1-margin),y+1.35,y+2.61,w.lod==="near"?Math.max(3,Math.round(l/.99)):w.lod==="mid"?3:1,f%3?"glass3":"glass2","frame");
 }
}
export function darkBrickBay(w:FrontWall,large=false){
 const l=w.length;
 w.wall("coffeeRecess","coffeeBrickInset","deepBrick",.008,l-.008,.55,26.83,.014);
 for(let f=0;f<8;f++){
  const y=3.07+f*2.89;
  w.wall("recessWhiteBand"+f,"trimMasonry","chalk",.014,l-.014,y+.17,y+.263,.037);
  const a=l*(large?.28:.34),b=l*(large?.72:.69);
  for(const [j,u] of [a,b].entries())windows(w,"recessSash"+f+"."+j,u-.37,u+.37,y+1.05,y+2.45,w.lod==="near"?2:1,"smokeGlass","frame");
 }
}
export function mappedCourtEntry(w:FrontWall,entry:MappedEntry,id:string,visuallyConfirmed:boolean){
 if(w.edge!==entry.edge)return;
 const x=entry.alongM,k="mappedCourtEntry"+id,h=visuallyConfirmed?.47:.19;
 w.wall(k+".jamb","mappedExteriorDoorFrame","black",x-.69,x+.69,h,2.91,.097);
 w.wall(k+".leaf","mappedExteriorDoor","door",x-.56,x+.56,h+.11,2.76,.112);
 if(visuallyConfirmed){
  w.wall(k+".glazedLight","visibleDoorGlass","glass2",x-.42,x+.42,1.67,2.63,.127);
  w.solid(k+".landing","observedLanding","seamConcrete",x,h*.5,2.04,h,.65);
  w.solid(k+".canopy","existingEntryCanopy","frame",x,3.04,2.44,.14,.53);
  // Three very shallow steps meet the observed forecourt, rails run on
  // the two side edges instead of obstructing the center of the doorway.
  for(const [j,[height,depth]] of [[.13,1.24],[.26,1.01],[.38,.83]].entries())
   w.solid(k+".stair"+j,"visibleStep","seamConcrete",x,height!/2,2.01,height!,depth!);
  if(w.lod!=="far")for(const [j,u] of [x-.94,x+.94].entries()){
   w.solid(k+".sideRail"+j,"visibleApproachRail","zinc",u,h+.83,.057,.058,.67);
   w.strut(k+".nearPost"+j,"zinc",u,h,u,h+.83,.022,.10);
   w.strut(k+".farPost"+j,"zinc",u,h,u,h+.83,.022,.63);
  }
 }
}
