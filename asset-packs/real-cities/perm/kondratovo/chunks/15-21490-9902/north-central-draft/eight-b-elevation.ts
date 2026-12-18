import source from "../surveyed-houses/eight-b.json";
import {surveyedHouse,type HouseReview,type ReviewedWall,type StudyHeightMode} from "../../../construction/surveyed-house";
import type {Survey,Ink} from "../../../../../construction/observed-model";

/** Address-specific facade reading. The long western facade does NOT have a uniform
 * nine floors as its single height=27 archive box would suggest. The northern wing
 * is eight levels; along most of the frontage and across the south end only five
 * rows are visible. All 36 original ring corners (and both entrance IDs) remain. */
const base=source.parts[0]!,upperId=base.id+".visibleNorthernWing";
const projection={main:15.9,north:24.6} as const;
// Plane of the observed step: two real opposite breaks of the source shell.
// There is no extrapolated expansion of the mapped footprint. These are local
// vertex indices into a copied subring (global corners 7..20), not a 2nd house.
const ix=Array.from({length:14},(_,i)=>i+7),roof=[0,1,2,13,0,2,13,2,3,13,3,4,13,4,5,13,5,6,6,7,8,13,6,8,8,9,10,13,8,10,13,10,11,11,12,13];
const upper={...base,id:upperId,height:projection.north,rings:[ix.map(k=>base.rings[0]![k]!)],roof};
const photoSource={...source,parts:[base,upper]};
const seen=["1408414056_648989290_23_1691910514","1408414175_648987404_23_1691910519","1408414312_648985270_23_1691910525","1408414443_648983148_23_1691910620","1408414539_648979476_23_1691910635","1408417080_648977926_23_1691910647","1408415523_648982676_23_1691910736","1408415308_648986887_23_1691910747","1408413871_648990009_23_1691910466","1408418738_648977971_23_1691910653"] as const;
// Window centre heights grouped by real floor rather than spacing nine windows
// equally over the raw box. The two real door points stay in the shared builder.
const levels=[1.65,4.76,7.85,10.94,14.01,17.42,20.43,23.28],glass:Ink[]=["glass","smokeGlass","skyGlass","curtain","glass3"];
function frontage(w:ReviewedWall):number{
 const high=w.partId===upperId,sourceEdge=high?(w.edgeIndex===13?-1:w.edgeIndex+7):w.edgeIndex;
 if(sourceEdge===-1){
  // Visible skyline step: the outer eave takes a full three levels off. The
  // exposed cross-wall is pale brick, with a red upper belt, NOT another pile of windows.
  w.rect("eightB.step.belt","skylineStepBand","rust",0,w.length,w.h-1.6,w.h-1.07,.024);return 0;
 }
 const west=w.outward[0]<-.8,north=w.outward[1]>.8,south=w.outward[1]<-.8;
 const measured=west||north||south,oriel=west?[0,4,8].includes(sourceEdge):north?sourceEdge===13:south?sourceEdge===31:[18,22,26].includes(sourceEdge);
 if(w.length<1.6){if(!high)w.rect("eightB.return","recessReturn","russet",0,w.length,.36,2.88,.018);return 0;}
 const lo=high?w.base:0,cap=w.h;
 if(!high)w.rect("eightB.base","lowerMasonry","russet",0,w.length,.36,2.86,.023);
 if(oriel)w.rect("eightB.oriel","brickOrielFace","rust",0,w.length,lo+.07,cap,.027);
 else if(measured)for(const y of [12.26,14.90,21.13,23.65])if(y>lo+.1&&y<cap-.27&&(high||sourceEdge<7||sourceEdge>=20)){
  // Narrow brick belt actually bridges the pale fields; the north tower is
  // not a uniform red wall and the west loggia groups interrupt these courses.
  w.rect("eightB.redUpperCourse."+y,"masonryBelt","russet",0,w.length,y,y+.40,.030);
 }
 const topFace=high||sourceEdge<7||sourceEdge>=20;
 if(oriel&&topFace){
  w.box("eightB.loggiaCap","redSteppedParapet","rust",w.length/2,cap+.10,w.length,.20,.12);
  w.box("eightB.loggiaLip","redSteppedParapet","russet",w.length/2,cap+.247,w.length*.81,.095,.12);
 }
 const count=oriel?(w.length>6.2?2:1):Math.max(1,Math.round(w.length/(measured?3.5:3.85)));let n=0;
 for(let f=0;f<levels.length;f++){const cy=levels[f]!;if(cy<lo+.5||cy>cap-.50)continue;const y0=cy-(oriel?.72:.69),y1=cy+(oriel?.72:.69);
  for(let k=0;k<count;k++){const mid=(k+.5)*w.length/count,ww=oriel?w.length/count*.86:Math.min(1.48,w.length/count*.54);
   if(!w.showAt(mid,cy))continue;
   const a=mid-ww/2,b=mid+ww/2,tag="eightB."+((oriel?"glazedLoggia.":"window.")+f+"."+k);
   w.rect(tag+".frame","windowFrame","frame",a,b,y0,y1,.052);
   const panes=oriel?(w.lod==="far"?2:Math.min(6,Math.max(3,Math.round(ww/.69)))):(w.lod==="far"?1:2);
   for(let j=0;j<panes;j++){const l=a+.048+(ww-.096)*j/panes,h=a+.048+(ww-.096)*(j+1)/panes;
    w.rect(tag+".glass."+j,"windowPane",glass[(sourceEdge+f*2+k+j)%glass.length]!,l+.025,h-.025,y0+.065,y1-.065,.062);
    if(w.lod==="near"&&oriel&&j%3===1)w.rect(tag+".vent."+j,"windowTransom","frame",l+.012,h-.012,y1-.34,y1-.30,.069);}
   if(w.lod==="near")w.box(tag+".sill","windowSill","sill",mid,y0-.035,ww+.075,.065,.13);
   n++;
  }
 }return n;
}
export function photographedEightB(archive:ReturnType<typeof surveyedHouse>,seenDesign:HouseReview){
 const design:HouseReview={...seenDesign,sightings:seen,streetPlinth:"baseGray",flatRoofPigments:{[base.id]:"roof",[upperId]:"roof"},
  raisedRoofParts:{[upperId]:base.id},
  continuousWallAt:(id,i)=>id===base.id&&i>=7&&i<20?"rises-above":id===upperId&&i<13?"rises-from-below":undefined,
  calibratedFlat:{[base.id]:{evidence:"multi-panorama-silhouette",sourceHeightM:27,visualHeightM:projection.main,workingRangeM:[14.8,16.9],
   compared:[{station:seen[0],roofM:16.0},{station:seen[1],roofM:15.1},{station:seen[8],roofM:16.0}]}},
  buildObservedWall:frontage,
  description:"Дом 8Б: со двора виден перепад от пяти этажей до восьми в северном крыле, краснокирпичные лоджии, светлые простенки и два ряда узких поясов. Архивная отметка 27 м доступна отдельно.",
  facadeEvidence:"West courtyard and both public ends observed; east rhythm inferred. Five-storey and north eight-storey heights and the position of their roof break are visual estimates."};
 const named=surveyedHouse(photoSource,design),fixed=(s:Survey)=>{const a=named.place(s,"panorama");return {...a,sourceVolumes:1,archiveRoofMaxM:base.height,renderedRoofMaxM:projection.north+.2945};};
 return {card:{...named.card,build:(v:Parameters<typeof named.card.build>[0])=>{
  if(v.heightMode==="archive")return archive.card.build(v);
  const model=named.card.build(v);return {...model,facts:{...model.facts,sourceVolumes:1,archiveRoofMaxM:base.height,renderedRoofMaxM:projection.north+.2945,
   visualRoofTiers:2,sourceRoofVolumes:1,tallFloorCount:8,lowFloorCount:5,
   elevationEvidence:"A single archived 27m volume is retained separately. The apparent south and north roof planes are estimated with a 2.2m camera assumption."}};
 }},place:(s:Survey,mode:StudyHeightMode="panorama")=>mode==="archive"?archive.place(s,"archive"):fixed(s)};
}
