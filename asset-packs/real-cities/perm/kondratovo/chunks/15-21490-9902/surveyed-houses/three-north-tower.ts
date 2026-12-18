import source from "./three-north-tower.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {apartmentWindow,balconyGuard} from "../../../construction/public-apartment-detail";
import {bank,field} from "../../../construction/registered-openings";
import {Survey,type XZ} from "../../../../../construction/observed-model";
import {sourcePoint} from "../../../coords";

const SOUTH=["1408429649_648987056_23_1691911043","1408429703_648985405_23_1691911048","1408429947_648991996_23_1691911029"];
const EAST=["1408430621_648984001_23_1691911056","1408431731_648984024_23_1691911059","1408433795_648984069_23_1691911066","1408434898_648982036_23_1759222467"];
const NORTH=["1408427537_648975063_23_1691908626","1408424226_648975546_23_1691908634"];
const atFloor=(h:number,f:number)=>h*(.076+(f+.5)*.103);
const archiveM=source.parts[0]!.height;
const visualM=29.4,rearCrownM=32.1;

function eastEnd(w:ReviewedWall){
 const {length:L,h,plinth,rect,lod}=w;
 // NOT an apartment-facing wall: the independent end-on 2023 and 2025
 // exposures show nine large warm ochre bands and no rows of windows.
 field(w,"eastSolidOchre","warmBrick",0,L,plinth,h,.019);
 field(w,"eastWeatherLow","warmBand",.06,L-.06,plinth,h*.241,.023);
 field(w,"eastSunbleachedTop","honey",.05,L-.05,h*.66,h-.036,.023);
 const step=h*.108;
 for(let f=1;f<=8;f++){
  const y=plinth+.78+f*step;
  if(y+.033<h)rect("eastStackJoint."+f,"masonryJoint","seamConcrete",.045,L-.045,y,y+(lod==="far"?.061:.035),.033);
 }
 rect("eastTallButtJoint","masonryJoint","warmBand",L*.542,L*.542+.047,h*.244,h-.054,.035);
 if(lod!=="far")for(const [i,t] of [.28,.57].entries())
  rect("eastLowerJoint."+i,"masonryJoint","deepBrick",L*t,L*t+.035,plinth,h*.243,.036);
 return 0;
}
function southFront(w:ReviewedWall){
 const {h,length:L,lod,box,rect,plinth}=w;
 field(w,"sunlitSilicateBody","pale",0,L,plinth,h,.017);
 for(const [i,[lower,upper]] of [[.096,.154],[.442,.496],[.763,.816],[.966,.996]].entries())
  field(w,"continuousSilicatePier."+i,"chalk",L*lower!,L*upper!,plinth,h-.14,.027);
 let n=0;
 for(let f=0;f<9;f++){
  const y=atFloor(h,f);
  n+=apartmentWindow(w,"sunlitEastSash."+f,L*.081,y,1.31,1.38,2,f);
  n+=apartmentWindow(w,"centralSash."+f,L*.626,y,.91,1.22,2,f+1);
  if(!f)continue; // Leaves and the low extension screen the ground end.
  // Tall broad uninterrupted oriel, shallower narrower west stack. Neither
  // one is transposed onto the adjacent facade return or the blank east end.
  for(const [j,[frac,width,depth]] of [[.313,5.62,.73],[.858,2.77,.44]].entries()){
   const u=L*frac!,tag=(j?"narrowWestLoggia.":"wideSouthLoggia.")+f;
   const d=lod==="far"?.21:lod==="mid"?depth!*.72:depth!;
   box(tag+".ledge","balconySlab","sill",u,y-.90,width!+.14,.117,d+.12);
   box(tag+".apron","balconyParapet",j?"pale":"chalk",u,y-.58,width!,.63,d+.04);
   const open=!j&&(f===3||f===8);
   if(open){
    rect(tag+".inset","balconyReveal","deepBrick",u-width!*.49,u+width!*.49,y-.23,y+.65,.025);
    balconyGuard(w,tag+".guard",u,width!,y-.78,y-.22,d+.02,"zinc");
    n+=apartmentWindow(w,tag+".inner",u,y,width!*.70,1.27,5,f);
   }else n+=apartmentWindow(w,tag,u,y,width!,1.28,j?4:8,f+j*3,d);
   if(lod==="near")rect(tag+".head","lintel",j?"pale":"chalk",u-width!*.50,u+width!*.50,y+.67,y+.74,d+.004);
  }
 }
 return n;
}
function northFront(w:ReviewedWall){
 const {length:L,h,plinth,lod}=w;
 field(w,"northQuietBuff","warmBrick",0,L,plinth,h,.015);
 let n=0;
 // The upper banks can be identified behind the trees from both north
 // stations. Do not copy the open south balconies onto this quieter wall.
 for(let f=0;f<9;f++){
  const y=atFloor(h,f);
  for(const [j,u] of [L*.173,L*.795].entries())
   n+=bank(w,{id:"northWindowRibbon."+j+"."+f,centre:u,width:j?5.0:4.48,centreY:y,height:1.28,
    panes:j?7:6,...(f>1?{depth:lod==="far"?.19:.25,apron:"pale" as const,lowerPanelH:.29}:{})});
  if(f>1)for(const [j,u] of [L*.394,L*.577].entries())
   n+=apartmentWindow(w,"rearStairLight."+j+"."+f,u,y+.02,.86,1.05,1,f);
 }
 return n;
}
function panoramaWall(w:ReviewedWall){
 if(w.edgeIndex===0)return eastEnd(w);
 if(w.edgeIndex===3)return southFront(w);
 if(w.edgeIndex===11)return northFront(w);
 if(w.edgeIndex===1){
  field(w,"steppedSashColumn","pale",0,w.length,w.plinth,w.h,.017);
  return Array.from({length:9},(_,f)=>apartmentWindow(w,"singleStepReturn."+f,w.length*.564,atFloor(w.h,f),1.31,1.33,2,f+3))
    .reduce<number>((a,b)=>a+b,0);
 }
 // Short blank recess returns are legible in the two oblique close views.
 return w.length<3.86?0:undefined;
}

const common=surveyedHouse(source,{
 displayNote:"северная кирпичная башня",
 description:"Дом №3 на севере: глухой охристый торец, на юге две разные линии лоджий, северные окна и небольшой перепад кровли. План и исходная высота 27 м сохранены.",
 unobserved:{family:"plain",wall:"warmBrick",detail:"honey",bayM:3.47},
 fronts:{south:{family:"plain",wall:"pale",detail:"stone",bayM:3.53}},
 sightings:[...SOUTH,...EAST,...NORTH],
 facadeEvidence:"public south and east independently matched; north upper windows/crown visible above trees; west and lower backs approximate",
 streetPlinth:"baseGray",floors:()=>9,
 calibratedFlat:{"772956065":{evidence:"multi-panorama-silhouette",sourceHeightM:archiveM,visualHeightM:visualM,workingRangeM:[27.5,32.1],
  compared:[{station:SOUTH[0]!,roofM:30.12},{station:SOUTH[1]!,roofM:28.41},{station:EAST[0]!,roofM:30.27},
   {station:NORTH[0]!,roofM:29.15},{station:NORTH[1]!,roofM:29.78}]}},
 buildObservedWall:(w,mode)=>mode==="panorama"?panoramaWall(w):undefined,
} satisfies HouseReview);
const points=source.parts[0]!.rings[0]!.map(p=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!));
function roofStep(d:Survey,centred:boolean){
 // Both northern obliques show a narrow raised box, not a tenth apartment
 // storey. Front/rear planes remain within the original ring. Depth unseen.
 const a=points[11]!,b=points[0]!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),
  t:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[-t[1],t[0]];
 const mid=(k:0|1)=>(Math.min(...points.map(p=>p[k]))+Math.max(...points.map(p=>p[k])))*.5;
 const [ox,oz]=centred?[mid(0),mid(1)]:[0,0];
 const e=a[0]+t[0]*12.74-n[0]*1.49-ox,z=a[1]+t[1]*12.74-n[1]*1.49-oz;
 const tag="kondratovo.772956065.772956065.northRoofStep";
 d.box(tag,"roofVolume","warmBrick",[e,(visualM+rearCrownM)*.5,z],t,n,7.36,rearCrownM-visualM,2.89);
 // Thin flashing cap is inside the rear roof edge, without false wiring or roof access geometry.
 if(d.lod!=="far")d.box(tag+".flashing","roofFlashing","fadedZincRoof",[e,rearCrownM-.05,z],t,n,7.47,.10,2.92);
}
export const houseThreeNorthTower:typeof common={
 card:{...common.card,build(v){
  const m=common.card.build(v);
  if(v.heightMode==="archive")return m;
  const d=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");roofStep(d,true);
  return {...m,meshes:[...m.meshes,...d.model().meshes],facts:{...m.facts,renderedRoofMaxM:rearCrownM,visibleBodyHeightEstimateM:visualM}};
 }},
 place(d,mode="panorama"){
  const set=common.place(d,mode);
  if(mode==="archive")return set;
  roofStep(d,false);
  return {...set,renderedRoofMaxM:rearCrownM};
 },
};
