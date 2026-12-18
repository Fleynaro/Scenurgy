import source from "./four-east.json";
import {sourcePoint} from "../../../coords";
import {apartmentWindow,balconyGuard} from "../../../construction/public-apartment-detail";
import {surveyedHouse,type HouseReview,type ReviewedWall,type WallRecess} from "../../../construction/surveyed-house";

const southViews=["1408427161_649003202_23_1691910964","1408428712_649003180_23_1691910959","1408430335_649003247_23_1691910955"];
const eastViews=["1408431253_649001574_23_1691910999","1408430991_648998318_23_1691911008",
  "1408430812_649000013_23_1759224029","1408433741_649000620_23_1759224039"];
const northViews=["1408428307_648998307_23_1759224023","1408425181_648998026_23_1759224017"];
const atFloor=(h:number,f:number)=>h*(.143+f*.185);
/** This compact №4 is not the larger №4 on Karl Marx. Edge 5 is the verified
 * courtyard/entrance elevation, edge 4 the quite different eastern street end. */
function southLoggias(h:number,l:number):readonly WallRecess[]{
 const width=l*.132;
 return [.234,.756].flatMap((f,k)=>Array.from({length:4},(_,j)=>{
  const y=atFloor(h,j+1);
  return {id:"south."+k+"."+(j+1),left:l*f-width*.5,right:l*f+width*.5,bottom:y-1.08,top:y+1.12,
   depth:.84,back:"warmBand",returns:"pale"};
 }));
}
function east(w:ReviewedWall){
 const {h,length:l,rect,box,lod}=w;let n=0;
 for(let j=0;j<7;j++){
  const u=l*(.103+j*.132);
  for(let f=0;f<5;f++){
   const y=atFloor(h,f),tag="east."+j+"."+f;
   if(j===3&&f>0){
    // Four projecting slabs on one axis only; no winter garden or cloned
    // stack on the adjoining window strips. Presence is certain, depth inferred.
    const bottom=y-.99,width=1.98,depth=lod==="far"?.57:.74;
    box(tag+".slab","balconySlab","sill",u,bottom,width,.151,depth);
    balconyGuard(w,tag+".guard",u,width,bottom+.065,bottom+.855,depth,"zinc",f===1?"pale":undefined);
    n+=apartmentWindow(w,tag,u,y,1.14,1.57,2,f+2,.018);
   }else n+=apartmentWindow(w,tag,u,y,j===3?1.57:1.28,1.29,2,j+f);
  }
 }
 if(lod!=="far")rect("east.lowCourse","brickBelt","sill",.01,l-.01,3.2,3.27,.022);
 return n;
}
const point=(p:number[])=>sourcePoint(source.anchorTile[1]!,p[0]!/source.units,p[1]!/source.units,source.anchorTile[0]!);
const southBase=point(source.parts[0]!.rings[0]![5]!);
const entryAnchor=point(source.doors[0]!.point);
function south(w:ReviewedWall){
 const {h,length:l,rect,box,lod,tangent}=w;let n=0;
 for(const [j,frac] of [.35,.502,.632].entries())for(let f=0;f<5;f++){
  const u=l*frac,y=atFloor(h,f);
  n+=apartmentWindow(w,"south.window."+j+"."+f,u,y,j===1?3.9:1.67,1.39,j===1?4:2,j+f*2);
 }
 for(const v of southLoggias(h,l)){
  const y=v.bottom+1.08,u=(v.left+v.right)*.5,width=v.right-v.left;
  const nearEntry=v.id.endsWith(".1"),glazed=v.id==="south.0.2";
  if(glazed)rect(v.id+".lowerGlass","balconyParapet","smokeGlass",v.left+.05,v.right-.05,v.bottom,v.bottom+.83,-.016);
  else balconyGuard(w,v.id+".guard",u,width,v.bottom+.05,v.bottom+.89,.023,"zinc",nearEntry?"balconyBrick":undefined);
  n+=apartmentWindow(w,v.id+".deepWindow",u,y,width*.68,1.34,3,Math.round(y),-.814);
 }
 // Low enclosed bay on the west side of this specific entrance elevation.
 rect("south.lowInset","porchPanel","salmonPanel",l*.687,l*.830,1.07,3.47,.012);
 n+=apartmentWindow(w,"south.lowInset.window",l*.757,atFloor(h,0),3.7,1.46,3,3,.019);
 // The camera shows a broad, low, brick-framed concrete shelter, not
 // an alternate entry. Ornament is centred on the unchanged archive door.
 const u=(entryAnchor[0]-southBase[0])*tangent[0]+(entryAnchor[1]-southBase[1])*tangent[1];
 box("south.entrance.canopy","entranceCanopy","sill",u,2.77,3.54,.21,1.22);
 box("south.entrance.landing","entranceLanding","sill",u,.195,2.8,.39,.91);
 box("south.entrance.step","entranceStep","stone",u,.098,2.98,.195,1.24);
 box("south.entrance.westReveal","porchPier","pale",u+1.30,1.57,.29,2.40,.27);
 box("south.entrance.eastReveal","porchPier","pale",u-1.30,1.57,.30,2.40,.27);
 rect("south.entrance.infill","doorFrame","deepBrick",u-1.13,u-.55,.40,2.55,.062);
 rect("south.entrance.infill2","doorFrame","warmBand",u+.56,u+1.12,.40,2.54,.062);
 if(lod==="near")rect("south.lowCourse","brickBelt","sill",.01,l-.01,3.43,3.51,.051);
 return n;
}
const design:HouseReview={
 description:"Восточный дом №4, не №4 по Карла Маркса. Светлый кирпич, один ряд открытых балконов на торце и две группы глубоких лоджий на южном фасаде. Подъезд сохранён в точке из карты.",
 displayNote:"восточный корпус",
 unobserved:{family:"plain",bayM:3.47,wall:"pale",detail:"sill"},
 // Leaves screen the northern facade in both dated looks. Keep simple visible
 // massing without transposing the fully observed eastern stack to the back.
 fronts:{north:{family:"open-balcony",bayM:6.14,wall:"pale",detail:"warmBrick"}},
 sightings:[...southViews,...eastViews,...northViews],
 facadeEvidence:"separate south double recess and east four-slab stack; north is partially tree screened; west approximate",
 streetPlinth:"sill",
 calibratedFlat:{"105891198":{evidence:"multi-panorama-silhouette",sourceHeightM:15,visualHeightM:15,
   workingRangeM:[13.6,17.4],compared:[{station:eastViews[0]!,roofM:14.4},{station:eastViews[1]!,roofM:16.9},
    {station:eastViews[2]!,roofM:14.8},{station:eastViews[3]!,roofM:15.2}]}},
 floors:()=>5,
 wallRecesses:(w,mode)=>mode==="panorama"&&w.edgeIndex===5?southLoggias(w.h,w.length):[],
 buildObservedWall:(w,mode)=>mode==="archive"?undefined:w.edgeIndex===4?east(w):w.edgeIndex===5?south(w):
  w.length<5.55?0:undefined,
};
export const houseFourEast=surveyedHouse(source,design);
