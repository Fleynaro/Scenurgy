import type {Ink} from "../../../../../construction/observed-model";
import {bank} from "../../../construction/registered-openings";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import {fiveCourses,fiveDoors,fiveFriezeEdges,fivePart} from "./east-five-relief";

// This table identifies visible original edges. No motif is re-used on the
// unknown reverse facade simply because a neighboring wall carries it.
const audited=new Set<number>(fiveFriezeEdges);
const narrow=new Set([8,14,20,28,33,39,45,60,66,72,76,81,93,99]);
const peach=new Set([8,10,12,14,18,20,22,24,26,28,31,33,35,37,39,41,43,45,47,58,60,62,64,66,68,70,72,74,76]);
const namedPorches=new Set([12,24,35,41]);

const glaze=["glass","glass3","curtain","smokeGlass","glass"] as const;
function aperture(w:ReviewedWall,id:string,u:number,y:number,width:number,height=1.27){
  if(u-width*.5<.01||u+width*.5>w.length-.01||!w.showAt(u,y))return 0;
  if(w.lod!=="far")return bank(w,{id,centre:u,centreY:y,width,height,panes:2,glass:glaze});
  w.rect(id+".pane.0","windowPane","glass",u-width/2,u+width/2,y-height/2,y+height/2,.055);
  return 1;
}
function cover(w:ReviewedWall,u:number){
  const left=u-1.22,right=u+1.22;
  if(w.lod==="far"){
    w.rect("fivePorchFascia","entranceFascia","umber",left,right,2.77,3.10,.058);
    for(const [i,s] of [-1,1].entries())
      w.rect("fivePorchPier."+i,"entrancePier","sill",u+s*.98-.16,u+s*.98+.16,.12,2.77,.061);
    return;
  }
  w.box("fivePorchFascia","entranceCanopy","umber",u,2.969,2.56,.37,1.52);
  for(const [i,s] of [-1,1].entries()){
    w.box("fivePorchPier."+i,"entrancePier","sill",u+s*1.03,1.52,.34,2.61,1.47);
    if(w.lod==="near")w.rect("fivePorchPierInset."+i,"paintedPorchPier","salmonPanel",u+s*1.03-.07,u+s*1.03+.075,.77,2.77,1.477);
  }
  w.box("fivePorchLanding","entranceLanding","pavement",u,.155,2.47,.22,1.53);
  w.box("fivePorchStep","entranceStep","sill",u,.071,2.47,.142,1.79);
}
export function drawFiveObservedWall(w:ReviewedWall,mode:StudyHeightMode){
  if(mode!=="panorama"||w.partId!==fivePart)return;
  const e=w.edgeIndex,entry=fiveDoors.get(e),l=w.length;
  if(!audited.has(e)&&entry===undefined)return; // Retain a neutral hidden projection.
  const exposed=peach.has(e);
  if(exposed)w.rect("fiveCourtField","precastWarmField","kondratovoFivePeach",.012,l-.012,w.plinth,13.44,.019);
  w.rect("fiveCrownField","atticPrecastFrame","chalk",.012,l-.012,13.44,w.h-.07,.014);
  if(w.lod!=="far"){
    const pale:Ink=exposed?"sill":"stone";
    for(const [r,y] of [1.35,3.48,6.06,8.66,11.23].entries())
      w.rect("fivePrecastBed."+r,"precastPanelSeam",pale,.014,l-.014,y-.024,y+.022,.026);
    if(w.lod==="near")w.rect("fiveAtticTop","precastAtticRail","sill",.027,l-.023,14.74,14.853,.035);
  }
  if(e===79){
    // The part next to the true corner is blind. Only the two lines farther
    // down the wall are supported in the reverse northeast street angle.
    let count=0;for(const [i,u] of [6.73,9.49].entries())
      for(const [r,y] of fiveCourses.entries())count+=aperture(w,"fiveEndWindow."+i+"."+r,u,y,1.44);
    return count;
  }
  if(e===52||e===87){
    const cols=e===52?[2.36,5.08,7.86,13.14,16.23,18.86]:[1.69,4.85,8.03,11.26,14.80,18.37];
    let count=0;
    for(const [i,u] of cols.entries())count+=aperture(w,"fiveLongBase."+i,u,fiveCourses[0],1.53);
    // The eastern ribbon only occupies its southern half on the two lower
    // gallery storeys; the northern end has ordinary openings below it.
    if(e===87)for(const r of [1,2])for(const [i,u] of cols.slice(0,3).entries())
      count+=aperture(w,"fiveLongSide."+r+"."+i,u,fiveCourses[r]!,1.56);
    return count+4;
  }
  let count=0;
  if(entry!==undefined){
    const u=Math.max(1.05,Math.min(l-1.05,entry));
    const hallSize=l>5?1.54:1.31;
    for(const [i,y] of [3.81,6.37,8.97,11.55].entries())
      count+=aperture(w,"fiveLandingLight."+i,u,y,hallSize,.49);
    for(const offset of [-2.05,2.05])for(const [r,y] of fiveCourses.entries())count+=aperture(w,"fiveDoorSurround."+String(offset>0)+"."+r,u+offset,y,1.29);
    if(namedPorches.has(e))cover(w,u);
  }else if(narrow.has(e)){
    const u=l*.51,width=Math.min(l*.89,3.86);
    count+=aperture(w,"fiveUnderBay",u,fiveCourses[0],1.5);
    for(let r=1;r<fiveCourses.length;r++){
      const y=fiveCourses[r]!,id="fiveSingleBank."+r;
      if(e===39&&r===2){
        if(w.lod==="far")w.rect(id+".apron","loggiaApron","chalk",u-width*.5,u+width*.5,y-1.34,y-.57,.09);
        else w.box(id+".apron","loggiaApron","chalk",u,y-.965,width,.77,.71);
        count+=aperture(w,id+".back",u,y,1.49);
      }else if(w.lod==="far"){
        w.rect(id+".apron","loggiaApron",r===2&&e===81?"baseGray":"chalk",u-width*.5,u+width*.5,y-1.38,y-.61,.09);
        w.rect(id+".pane.0","windowPane","glass",u-width*.5,u+width*.5,y-.56,y+.68,.09);count++;
      }else count+=bank(w,{id,centre:u,centreY:y,width,height:1.34,panes:w.lod==="near"?5:3,
        depth:e===81||e===93?.65:.56,apron:r===2&&e===81?"baseGray":"chalk",lowerPanelH:.74,
        surround:r===4&&e===28?"umber":r===2&&e===81?"zinc":"frame",glass:glaze});
    }
  }else{
    const coords=l>6.15?[l*.27,l*.72]:l>2.65?[l*.505]:[];
    for(const [i,u] of coords.entries())for(const [r,y] of fiveCourses.entries())count+=aperture(w,"fivePanelWindow."+i+"."+r,u,y,1.49);
  }
  return count;
}
