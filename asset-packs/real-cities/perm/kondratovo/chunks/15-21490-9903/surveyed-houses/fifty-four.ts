import {Survey,type XZ,type XYZ} from "../../../../../construction/observed-model";
import source from "./fifty-four.json";
import {sourcePoint} from "../../../coords";
import {bank} from "../../../construction/registered-openings";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";

const primary="1580486834", facadeEdge=2, atticEdge=11;
const main=source.parts.find(p=>p.id===primary)!;
const ring=main.rings[0]!.map(([east,north])=>sourcePoint(source.anchorTile[1]!,east!/source.units,north!/source.units,source.anchorTile[0]!));
const [a,b]=[ring[facadeEdge]!,ring[facadeEdge+1]!],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
// Read the roof axis from the actual long archive wall. Parallax of the
// two distinctive ridge ends in the public photos supports this bearing.
const across:XZ=[-dz/len,dx/len];
const roofaxis=(p:XZ)=>p[0]*across[0]+p[1]*across[1];
const v=ring.map(roofaxis),lo=Math.min(...v),hi=Math.max(...v),half=(hi-lo)/2,peak=(hi+lo)/2;
const eave=4.65,ridge=9.35,shoulder={fraction:.23,heightM:5.46};
const directions=[
 "1408393076_649020763_23_1759223640",
 "1408389861_649016070_23_1691911503",
 "1408390344_649018181_23_1759223631",
 "1408392265_649020471_23_1759223636",
 "1408393452_649018764_23_1759223647",
] as const;
export const fiftyFourObservedFace={
 sourceGroup:source.group,part:primary,facadeEdge,atticEdge,across,
 archiveHeight:6,eave,ridge,relativeBaseUncertaintyM:.8,sourceViews:directions,
 verifiedRoles:["long covered exterior gallery","northwest paired attic sash"],
} as const;
function ridgeY(p:XZ){
 const d=Math.abs(roofaxis(p)-peak),limit=half*(1-shoulder.fraction);
 return d>limit?eave+(half-d)/(half-limit)*(shoulder.heightM-eave):ridge-d/limit*(ridge-shoulder.heightM);
}
function glazing(w:ReviewedWall){
 // Above the obscured lower level, the broad gallery sill is visible from
 // two oblique viewpoints. It projects from (and physically joins) the
 // recorded wall but is not a new structural/site footprint.
 const L=w.length,deck=1.84;
 w.box("galleryDeck","observedRaisedGalleryEdge","deepBrick",L*.48,deck-.078,L*.94,.156,.92);
 w.box("galleryEaveTrim","observedSlopingEaveTrim","weatheredGreenRoof",L*.5,w.h-.11,L*.992,.145,.105);
 w.rect("galleryShade","shadedTimberSoffit","shopWalnut",L*.012,L*.987,w.h-.33,w.h-.18,.032);
 let n=0;
 for(const [spot,width,pane,i] of [[.135,.91,2,0],[.365,1.05,2,1]] as const){
  n+=bank(w,{id:"gallerySash."+i,centre:L*spot,centreY:3.22,width,height:1.28,panes:pane,surround:"frame",glass:["curtain","glass3","smokeGlass"]});
 }
 // This is a tall glazed architectural panel visible above the rim, not a
 // mapped ground entrance or a simulated operable door into the property.
 const u=L*.626,lightBot=deck+.081,lightTop=3.85,W=.704;
 w.rect("galleryTallCase","observedTallGlazingFrame","frame",u-W/2,u+W/2,lightBot,lightTop,.058);
 for(const [j,lo,hi] of [[0,lightBot+.065,2.44],[1,2.50,lightTop-.07]] as const){
  w.rect("galleryTallGlass."+j,"observedTallGlazingPane","smokeGlass",u-W/2+.065,u+W/2-.065,lo,hi,.072);
 }
 return n+1;
}
function highSashes(w:ReviewedWall){
 const a=ring[atticEdge]!,b=ring[0]!;
 const edge=(t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 let lights=0;
 // Only the paired narrow lights on the identified near gable are drawn;
 // the less legible opposite gable is an unclaimed plain wall.
 for(const [i,t] of [.422,.627].entries()){
  const wM=.49,halfL=wM/w.length/2,upper=Math.min(ridgeY(edge(t-halfL)),ridgeY(edge(t+halfL)))-.29;
  const bottom=5.70,top=Math.min(6.96,upper),u=w.length*t;
  if(top<=bottom+.38)continue;
  const keys=[u-wM/2,u+wM/2] as const;
  w.rect("atticCase."+i,"observedNarrowAtticCasing","frame",keys[0],keys[1],bottom,top,.046);
  w.rect("atticGlass."+i,"observedNarrowAtticGlass","glass3",keys[0]+.048,keys[1]-.044,bottom+.059,top-.059,.057);
  if(w.lod==="near"){
   w.rect("atticMullion."+i,"atticSashBar","frame",u-.019,u+.019,bottom+.05,top-.05,.069);
   w.box("atticSill."+i,"shortRainSill","sill",u,bottom-.035,wM+.063,.058,.099);
  }
  lights++;
 }
 return lights;
}

const design:HouseReview={
 description:"Дом 54: зелёная крыша с переломом нижнего ската, красная стена и приподнятая галерея. Архивный план и исходная высота не меняются; подтверждены только видимые с дороги стороны.",
 unobserved:{family:"plain",bayM:3.68,wall:"warmBrick",detail:"russet"},
 fronts:{east:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"},west:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"},north:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"},south:{family:"plain",bayM:3.74,wall:"russet",detail:"darkBrick"}},
 facadeEvidence:"Длинная галерея и пара окон на северо-западном фронтоне; скрытые стены сохранены схематично.",
 sightings:directions,
 floors:()=>1,
 photographedRoof:{
  [primary]:{sourceHeightM:6,eaveM:eave,ridgeM:ridge,approximateRangeM:[8,11],across,material:"weatheredGreenRoof",
   shoulder,atticLights:false,stationIds:directions}
 },
 buildObservedWall(w,mode){
  if(mode==="archive"||w.partId!==primary)return;
  if(w.edgeIndex===facadeEdge)return glazing(w);
  if(w.edgeIndex===atticEdge)return highSashes(w);
  return 0;
 },
};
const baseHouse=surveyedHouse(source,design);
const allPoints=source.parts.flatMap(p=>p.rings.flatMap(r=>r.map(([x,z])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!))));
const middle=(i:0|1)=>(Math.min(...allPoints.map(v=>v[i]))+Math.max(...allPoints.map(v=>v[i])))/2;
const tangent:XZ=[dx/len,dz/len];
/** The visible thin sheet extends past the wall above the covered raised
 * exterior. Its thickness, support and drip edge are separately actual
 * solids, not a second base or a claim about the unseen property. */
function galleryEave(s:Survey,centered=false){
 const ox=centered?middle(0):0,oz=centered?middle(1):0,part="kondratovo.1580478404.1580486834.exterior.";
 const p=(u:number):XZ=>[a[0]+u*dx,a[1]+u*dz];
 const V=(u:number,depth:number,y:number):XYZ=>{const [x,z]=p(u);return [x-ox+depth*across[0],y,z-oz+depth*across[1]];};
 const h=(u:number,depth:number)=>ridgeY(p(u))-.24*depth;
 const U=.006,W=.993,D=1.04,thickness=.068;
 const strip=(u:number,d:number,t:number)=>V(u,d,h(u,d)-t);
 const roofFacing:XYZ=[.24*across[0],1,.24*across[1]];
 s.quad(part+"eaveSlope","projectedGalleryRoofSheet","weatheredGreenRoof",strip(U,0,0),strip(W,0,0),strip(W,D,0),strip(U,D,0),roofFacing);
 s.quad(part+"eaveUnder","projectedGallerySoffit","shopWalnut",strip(U,0,thickness),strip(W,0,thickness),strip(W,D,thickness),strip(U,D,thickness),[0,-1,0]);
 s.quad(part+"eaveDrip","smallSheetEaveDrip","zinc",strip(U,D,thickness),strip(W,D,thickness),strip(W,D,0),strip(U,D,0),[across[0],0,across[1]]);
 for(const [u,sign] of [[U,-1],[W,1]] as const)
  s.quad(part+"eaveEnd","gallerySheetEdge","weatheredGreenRoof",strip(u,0,thickness),strip(u,D,thickness),strip(u,D,0),strip(u,0,0),[sign*tangent[0],0,sign*tangent[1]]);
 // These short piers are visible beyond the left/right mullions. Each base
 // meets the deck and is inset from its leading edge; no ground access route.
 for(const u of [.081,.348,.84]){
  const y=1.84+.305,width=u===.348?.24:.30;
  s.box(part+"galleryPier."+u,"observedGalleryBrickPier","russet",V(u,.735,y),tangent,across,width,.61,.255);
  if(s.lod!=="far")s.box(part+"galleryPierCap."+u,"weatheredPierCap","deepBrick",V(u,.735,y+.323),tangent,across,width+.038,.044,.287);
 }
 if(s.lod==="near")for(const [i,u] of [.13,.29,.45,.61,.77,.89].entries()){
  s.rod(part+"sheetJoint."+i,"standingSeam","roofCyan",strip(u,.06,-.005),strip(u,D-.018,-.005),.007,.007,4);
 }
}
export const houseFiftyFour={
 card:{...baseHouse.card,build:(v:Parameters<typeof baseHouse.card.build>[0])=>{
  const result=baseHouse.card.build(v);
  if(v.heightMode==="archive")return result;
  const s=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");galleryEave(s,true);
  return {...result,meshes:[...result.meshes,...s.model().meshes.map(m=>({...m,part:"gallery."+m.part}))]};
 }},
 place(s:Survey,mode:StudyHeightMode="panorama"){
  const facts=baseHouse.place(s,mode);if(mode!=="archive")galleryEave(s);
  return facts;
 }
};
