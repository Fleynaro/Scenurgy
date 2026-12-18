import type {Ink,Survey} from "../../../../../construction/observed-model";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import source from "../surveyed-houses/eight-a.json";

// The plan is one L-shaped owner, including its 108 actual corners. These sets
// index the measured ring, not an evenly-spaced bay generator. Several glazed
// bays have angled returns; carry the same window around the actual corner.
const streetBays=new Set([0,4,8,88,92,96,100,104]);
const courtBays=new Set([38,40,42,44,50,53,57,59,63,67,71,77,81]);
const northBays=new Set([18,20,24,28,30,34]);
const endEast=36,endSouth=85;
const seen=["1408413871_648990009_23_1691910466","1408410017_648986932_23_1759223872","1408410214_648983698_23_1759223867","1408410399_648980599_23_1759223863","1408410584_648977455_23_1759223858","1408410817_648974322_23_1759223477","1408412636_648974210_23_1759223474","1408417796_648974535_23_1691908658","1408420438_648976040_23_1691910664","1408418738_648977971_23_1691910653","1408415988_648977893_23_1691910644","1408415523_648982676_23_1691910736","1408415308_648986887_23_1691910747","1408414539_648979476_23_1691910635","1408409683_648993097_23_1759223880","1408420152_648977646_23_1691910658"] as const;
const glass:readonly Ink[]=["glass","skyGlass","smokeGlass","glass3","curtain"];
const caps=16.65,floorY=[1.83,5.04,8.19,11.38,14.58] as const;
const PUBLIC_SHOPS:Readonly<Record<number,number>>={0:1.42,2:4.20,96:3.88,100:4.43};
// The street panoramas clearly show public entrances under selected bays.
// These are visual doors only, never additional address/navigation entrance IDs.
function glazed(w:ReviewedWall,tag:string,left:number,right:number,bottom:number,top:number,pieces:number,edge:number,floor:number,gallery:boolean){
  if(right-left<.23||!w.showAt((left+right)/2,(bottom+top)/2))return 0;
  w.rect(tag+".frame","windowFrame","frame",left,right,bottom,top,.079);
  const x0=left+.055,width=right-left-.11;
  for(let i=0;i<pieces;i++){
    const a=x0+width*i/pieces,b=x0+width*(i+1)/pieces;
    w.rect(tag+".glass."+i,"windowPane",glass[(edge+floor*2+(i===pieces-1&&floor%2===0?2:0))%glass.length]!,a+.016,b-.016,bottom+.056,top-.052,.088);
    if(w.lod==="near"&&gallery&&i%4===2)w.rect(tag+".transom."+i,"windowTransom","frame",a,b,top-.30,top-.273,.097);
  }
  if(w.lod==="near")w.box(tag+".sill","windowSill","sill",(left+right)/2,bottom-.036,right-left+.065,.072,.155);
  return 1;
}
function doorstep(w:ReviewedWall,u:number,label:string,span=1.30,steps=true){
 const lo=u-span/2,hi=u+span/2;if(lo<0||hi>w.length||!w.showAt(u,1.52))return;
 w.rect(label+".lintel","shopDoorFrame","frame",lo-.085,hi+.085,.33,2.77,.102);
 w.rect(label+".leaf","publicShopLeaf","door",lo,hi,.34,2.65,.116);
 w.rect(label+".glass","shopDoorLight","glass2",lo+.11,hi-.11,1.00,2.49,.128);
 if(w.lod!=="far"&&steps){const width=span+.30;
  w.box(label+".step.0","publicShopStep","stone",u,.068,width,.136,.93);
  w.box(label+".step.1","publicShopStep","stone",u,.170,width,.20,.63);
  w.box(label+".step.2","publicShopStep","stone",u,.273,width,.15,.37);}
}
function draw(w:ReviewedWall){
 const i=w.edgeIndex,L=w.length,near=w.lod==="near",far=w.lod==="far";
 w.rect("eightA.redSkirt","streetBaseMasonry","russet",0,L,.47,3.54,.034);
 for(let j=0;j<5;j++){const h=.71+j*.53;if(!far||j%2===0)w.rect("eightA.whiteCourse."+j,"creamBrickSoldierCourse","chalk",0,L,h,h+.11,.046);}
 const baseHi=3.55;
 if(i===endSouth){
  // The actual south end has no windows above ground level: four light
  // masonry courses continue uninterrupted from one perimeter corner to the next.
  for(const [j,y] of [5.45,8.63,11.81,15.00].entries())
   w.rect("eightA.southEnd.stripe."+j,"horizontalPaleBrickStripe","chalk",0,L,y,y+.61,.031);
  doorstep(w,3.79,"eightA.southEnd.retail",1.38);
  const shopWindow=glazed(w,"eightA.southEnd.lowerWindow",1.48,2.78,1.12,2.71,far?1:2,i,0,false);
  if(!far)w.box("eightA.southEnd.canopy","publicShopCanopy","zinc",3.42,2.95,4.35,.105,1.12);
  return shopWindow;
 }
 if(i===endEast){
  // Other end is exposed plain buff brick. A pale metal stack and small
  // equipment housings were visible independently from the street on both sides.
  const u=L*.48;
  w.box("eightA.eastEnd.stack","exteriorPaintedStack","sill",u,(w.h+2.71)/2,.24,w.h-2.71,.30);
  if(!far){w.rect("eightA.eastEnd.stack.highlight","roundedStackSurface","zinc",u-.13,u-.066,2.80,w.h,.21);
   for(const y of [3.22,6.52,10.36,14.15])w.box("eightA.eastEnd.bracket."+y,"stackCollar","zinc",u,y,.30,.10,.34);
   w.box("eightA.eastEnd.cap","stackCap","zinc",u,w.h+.14,.29,.28,.31);
   w.box("eightA.eastEnd.littleAwning","streetSideEquipmentHood","zinc",L*.74,2.73,3.88,.12,1.01);}
  for(let q=0;q<4;q++){
   const x=L*(.34+q*.087),y=3.42;
   w.box("eightA.eastEnd.cooler."+q,"visibleExteriorFanHousing","sill",x,y,.92,.72,far?.10:.27);
   if(!far){w.rect("eightA.eastEnd.grille."+q,"louvreFace","seamConcrete",x-.30,x+.30,y-.24,y+.24,.28);
    if(near)for(let k=0;k<4;k++)w.rect("eightA.eastEnd.slat."+q+"."+k,"fanGrilleSlat","zinc",x-.28,x+.28,y-.20+k*.12,y-.172+k*.12,.297);}
  }
  return 0;
 }
 if(L<2.22)return 0;
 const gallery=streetBays.has(i)||courtBays.has(i)||northBays.has(i);
 const eastCourt=i>=37&&i<=84,angled=eastCourt&&Math.abs(w.tangent[0])>.27&&Math.abs(w.tangent[1])>.27;
 const ww=gallery?Math.max(.7,L-.55):0;
 let n=0;
 if(gallery){
  // Red/brown balcony aprons and white outer piers span the four inhabited
  // upper floors. The recessed ground level is a storefront/entry, not a fifth balcony.
  w.rect("eightA.galleryBacking","loggiaRussetApron","russet",.035,L-.035,baseHi,w.h,.052);
  const pier=Math.min(.29,L*.075);
  w.box("eightA.pier.L","whiteLoggiaPier","chalk",pier/2,(w.h+.14)/2,pier,w.h-.14,.13);
  w.box("eightA.pier.R","whiteLoggiaPier","chalk",L-pier/2,(w.h+.14)/2,pier,w.h-.14,.13);
  w.box("eightA.crown","slightlyRaisedBalconyCrown","russet",L/2,w.h+.205,L-.12,.41,.13);
  if(!far)w.box("eightA.coping","metalParapetCover","zinc",L/2,w.h+.422,L-.085,.06,.17);
  for(let f=1;f<floorY.length;f++){const cy=floorY[f]!,a=(L-ww)/2,b=(L+ww)/2;
   // On the courtyard not every enclosure is glazed. Select only obviously
   // open bays; other glazing/curtain arrangements are conservative approximations.
   if(eastCourt&&((i===63&&f===3)||(i===71&&f===2)||(i===77&&f===4))){
    w.rect("eightA.open."+f,"unenclosedLoggiaShadow","umber",a,b,cy-.74,cy+.79,.073);
    w.rect("eightA.openRail."+f,"lowMetalSpandrel","balconyBrick",a,b,cy-.74,cy-.37,.087);
    if(!far)for(let j=1;j<5;j++){const x=a+ww*j/5;w.rect("eightA.openBar."+f+"."+j,"balconyRailing","zinc",x-.025,x+.025,cy-.38,cy-.09,.096);}
   }else{const panes=far?Math.min(3,Math.max(1,Math.round(ww/2.5))):Math.max(2,Math.round(ww/(angled?.92:1.03)));
    n+=glazed(w,"eightA.upperLoggia."+f,a,b,cy-.795,cy+.81,panes,i,f,true);}
   if(!far)w.rect("eightA.floorNose."+f,"paleLoggiaCourse","chalk",.02,L-.02,cy-.93,cy-.81,.08);
  }
 }else{
    // On the two measured western inset fields red brick actually frames pale
  // paired windows. The adjacent recess remains buff; the vertical accent is
  // not repeated on every field along the street.
  if(i===2||i===98){w.rect("eightA.recess.vertical","rustBrickInsetSpine","russet",L*.39,L*.60,baseHi,w.h-.61,.063);
   for(let f=1;f<5;f++)w.rect("eightA.recess.band."+f,"rustBrickInsetSpandrel","russet",.02,L-.02,floorY[f]!-.93,floorY[f]!-.46,.065);}
  const count=Math.max(1,Math.round(L/3.35)),step=L/count;
  for(let f=1;f<floorY.length;f++)for(let k=0;k<count;k++){const mid=(k+.5)*step,ww=Math.min(1.48,step*.56);
   n+=glazed(w,"eightA.paired."+f+"."+k,mid-ww/2,mid+ww/2,floorY[f]!-.737,floorY[f]!+.75,far?1:2,i,f,false);}
 }
 const doors=PUBLIC_SHOPS[i];if(doors!==undefined)doorstep(w,doors,"eightA.publicShop."+i);
 const count=Math.max(1,Math.round(L/3.20));
 for(let k=0;k<count;k++){const u=(k+.5)*L/count,width=Math.min(1.49,L/count*.60);
  if(doors!==undefined&&Math.abs(u-doors)<(width/2+.92))continue;
  n+=glazed(w,"eightA.lower."+k,u-width/2,u+width/2,1.0,2.62,far?1:2,i,0,false);}
 return n;
}
export function photographedEightA(archive:ReturnType<typeof surveyedHouse>,inherited:HouseReview){
 const part=source.parts[0]!,design:HouseReview={...inherited,sightings:seen,buildObservedWall:draw,
  calibratedFlat:{[part.id]:{evidence:"multi-panorama-silhouette",sourceHeightM:15,visualHeightM:caps,workingRangeM:[15.3,18.4],
   compared:[{station:seen[2],roofM:16.90},{station:seen[3],roofM:17.09},{station:seen[11],roofM:16.92},{station:seen[12],roofM:15.91}]}},
  description:"Дом 8А: пять этажей, четыре ряда лоджий, полосатый красный цоколь и два почти глухих торца. Архивные 15 м и панорамная оценка высоты доступны отдельно.",
  facadeEvidence:"Sixteen street/courtyard cameras. The 108 fixed shell corners locate the main gallery groups; minor panes, equipment, porch thresholds and upper edge heights are visual estimates."};
 const observed=surveyedHouse(source,design),max=caps+.452;
 return {card:{...observed.card,build:(v:Parameters<typeof observed.card.build>[0])=>{
  if(v.heightMode==="archive")return archive.card.build(v);
  const m=observed.card.build(v);return {...m,facts:{...m.facts,renderedRoofMaxM:max,bodyRoofEstimateM:caps,sourceFloors:5,observedUpperLoggiaRows:4,observedBlankUpperEnds:2}};
 }},place:(s:Survey,mode:StudyHeightMode="panorama")=>{if(mode==="archive")return archive.place(s,mode);const f=observed.place(s,mode);return {...f,renderedRoofMaxM:max};}};
}
