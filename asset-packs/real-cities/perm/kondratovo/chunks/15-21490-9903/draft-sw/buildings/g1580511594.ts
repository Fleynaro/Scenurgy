import {southwestDraft,type SouthwestDraw} from "../builder";
import {across,nativeRectangle,shallowRoof,type ObservedWall} from "../verified-shell";
import type {Ink, Survey, XZ} from "../../../../../../construction/observed-model";

/** Sadovoe Koltso masonry service block: all three road-facing wall planes are observed.
 * The faded blue factory leaves and open-air west stairs describe major silhouette details.
 * North/south estimated vertically from the relative wall/camera height, not a catalog level count. */
const id="1580511594",tag="swDraft.g"+id+".p"+id;
const fallback=southwestDraft({id,parts:{[id]:"structure"}});
const eave=9.12, base=.50, peak=9.58;
const bands:readonly (readonly [number,Ink])[]=[
 [1.32,"deepBrick"],[2.26,"russet"],[3.18,"deepBrick"],[4.13,"russet"],[4.94,"deepBrick"],
 [5.67,"warmBrick"],[6.39,"russet"],[7.06,"warmBrick"],[7.79,"russet"],[eave,"warmBrick"],
];
function outerServiceLeaves(s:Survey,w:ObservedWall,n:"north"|"south"){
 const wall=tag+"."+n;
 for(const [i,u,width,top] of n==="north"?[[0,.20,2.50,3.98],[1,.49,1.10,3.15],[2,.75,2.42,3.97]]:[[0,.24,2.42,3.89],[1,.50,1.16,3.00],[2,.75,2.42,3.93]]){
  const half=width!/(2*w.length),low=u!-half,high=u!+half;
  across(s,w,wall+".blueLeaf"+i,"partialPhotoServiceLeaf","darkBlue",low,high,base,top!,.026);
  if(s.lod==="far")continue;
  const rim=.06/w.length;
  for(const a of [low,high-rim])across(s,w,wall+".frame"+i,"partialPhotoMetalFrame","black",a,a+rim,base,top!,.04);
  across(s,w,wall+".head"+i,"partialPhotoMetalFrame","black",low,high,top!-.064,top!,.04);
  if(i===1)continue;
  across(s,w,wall+".joint"+i,"partialPhotoPairedJoint","door",u!-rim*.4,u!+rim*.4,base,top!,.041);
  for(const [j,l,r] of [[0,low+rim,u!-rim],[1,u!+rim,high-rim]])
   across(s,w,wall+".louvre"+i+"."+j,"partialPhotoLouvre","glass2",l!,r!,base+.55,base+1.53,.042);
 }
}
export const g1580511594:SouthwestDraw=(s,g,mode="panorama")=>{
 if(mode==="archive")return fallback(s,g,mode);
 const shell=nativeRectangle(g,id);if(!shell)return fallback(s,g,mode);
 const {north,east,south,west}=shell.walls;
 for(const [direction,wall] of Object.entries(shell.walls))
  across(s,wall,tag+"."+direction+".base","draftPlinth","seamConcrete",0,1,0,base);
 // Only the two witnessed long faces use matching horizontal masonry stripes.
 for(const [w,n] of [[north,"north"],[south,"south"]] as const){
  let y=base;
  for(const [i,[end,ink]] of bands.entries()){across(s,w,tag+"."+n+".course"+i,"partialPhotoBrickCourse",ink,0,1,y,end);y=end;}
  outerServiceLeaves(s,w,n);
 }
 // Closed side intentionally left schematic: no openings extrapolated from the opposite wall.
 across(s,east,tag+".east.unsurveyed","inferredDraftWall","warmBand",0,1,base,eave);
 const cols=s.lod==="far"?5:7;
 let lo=base;
 for(const [i,[hi,ink]] of bands.entries()){
  for(let j=0;j<cols;j++){
   const off=j===0||j===cols-1;
   across(s,west,tag+".west.course"+i+"."+j,"partialPhotoMasonryGrid",
    !off&&j%2===0?"russet":ink,j/cols,(j+1)/cols,lo,hi);
  }
  lo=hi;
 }
 const stairsBase=.87, topU=.50, landingY=6.76, leafHalf=.93/west.length;
 across(s,west,tag+".west.upperBlueLeaf","partialPhotoUpperServiceLeaf","darkBlue",topU-leafHalf,topU+leafHalf,landingY,eave-.49,.026);
 shallowRoof(s,tag,shell.p,shell.c,eave,peak,.68,"fadedZincRoof","shopCharcoal");
 // The whole stair is visible from the west street. Preserve its long rising silhouette in
 // Far without repeating thin rail hardware; Mid/Near retain an open (not solid-box) flight.
 const f=(t:number,d:number,y:number)=>west.at(stairsBase+(topU-stairsBase)*t,y,d);
 const fromY=.49,along=.84,depth=.99,stepCount=s.lod==="near"?17:s.lod==="mid"?12:5;
 const tangent:XZ=[(west.b[0]-west.a[0])/west.length,(west.b[1]-west.a[1])/west.length];
 const normal:XZ=[west.normal[0],west.normal[2]];
 // The observed concrete base extends beneath the lower flight. Its riser and upper landing
 // meet the continuous wall physically instead of stopping just short of the building.
 s.box(tag+".west.stairFoot","partialPhotoConcreteStairFoot","seamConcrete",west.at(stairsBase,.245,.50),
  tangent,normal,1.3,.49,1);
 const at=(t:number)=>fromY+(landingY-fromY)*t;
 for(const side of [.19,depth])s.rod(tag+".west.stairStringer","partialPhotoStairStringer","deepBrick",f(0,side,fromY),f(along,side,landingY),.075,.075,4);
 for(let i=0;i<stepCount;i++){
  const t0=i/stepCount*along,t1=(i+1)/stepCount*along,yy=at((i+1)/stepCount);
  s.quad(tag+".west.treads","partialPhotoStairTread","door",f(t0,.19,yy),f(t1,.19,yy),f(t1,depth,yy),f(t0,depth,yy),[0,1,0]);
 }
 s.box(tag+".west.landing","partialPhotoStairLanding","door",west.at(.48,landingY-.062,depth/2),
  tangent,normal,.18*west.length,.124,depth);
 for(const side of [.19,depth])s.rod(tag+".west.stairRail","partialPhotoStairRail","door",f(0,side,fromY+.89),f(along,side,landingY+.89),.034,.034,4);
 if(s.lod!=="far")for(let i=0;i<=6;i++){
  const t=i/6*along,y=at(i/6);
  s.rod(tag+".west.stairPost","partialPhotoStairPost","door",f(t,depth,y),f(t,depth,y+.89),.028,.028,5);
 }
};
