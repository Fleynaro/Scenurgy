import type {Ink} from "../../../../../construction/observed-model";
import {bank} from "../../../construction/registered-openings";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {threeANorthEntries} from "./east-three-a-front";

const courses=[3.04,6.12,9.12,12.11,15.10] as const;
const landings=[4.51,7.53,10.55,13.55] as const;
const seam=[1.49,4.59,7.62,10.64,13.66,16.75] as const;
const glazing=["glass","glass3","smokeGlass","curtain"] as const;
const northMass=new Set([18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37]);
const solidBays:Readonly<Record<number,number>>={18:1.75,22:1.88,26:1.70,32:1.90,36:1.66};
const studioBays:Readonly<Record<number,{glazedOnGround:boolean;frames:readonly Ink[];depth:number}>>={
  20:{glazedOnGround:false,frames:["frame","zinc","umber","frame"],depth:.41},
  28:{glazedOnGround:true,frames:["frame","shopCharcoal","frame","frame"],depth:.67},
  34:{glazedOnGround:false,frames:["umber","umber","umber","frame"],depth:.63},
};
function aperture(w:ReviewedWall,id:string,u:number,y:number,width:number,height=1.46){
  const l=u-width/2,r=u+width/2;
  if(!w.showAt(u,y))return 0;
  if(w.lod!=="far")return bank(w,{id,centre:u,centreY:y,width,height,panes:2,glass:glazing});
  w.rect(id+".pane.0","windowPane","glass",l,r,y-height/2,y+height/2,.055);
  return 1;
}
function canopy(w:ReviewedWall,u:number,east:boolean){
  // These are masonry wind screens and a roof, not a blocking room.
  // Leave the entire mapped leaf and the walk opening between them clear.
  const side=east?1:-1;
  if(w.lod==="far"){
    w.rect("porchHood","entranceFascia","sill",u-1.28,u+1.24,2.65,2.87,.094);
    w.rect("porchWindScreen","entrancePier","russet",u+side*.96-.255,u+side*.96+.255,.16,2.65,.094);
    return;
  }
  w.box("porchHood","entranceCanopy","sill",u-.018,2.765,2.56,.225,1.44);
  w.box("porchReturn","entrancePier","russet",u+side*.993,1.451,.47,2.60,1.39);
  w.box("porchShortJamb","entrancePier","deepBrick",u-side*1.07,1.42,.155,2.54,.34);
  w.box("porchTopStep","entranceStep","pavement",u,.193,2.28,.235,1.51);
  w.box("porchLowerStep","entranceStep","stone",u,.071,2.40,.142,1.93);
}
export function drawThreeAObservedWall(w:ReviewedWall,mode:StudyHeightMode){
  if(mode!=="panorama"||w.partId!=="105898418")return;
  const e=w.edgeIndex,entry=threeANorthEntries.get(e);
  if(!northMass.has(e))return; // Don't infer the hidden south or inner west.
  const l=w.length;
  // Cream top strip and dusty rose base continue around the visible corner.
  // Offset light strokes instead of masonry textures on the precast faces.
  if(l>1.3){
    w.rect("threeACapField","precastUpperBand","sill",.01,l-.01,16.73,w.h-.055,.027);
    if(w.lod!=="far")for(const [r,j] of seam.entries())
      w.rect("threeASeal."+r,"precastPanelSeam","stone",.014,l-.014,j-.025,j+.023,.033);
  }
  if(e===37){
    // Public view of this end is a mostly blind cream wall, not the red
    // adjacent block and not another row of loggias. No inferred openings.
    if(w.lod!=="far")w.rect("threeABlindReturnJoin","precastPanelSeam","seamConcrete",l*.48,l*.48+.055,1.54,w.h-.17,.073);
    return 0;
  }
  if(entry){
    const u=entry.u;
    w.rect("threeALandingPier","precastStairField","sill",u-.91,u+.96,w.plinth,w.h-.057,.043);
    if(w.lod!=="far")for(const [i,t] of [u-.94,u+1.02].entries())
      w.rect("threeALandingSeam."+i,"precastPanelSeam","stone",t,t+.042,1.48,w.h-.09,.048);
    for(const [i,y] of landings.entries())aperture(w,"threeAStairLight."+i,u,y,1.47,.54);
    const side=e===24?-1:1;
    let n=landings.length;
    for(const [i,y] of courses.entries())n+=aperture(w,"threeAEntryFlank."+i,u+side*1.99,y,1.34);
    canopy(w,u,e===30);
    return n;
  }
  const bankDesign=studioBays[e];
  if(bankDesign){
    const u=l*.499,width=l*.94;let n=0;
    for(const [j,y] of courses.entries()){
      if(j===0&&!bankDesign.glazedOnGround){
        n+=aperture(w,"threeALowApartmentLight",u,y,1.75);continue;
      }
      const y0=y+(j===0?.81:.02),dep=j===0?.72:bankDesign.depth;
      if(w.lod==="far"){
        w.rect("threeAGallery."+j+".apron","loggiaApron",j===0?"baseGray":"chalk",u-width/2,u+width/2,y0-1.48,y0-.67,.08);
        w.rect("threeAGallery."+j+".pane.0","windowPane","glass",u-width/2,u+width/2,y0-.62,y0+.69,.076);n++;
      }else n+=bank(w,{id:"threeAGallery."+j,centre:u,centreY:y0,width,height:1.44,
        depth:dep,panes:w.lod==="near"?5:3,apron:j===0?"baseGray":j===2&&e===20?"sill":"chalk",
        lowerPanelH:j===0?.94:.76,surround:bankDesign.frames[Math.max(0,j-1)]!,glass:glazing});
    }
    return n;
  }
  const light=solidBays[e];
  if(light!==undefined){
    const paleWing=e===22||e===32;
    if(paleWing)w.rect("threeAPrecastPier","precastWallPier","sill",.018,l-.018,w.plinth,w.h-.071,.016);
    if(w.lod!=="far")w.rect("threeASideSeal","precastPanelSeam","stone",.15,.202,1.34,w.h-.12,.039);
    let n=0;for(const [i,y] of courses.entries())n+=aperture(w,"threeASingleLift."+i,light,y,e===18||e===36?1.26:1.49);
    return n;
  }
  return 0; // Narrow returns follow the source geometry; no duplicated windows.
}
