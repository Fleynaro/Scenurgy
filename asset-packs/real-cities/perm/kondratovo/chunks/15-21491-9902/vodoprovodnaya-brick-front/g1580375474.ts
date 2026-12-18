import {observedCard,Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import {gableProfile,type GableRoof} from "../../../construction/gable-roof";
import {sceneFrame,outside} from "./source-frame";
import source from "./g1580375474.source.json";
export const brickFourSource=source, brickFourFrame=sceneFrame(source);
const {a,ownerCell,origin}=brickFourFrame;
export const brickFourEave=9.4,brickFourRoof=13.45;
const viewed=["1408469300_648946259_23_1758789049","1408471340_648944103_23_1758789046"] as const;
const roofInk="fadedZincRoof", brick="russet";
const key="kondratovo.vodoprovodnaya.four."+source.id;
/** Larger 9m brick portion has the only clearly visible ridge. The 6m
 * attached wing and its hidden roof remain archive-height; the shared
 * edge has no doubled low wall. Heights are visual estimates, not survey. */

/** The photographs show tall sash bays, not the broad rectangular pattern
 * used by generic towers. Paint disjoint brick and reveal pieces on the
 * source plane, with recesses always pointing into the occupied volume. */
function portraitWall(s:Survey,id:string,x:XZ,y:XZ,n:XZ,top:number,edge:number){
 const l=Math.hypot(y[0]-x[0],y[1]-x[1]),u:XZ=[(y[0]-x[0])/l,(y[1]-x[1])/l],no:XYZ=[n[0],0,n[1]];
 const p=(a:number,h:number,d=0):XYZ=>[x[0]+a*u[0]-n[0]*d,h,x[1]+a*u[1]-n[1]*d];
 const wall=(role:string,ink:Ink,l:number,r:number,b:number,t:number,d=0)=>{
  if(r-l>1e-5&&t-b>1e-5)s.quad(id+"."+role,role,ink,p(l,b,d),p(r,b,d),p(r,t,d),p(l,t,d),no);
 };
 wall("brickPlinth","seamConcrete",0,l,0,.26);
 wall("eaveBrick",brick,0,l,8.0,top);
 const slots=edge===2?[.35,.67]:edge===5?[.30,.64]:edge===0?[.19,.47,.77]:[.22,.50,.78];
 const band=[.26,2.95,5.51,8] as const;
 let total=0;
 for(let f=0;f<3;f++){
  const b=band[f]!,t=band[f+1]!,lo=b+.64,hi=t-.42;
  let previous=0;
  for(const [j,c] of slots.entries()){
   const mid=l*c,w=s.lod==="far"?.91:1.04,left=mid-w*.5,right=mid+w*.5;
   wall("portraitBrick",brick,previous,left,b,t);
   wall("portraitBrick",brick,left,right,b,lo);
   wall("portraitBrick",brick,left,right,hi,t);
   const broken=s.lod!=="far";
   if(broken){
    wall("paintedFrame","frame",left,left+.05,lo,hi,.014);
    wall("paintedFrame","frame",right-.05,right,lo,hi,.014);
    wall("windowLintel","frame",left+.05,right-.05,hi-.07,hi,.016);
    wall("windowSill","sill",left+.05,right-.05,lo,lo+.07,.016);
   }
   const a=broken?.05:0,m=broken?.07:0;
   wall("portraitWindow",(f+j)%5===0?"glass":"glass2",left+a,right-a,lo+m,hi-m,.032);
   if(s.lod==="near")wall("sashMullion","frame",mid-.020,mid+.020,lo+m,hi-m,.013);
   previous=right;total++;
  }
  wall("portraitBrick",brick,previous,l,b,t);
 }
 return total;
}
function shape(s:Survey,local:boolean,detailed:boolean){
 const at=(p:XZ):XZ=>[p[0]-(local?origin[0]:0),p[1]-(local?origin[1]:0)];
 const p3=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
 let rendered=0;
 for(const part of source.parts)for(const frag of part.fragments){
  const high=part.id==="1562720915",g=frag.polygons[0]!,r=g.ring.map(g=>at(a(g))),heading=key+"."+part.id;
  const ux=r[7]?.[0]! - r[0]![0],uz=r[7]?.[1]! - r[0]![1],length=Math.hypot(ux,uz);
  const study:GableRoof={sourceHeightM:part.heightM,eaveM:brickFourEave,ridgeM:12.52,
   approximateRangeM:[12,15],across:[ux/length,uz/length],material:roofInk,stationIds:viewed,atticLights:false};
  const pitch=high&&detailed?gableProfile(study,r,heading,s):undefined,h=pitch?brickFourEave:part.heightM;
  for(const [ia,ib,ic] of g.top){
   const f=[r[ia!]!,r[ib!]!,r[ic!]!] as const;
   if(pitch)pitch.slope(f);
   else s.tri(heading+".roof","sourceRoof",high?roofInk:"roof",p3(f[0],h),p3(f[1],h),p3(f[2],h),[0,1,0]);
  }
  for(const [i,line] of frag.walls.entries()){
   const ga=a(line[0]!),gb=a(line[1]!),x=at(ga),y=at(gb),nout=outside(ga,gb,[g.ring]),normal:XYZ=[nout[0],0,nout[1]];
   const shared=high?i===6:i===2,face=heading+".wall."+i,style:Ink=high?brick:"baseGray";
   if(shared&&!high)continue;
   if(shared)s.quad(face,"sourceWall",style,p3(x,6),p3(y,6),p3(y,h),p3(x,h),normal);
   else if(pitch&&[0,2,5,7].includes(i)){
    rendered+=portraitWall(s,face,x,y,nout,h,i);
   }else s.quad(face,"sourceWall",style,p3(x,0),p3(y,0),p3(y,h),p3(x,h),normal);
   pitch?.wall(face+".roofClosure",x,y,brick,normal);
   if(pitch&&i===2){
    // The small projection is in the source ring. Shape the prominent
    // cross-gable over exactly that face, terminating inward into own roof.
    const vv=(x0:XZ,dy:number,d:number):XYZ=>[x0[0]-nout[0]*d,dy,x0[1]-nout[1]*d];
    const c:XZ=[(x[0]+y[0])*.5,(x[1]+y[1])*.5],e=brickFourEave,tip=brickFourRoof;
    s.tri(face+".crossBrickGable","gablePediment",brick,vv(x,e,0),vv(y,e,0),vv(c,tip,0),normal);
    s.quad(face+".crossStandingSeamL","gableSlope",roofInk,vv(x,e,0),vv(x,e,3.8),vv(c,tip-1.6,3.8),vv(c,tip,0),[0,1,0]);
    s.quad(face+".crossStandingSeamR","gableSlope",roofInk,vv(c,tip,0),vv(c,tip-1.6,3.8),vv(y,e,3.8),vv(y,e,0),[0,1,0]);
   }
  }
 }
 return {sourceGroup:source.id,archiveEntranceCount:0,archiveMaxHeightM:9,visibleRoofApproxM:detailed?brickFourRoof:9,observedBays:rendered};
}
export function drawBrickFour(s:Survey,cell?:string,detailed=true){
 if(cell!==undefined&&cell!==ownerCell)return;
 return shape(s,false,detailed);
}
export const brickFourCard=observedCard("perm-kondratovo-vodoprovodnaya-4","Кондратово / Водопроводная, 4","Пермь / Кондратово / Водопроводная",
 "Кирпичный корпус с отдельным фронтоном по двум публичным ракурсам; положение строго архивное. Скрытая пристройка остаётся исходной.",lod=>{const s=new Survey(lod);return s.model(shape(s,true,true));});