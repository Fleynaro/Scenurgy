import source from "./two-one.json";
import {surveyedHouse,type HouseReview,type ReviewedWall} from "../../../construction/surveyed-house";
import {apartmentWindow,balconyGuard} from "../../../construction/public-apartment-detail";
import {Survey} from "../../../../../construction/observed-model";
import {drawTwoOneRedRoof,twoOneEaveM,twoOneRidgeM,twoOneMaxM,twoOneRoofSightings} from "./two-one-roof";

type Tone="normal"|"stair"|"glassIn"|"glassOut";
type Bay=readonly [u:number,width:number,style?:Tone];
/** Wall-local metre guides for the long grey portion. Groups on this property
 * are not mirrored: a recessed glazed bank on the north does not imply a
 * matching projecting balcony on the southern public elevation. */
const paleBays:Readonly<Record<number,readonly Bay[]>>={
 9:[[3.10,4.07,"glassIn"]],
 11:[[3.30,1.39],[6.36,1.20],[10.23,3.35,"glassOut"],[15.33,4.24,"glassIn"],[19.35,1.52]],
 13:[[2.14,1.40],[5.50,3.36,"glassOut"],[8.91,1.36]],
 15:[[2.40,4.12,"glassIn"],[6.22,1.22],[9.46,1.28],[12.68,3.17,"glassOut"],[17.70,4.3,"glassIn"]],
 17:[[2.76,3.7,"glassIn"]],18:[[3.15,1.32],[7.38,1.35],[10.81,1.42]],
 19:[[4.26,1.58],[7.52,1.20,"stair"],[12.64,1.68]],
 21:[[2.89,4.29,"glassIn"]],
 23:[[2.73,1.19,"stair"],[6.11,1.72],[10.22,1.41],[14.68,1.05,"stair"],[18.90,1.74],[22.87,1.49],[25.16,1.07]],
 25:[[2.20,4.06,"glassIn"]],
 27:[[1.89,1.70],[5.31,1.05,"stair"],[9.34,1.60],[12.76,1.41]],
};
const redEdges=new Set([0,1,2,3,4,5,6,7,8,28,29,30,31]);
const reddest:Readonly<Record<number,readonly Bay[]>>={
 1:[[3.04,4.22,"glassIn"]],3:[[2.93,1.28],[4.77,1.28]],
 5:[[3.79,4.88,"glassIn"]],7:[[2.12,3.49,"glassIn"],[5.6,2.7,"glassIn"]],
 29:[[2.67,1.64],[6.14,1.46],[9.06,1.01,"stair"],[12.53,1.74],[16.18,5.01,"glassIn"],
  [20.46,1.71],[23.69,1.07,"stair"],[26.76,1.53],[30.08,1.37]],
 30:[[4.42,1.44],[8.46,1.51]],31:[[3.67,4.40,"glassIn"]],
};
function exact(w:ReviewedWall){
 const {length:l,h,edgeIndex:e,rect,box,plinth,lod}=w, brick=redEdges.has(e);
 if(brick)rect("rustWing","brickField","rust",0,l,plinth,h,.009);
 const guide=(brick?reddest:paleBays)[e];
 if(!guide)return 0; // Recess returns and sub-metre footprint changes stay solid.
 let n=0;
 for(const [j,[u,width,tone="normal"]] of guide.entries())for(let f=0;f<5;f++){
  const y=h*(.147+f*.174),tag=(brick?"rust":"silicate")+"."+j+"."+f;
  if(u-width*.5<.01||u+width*.5>l-.01||!w.showAt(u,y))continue;
  const arch=e===29?[.80,4.10]:e===7?[2.09,5.62]:undefined;
  if(f===0&&arch&&u+width/2>arch[0]!&&u-width/2<arch[1]!)continue;
  if(tone==="glassIn"||tone==="glassOut"){
   const outward=tone==="glassOut", depth=outward&&f>0?(lod==="far"?.29:lod==="mid"?.66:.80):.048;
   const open=outward&&f===4&&(e===13||e===11)||brick&&e===29&&f===4;
   if(outward||brick&&e!==29&&f>0)box(tag+".lowerPanel","balconyParapet",
    outward&&(j+f+e)%9===0?"salmonPanel":brick?"balconyBrick":"sill",u,y-.91,width,.53,depth+.045);
   if(outward&&f>0)box(tag+".ledge","balconySlab","sill",u,y-1.19,width+.08,.113,depth+.071);
   if(open){
    rect(tag+".shade","loggiaReveal","deepBrick",u-width/2,u+width/2,y-.63,y+.72,.023);
    balconyGuard(w,tag+".bars",u,width,y-.92,y-.22,depth,"zinc");
   }else n+=apartmentWindow(w,tag,u,y,width,1.31,width>=4.8?7:width>=3.9?6:5,j*2+f*3,depth);
   if(lod==="near"&&!outward)rect(tag+".head","lintel",brick?"sill":"pale",u-width*.52,u+width*.52,y+.73,y+.8,.061);
  }else n+=apartmentWindow(w,tag,u,y,width,tone==="stair"?.64:1.28,tone==="stair"?1:2,j+f*3,.018);
 }
 if(lod!=="far"&&l>5&&w.outward[1]>.6){
  const y=h*.248;
  rect("streetCourse","baseCourse",brick?"warmBand":"sill",.01,l-.01,y,y+.083,.034);
 }
 // The through-arch reads from the sidewalk. This decorative shadow stays
 // behind its piers; no 3D passage or redesigned door is added to the archive.
 if(e===29||e===7){
  const u=e===29?2.45:3.85,width=e===29?3.3:3.53;
  rect("openBay.visual","shadowedExteriorBay","black",u-width/2,u+width/2,.029,3.03,.026);
  box("openBay.header","canopyLintel","baseGray",u,3.13,width+.26,.25,.54);
 }
 return n;
}
const common=surveyedHouse(source,{
 description:"Дом 2/1: длинный светлый кирпичный корпус с отдельным красным крылом. Металлические скаты и небольшие слуховые окна только на красном крыле, стеклянные и открытые лоджии различаются по сторонам.",
 unobserved:{family:"plain",bayM:3.66,wall:"pale",detail:"sill"},fronts:{},
 sightings:[...new Set([...twoOneRoofSightings,"1408415201_649005077_23_1691910852","1408417372_649005358_23_1691910859",
  "1408419615_649005425_23_1691910865","1408420093_649005437_23_1691910866","1408421453_649005358_23_1691910914",
  "1408423194_649005571_23_1691910919","1408425312_649006178_23_1691910926","1408417527_649010209_23_1759224142",
  "1408414646_649010074_23_1759224153","1408426696_649010826_23_1759224129"])],
 facadeEvidence:"2023 north and 2025 south; red roof only over east wing; glazed and open balconies independent; external arch visual only",
 streetPlinth:"baseGray",floors:()=>5,
 calibratedFlat:{"3303596845":{evidence:"multi-panorama-silhouette",sourceHeightM:15,visualHeightM:twoOneEaveM,workingRangeM:[14.4,17.1],
  compared:[{station:twoOneRoofSightings[0],roofM:16.88},{station:twoOneRoofSightings[1],roofM:15.65},
   {station:twoOneRoofSightings[2],roofM:14.48}]}},
 buildObservedWall:(w,mode)=>mode==="panorama"?exact(w):undefined,
} satisfies HouseReview);
export const houseTwoOne:typeof common={
 card:{...common.card,build(v){
  const m=common.card.build(v);
  if(v.heightMode==="archive")return m;
  const d=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");drawTwoOneRedRoof(d,true);
  return {...m,meshes:[...m.meshes,...d.model().meshes],facts:{...m.facts,renderedRoofMaxM:twoOneMaxM,
   brickWingRidgeEstimateM:twoOneRidgeM}};
 }},
 place(d,mode="panorama"){
  const set=common.place(d,mode);
  if(mode==="archive")return set;
  drawTwoOneRedRoof(d,false);
  return {...set,renderedRoofMaxM:twoOneMaxM};
 },
};
