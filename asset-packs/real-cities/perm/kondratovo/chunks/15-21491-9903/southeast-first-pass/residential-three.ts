import {Survey,type XZ} from "../../../../../construction/observed-model";
import type {StudyHeightMode} from "../../../construction/surveyed-house";
import {drawThreeEasternCourtRelief,drawThreeEasternCourtWall,threeEasternCourtEvidence} from "./residential-three-eastern-court";
import {drawThreeWesternWing,threeWestWingStations} from "./residential-three-western-wing";
import input from "./residential-three.source.json";
import {observedFrontage,windows,type VerifiedSource} from "../../../construction/observed-frontage";

/** Individually owned public exterior; source geometry is in the common centimetre ENU frame. */
const original=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Дом №3 · юго-восток",category:"Дома",
 description:"Терракотовые панели, разные светлые лоджии и широкие белые входные порталы со ступенями сверены с двух наружных ракурсов. Отдельно восстановлен восточный дворовый ряд: два белых выступа, лестничные фрамуги и оттенок панелей по привязке MapToGame. Невидимые фасады схематичны.",
 witnesses:["1408449913_649042488_23_1691909451", "1408452078_649042073_23_1691909459", ...threeEasternCourtEvidence.stableLookupStations, ...threeEasternCourtEvidence.addedViewStations,...threeWestWingStations], mainInk:"salmonPanel",base:"seamConcrete",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  if(drawThreeEasternCourtWall(w)||drawThreeWesternWing(w))return;

  // The repeated red panel and pale loggia bands are visible from two street stations. Keep all 98 jogs of the house; never flatten it to the envelope.
  const floorCount=5,step=w.top/floorCount;
  if(w.length<1.6) return;
  const doors:Readonly<Record<number,number>>={95:1.298,90:6.376,86:1.581,81:6.699,71:6.378,63:6.668};
  const entrance=doors[w.edge];
  if(entrance!==undefined)w.wall("mappedEntrance","publicMappedDoor","door",entrance-.55,entrance+.55,.03,2.14,.085);
  // Projection of the two outer street views onto the unchanged source ring puts the cream stacks on edges 73 and 79.
  // This is not a repeated balcony texture: the horizontal balcony fronts project in front of recessed glazing.
  const verifiedStack=w.edge===73||w.edge===79;
  const stairFront=w.edge===71||w.edge===81;
  const bays=Math.max(1,Math.floor(w.length/3.05));
  const inwardNorth=[59,61,63,65,67,69,71,73,77,79,81,83,85].includes(w.edge);
  for(let f=0;f<floorCount;f++) {
   if(w.lod!=="far")w.wall("panelJ"+f,"panelJoint","sill",0,w.length,f*step+.10,f*step+.142,.027);
   if(verifiedStack&&f>0){
    const y=f*step, mid=w.length*.5, width=w.length-.06, bottom=y+.08;
    w.solid("observedLoggiaApron"+f,"projectingConcreteLoggia","chalk",mid,bottom+.42,width,.84,w.lod==="far"?.18:.34);
    if(w.lod!=="far"){
     w.solid("loggiaDrip"+f,"concreteDripLip","sill",mid,bottom+.86,width,.075,.36);
     w.wall("loggiaShade"+f,"balconySoffit","seamConcrete",.045,w.length-.045,y-.015,y+.07,.11);
    }
    const a=mid-width*.445,b=mid+width*.445;
    // The lower enclosure in the second witness is plaster infill around
    // a small pair of windows, unlike the long glazing of the floors above.
    if(w.edge===79&&f===1){
     w.wall("observedLoggiaInfill","opaqueCreamLoggia","chalk",a,b,y+.97,y+2.61,.069);
     windows(w,"observedLoggiaGlazing"+f,mid-width*.265,mid+width*.19,y+1.36,y+2.25,2,"skyGlass","frame");
    }else{
     windows(w,"observedLoggiaGlazing"+f,a,b,y+.97,y+2.55,f===2?3:4,f%2===0?"glass2":"skyGlass",f===2?"umber":"frame");
     if(w.lod!=="far"&&f===2)w.wall("observedOpaqueLeaf","weatheredLoggiaInfill","creamSlat",b-width*.18,b,y+1.01,y+2.50,.094);
    }
    continue;
   }
   for(let b=0;b<bays;b++){
    const u=(b+.5)*w.length/bays,bay=w.length/bays;
    if(f===0&&entrance!==undefined&&Math.abs(u-entrance)<(stairFront?2.16:1.50))continue;
    const balcony=inwardNorth&&w.length>7&&!stairFront&&b%4===0&&f>0;
    const shortStair=stairFront&&(b===1||b===2)&&f>0;
    const wide=Math.min(balcony?3.2:shortStair?1.72:1.48,bay*(balcony?.94:.65));
    if(balcony)w.wall("loggiaFront"+f+"_"+b,"balconySpandrel","chalk",u-wide/2-.06,u+wide/2+.06,step*f-.02,step*f+.94,.12);
    const y=f*step+(shortStair?(b===1?.37:1.61):balcony?.97:.82),height=shortStair?.63:balcony?1.57:1.36;
    windows(w,"glazing"+f+"_"+b,u-wide/2,u+wide/2,y,y+height,balcony?3:2,(f+b)%5===0?"glass2":"skyGlass","frame");
    if(w.lod!=="far"&&bay>2.65)w.wall("panelSeam"+f+"_"+b,"panelJoint","sill",u-bay*.44,u-bay*.44+.046,f*step+.14,Math.min(w.top-.026,(f+1)*step+.10),.034);
   }
  }
  if(stairFront&&entrance!==undefined){
   // Two actual court portals: broad box canopy, quarter-plane returns and
   // exterior treads. No duplicated new location: both use the same mapped
   // door anchors as before, and the original source roof/floorplan is untouched.
   const width=w.edge===71?7.04:6.62,front=entrance-(w.edge===71?.40:.0),depth=1.20,height=2.93;
   const lane=width*.305,plinth=w.lod==="far"?.14:.18;
   w.wall("observedPorchBacking","publicCanopyRearWall","chalk",front-width*.455,front+width*.455,plinth,2.70,.037);
   w.solid("observedPorchCap","entryCanopy","chalk",front,height,width,.47,depth);
   // Narrow vertical gaps between outer and inner uprights are visible in
   // both images; they are actual air, not black rectangles on a box.
   for(const [i,sign] of [-1,1].entries()){
    const ux=front+sign*lane, outer=front+sign*(width*.5-.165);
    w.solid("observedPorchPier"+i,"entryCanopyPier","chalk",ux,1.53,.38,2.70,depth*.96);
    w.solid("observedPierOutside"+i,"slottedCanopyWing","chalk",outer,1.53,.322,2.70,depth*.99);
   }
   w.solid("observedLanding","concreteEntryLanding","stone",front,plinth*.5,width-.16,plinth,depth+.20);
   if(w.lod!=="far")w.solid("observedTread","concreteEntryStep","seamConcrete",front,.04,width+.05,.08,depth+.42);
  }
 }
});
const plan=input.parts[0]!.polys[0]!.rings[0]!.map(p=>[p[0]!/100,p[1]!/100] as XZ);
const middle=(axis:0|1)=>(Math.min(...plan.map(p=>p[axis]))+Math.max(...plan.map(p=>p[axis])))*.5;
const modelAnchor:XZ=[middle(0),middle(1)];
export const residentialThree={
 id:original.id,
 place(s:Survey,mode:StudyHeightMode="panorama"){
  const proof=original.place(s,mode);
  if(mode==="panorama")drawThreeEasternCourtRelief(s,plan,[0,0]);
  return proof;
 },
 card:{...original.card,async build(v:Parameters<typeof original.card.build>[0]){
  const body=await original.card.build(v), relief=new Survey(v.lod==="far"?"far":v.lod==="mid"?"mid":"near");
  drawThreeEasternCourtRelief(relief,plan,modelAnchor);
  return {...body,meshes:[...body.meshes,...relief.model().meshes]};
 }},
};
