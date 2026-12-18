import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Candidate positions came from the archived near station looking south-
 * west (different date from the earlier wider play yard). Coordinates below
 * locate the two visible installations within the bounded court, not surveys
 * of their individual posts. No people, vehicles, or photograph are included. */
export const stroiteleyObservedWoodSet={
 owner:"x10-z14",refs:[1788411686,1691912013,1691912015],
 swings:[994.35,1381.37] as XZ,deck:[989.82,1378.80] as XZ,
} as const;

export function drawStroiteleyObservedWoodSet(d:Survey,cell?:string):number{
 const q=stroiteleyObservedWoodSet;
 if(cell!==undefined&&cell!==q.owner)return 0;
 const u:XZ=[.783,.622],n:XZ=[.622,-.783],root="kondratovo.stroiteley.shared.woodset";
 const body:Ink="shopWalnut",light:Ink="creamSlat",yellow:Ink="mustardPanel";
 const p=(o:XZ,a:number,y:number,b:number):XYZ=>[o[0]+u[0]*a+n[0]*b,y,o[1]+u[1]*a+n[1]*b];
 const box=(tag:string,ink:Ink,o:XZ,a:number,y:number,b:number,w:number,h:number,l:number)=>
  d.box(root+"."+tag,tag,ink,p(o,a,y,b),u,n,w,h,l);
 const rod=(tag:string,ink:Ink,o:XZ,a:readonly [number,number,number],b:readonly [number,number,number],r:number,sides=5)=>
  d.rod(root+"."+tag,tag,ink,p(o,...a),p(o,...b),r,r,sides);
 const {swings,deck}=q;
 // Two timber A-frames, with both low blue seats suspended exactly
 // underneath the single cross beam. The static scene has no fake animation.
 for(const x of [-1.89,1.89])for(const f of [-1,1])rod("swingOakAFrame",body,swings,[x,0,f*1.04],[x,2.29,f*.05],.073,6);
 box("swingOakTopBeam",body,swings,0,2.26,0,4,.132,.125);
 for(const x of [-.87,.87]){
  box("blueMoldedSeat","darkBlue",swings,x,.57,0,.60,.083,.32);
  if(d.lod!=="far")for(const side of [-1,1])rod("swingMetalHanger","zinc",swings,[x+side*.22,.59,0],[x+side*.26,2.20,0],.014,4);
 }
 // Elevated square wood platform with a muted yellow end panel and the
 // photographed sloping open timber stair. Low Far keeps its silhouette.
 for(const x of [-.72,.72])for(const b of [-.58,.58])box("playTimberPost",body,deck,x,.92,b,.091,1.84,.091);
 box("elevatedWoodPlatform",light,deck,0,1.12,0,1.55,.14,1.30);
 box("yellowPlatformBack",yellow,deck,.72,1.54,0,.073,.67,1.13);
 box("yellowPlatformSide",yellow,deck,-.08,1.56,.60,1.35,.61,.077);
 for(const b of [-.43,.43]){
  rod("inclinedWoodStringer",body,deck,[-2.08,.04,b],[-.73,1.12,b],.067,5);
  rod("inclinedWoodHandrail",light,deck,[-2.08,.58,b],[-.73,1.77,b],.039,5);
 }
 const treads=d.lod==="far"?3:7;
 for(let i=0;i<treads;i++){
  const t=(i+1)/(treads+1);
  box("stairTread",light,deck,-2.08+1.35*t,.05+1.07*t,0,.17,.052,.90);
 }
 if(d.lod==="near"){
  for(const a of [-.42,.09,.43])box("woodBaluster",light,deck,a,1.46,-.60,.045,.58,.051);
  rod("shortPlatformRail",light,deck,[-.62,1.77,-.60],[.66,1.77,-.60],.043);
 }
 return 2;
}
