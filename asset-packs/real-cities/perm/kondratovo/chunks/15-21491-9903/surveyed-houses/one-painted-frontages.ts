import type {Ink} from "../../../../../construction/observed-model";
import {sign} from "../../../construction/observed-frontage";
import {bank,field} from "../../../construction/registered-openings";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";

export const paintedOneNative={body:"105882370",annex:"1580622454",group:"57228040"} as const;
const levels=[2.19,4.88,7.57,10.26,12.95] as const;
const landingLevels=[3.78,6.53,9.24,11.97] as const;
const whiteBays=new Set([1,4,10,14,20,24,28,32,38,42]);
const coreBays=new Set([3,8,22,30,40]);
type Field={centres:readonly number[];red?: readonly [from:number,to:number,upper:number];};
const paintBays:Readonly<Record<number,Field>>={
  5:{centres:[.255,.73],red:[0,.43,7.96]},6:{centres:[.34,.72],red:[0,.38,7.63]},
  12:{centres:[.105,.256,.407,.566,.72,.878],red:[.205,.782,8.11]},
  16:{centres:[.159,.44,.735],red:[0,.515,8.05]},18:{centres:[.27,.70],red:[.49,1,7.95]},
  26:{centres:[.143,.386,.632,.873],red:[.231,.71,8.12]},34:{centres:[.255,.733],red:[0,.44,7.96]},
  36:{centres:[.475],red:[.52,1,7.81]},57:{centres:[.173,.44,.73],red:[.43,1,7.91]},
};
const whiteGlass=["glass","curtain","glass3","smokeGlass","glass2"] as const;
function faceInk(w:ReviewedWall,stem:string,ink:Ink,lo:number,hi:number,offset=.025) {
  field(w,stem,ink,0,w.length,lo,hi,offset);
}
function aperture(w:ReviewedWall,id:string,u:number,y:number,width:number,h=1.28){
  if(w.lod!=="far")return bank(w,{id,centre:u,centreY:y,width,height:h,panes:2,glass:whiteGlass});
  if(!w.showAt(u,y))return 0;
  w.rect(id+".pane.0","windowPane","glass",Math.max(.058,u-width*.5),Math.min(w.length-.058,u+width*.5),y-h*.5,y+h*.5,.056);
  return 1;
}
function darkPairs(w:ReviewedWall,id:string,u:number,left:number,right:number,y:number){
  const n=aperture(w,id+".land",u,y,1.56,.54);
  return n+(right-left>6.5?aperture(w,id+".end",right-.97,y+.58,1.28):0);
}
function shopCaption(w:ReviewedWall,label:string,word:string,centre:number,y:number,width:number,height:number){
  // The atlas deliberately has no Я. Use its reserved slot and draw this
  // one authentic outline without copying a shop photograph or logo.
  const reverse=w.tangent[0]*w.outward[1]-w.tangent[1]*w.outward[0]>0;
  sign({lod:w.lod,reverse,wall:w.rect},label,word.slice(0,-1)+" ",centre,y,width,height,"white",.157);
  if(w.lod==="far")return;
  const cellY=height/7,cellX=Math.min(width/(word.length*6-1),cellY*1.72),dir=reverse?-1:1;
  if(cellX<.021)return;
  const mask=[15,17,17,15,5,9,17],start=(word.length-1)*6-(word.length*6-1)*.5;
  for(const [j,row] of mask.entries())for(let c=0;c<5;c++){
    if(!(row&(1<<(4-c))))continue;
    const l=centre+dir*(start+c)*cellX,r=centre+dir*(start+c+1)*cellX;
    w.rect(label+".ya."+j+"."+c,"raisedSign","white",Math.min(l,r),Math.max(l,r),y+(6-j)*cellY,y+(7-j)*cellY,.158);
  }
}
function archedLight(w:ReviewedWall,key:string,u:number,width:number,leaf=false){
  const y=leaf?.12:.65,top=leaf?2.19:2.13,h=leaf?.173:.208,l=u-width*.5,r=u+width*.5;
  const frame="frame",ink=leaf?"glass2":"smokeGlass";
  w.rect(key+".jamb","retailWindowFrame",frame,l-.055,r+.055,y-.022,top-h+.005,.066);
  w.rect(key+".pane","retailGlazedPane",ink,l,r,y+.054,top-h-.004,.078);
  const levels=w.lod==="far"?1:w.lod==="mid"?3:6;
  for(let i=0;i<levels;i++){
    const a=top-h+i*h/levels,b=top-h+(i+1)*h/levels;
    const s=Math.sqrt(Math.max(.11,1-Math.pow((i+.50)/levels,2))),f=s*width*.5;
    w.rect(key+".roundHead."+i,"retailWindowFrame",frame,u-f-.050,u+f+.05,a,b+.017,.067);
    w.rect(key+".roundGlaze."+i,"retailGlazedPane",ink,u-f,u+f,a,b,.077);
  }
  if(w.lod==="near"&&!leaf)w.box(key+".sill","retailWindowSill","sill",u,y-.027,width+.16,.062,.105);
  if(leaf&&w.lod!=="far")w.rect(key+".crossbar","retailWindowMullion","frame",l,r,1.24,1.277,.083);
}
function drawAnnex(w:ReviewedWall) {
  const e=w.edgeIndex,l=w.length;
  if(![9,10,11,12,13,14,15,16,17].includes(e))return; // Common party/upstanding walls remain unverified.
  w.rect("paintedOneAnnexBlue","paintedRetailPlinth","darkBlue",.014,l-.014,.06,.905,.036);
  w.rect("paintedOneAnnexCream","paintedRetailWall","sill",.014,l-.014,.905,2.52,.039);
  w.box("paintedOneAnnexHeader","retailFascia","shopCharcoal",l*.5,2.708,l-.028,.438,.149);
  if(w.lod!=="far")w.box("paintedOneAnnexDrip","retailFasciaEdge","fadedZincRoof",l*.5,2.938,l-.017,.086,.164);
  const paneMap:Readonly<Record<number,readonly {u:number;w:number;leaf?:boolean}[]>>={
    11:[{u:5.22,w:.75},{u:7.01,w:.80},{u:8.02,w:.60}],
    13:[{u:.85,w:.85},{u:2.18,w:.83},{u:3.60,w:.92,leaf:true}],
    14:[{u:1.04,w:.88},{u:2.46,w:.99,leaf:true},{u:3.91,w:.98}],
    15:[{u:1.18,w:.83},{u:2.43,w:.84}],
    17:[{u:.89,w:.72},{u:2.31,w:.87,leaf:true},{u:3.51,w:.63}],
  };
  const panes=paneMap[e]??[];
  for(const [i,p] of panes.entries())archedLight(w,"paintedOneAnnexBay."+i,p.u,p.w,p.leaf);
  // Exposed fascia words seen independently. The corner seam and narrower
  // illegible graphical marks are not invented. Leaves are visible exterior
  // glazing only, not interior doors, access instructions or new map pins.
  if(e===13)shopCaption(w,"paintedOneAnnexNorthText","КУЛИНАРИЯ",2.69,2.611,3.55,.207);
  if(e===15)shopCaption(w,"paintedOneAnnexEastText","ПЕКАРНЯ",1.77,2.612,2.99,.224);
  return panes.length;
}
export function drawNewPaintedFrontage(w:ReviewedWall,mode:StudyHeightMode){
  if(mode!=="panorama")return;
  if(w.partId===paintedOneNative.annex)return drawAnnex(w);
  if(w.partId!==paintedOneNative.body)return;
  const e=w.edgeIndex,L=w.length,patch=paintBays[e],white=whiteBays.has(e),core=coreBays.has(e);
  if(!patch&&!white&&!core||white&&L<3.86)return;
  faceInk(w,"paintedOneUpperCap","chalk",13.77,w.h-.057);
  faceInk(w,"paintedOneBaseCourse","salmonPanel",w.plinth,3.23,.027);
  if(patch){
    faceInk(w,"paintedOneGoldField","mustardPanel",3.23,13.77,.026);
    if(patch.red){
      const [a,b,y]=patch.red;
      field(w,"paintedOneRedCutField","salmonPanel",a*L,b*L,3.23,y,.032);
    }
    if(w.lod!=="far")for(const [i,y] of [3.24,5.91,8.62,11.28].entries())
      w.rect("paintedOneSlabJoint."+i,"precastPanelSeam","sill",.020,L-.024,y-.024,y+.011,.042);
    let count=0;for(const [i,v] of patch.centres.entries())for(const [r,y] of levels.entries())
      count+=aperture(w,"paintedOneFlatWindow."+i+"."+r,L*v,y,L<7?1.39:1.51);
    return count;
  }
  faceInk(w,"paintedOneCreamStaircase","chalk",3.23,13.77,.032);
  if(core){
    let n=0;
    for(const [i,y] of landingLevels.entries())n+=darkPairs(w,"paintedOneStairLight."+i,L*.493,0,L,y);
    // Only the two visibly registered street-level reveals. They are
    // fixed facade surfaces, not new point records or live gateway objects.
    if(e===22||e===30){
      const u=e===22?1.31:1.28;
      w.rect("paintedOneObservedLobby.frame","observedFrontageReveal","frame",u-1.10,u+1.10,.10,2.24,.056);
      if(w.lod==="far")w.rect("paintedOneObservedLobby.leaf","observedGlazedFrontage","glass2",u-1.02,u+1.02,.16,2.12,.071);
      else {
        for(const [j,side] of [-1,1].entries())
          w.rect("paintedOneObservedLobby.leaf."+j,"observedGlazedFrontage","glass2",u+side*.51-.469,u+side*.51+.469,.155,2.13,.074);
        w.box("paintedOneObservedLobby.driftCap","observedFrontageHood","sill",u,2.29,2.37,.118,.24);
      }
    }
    return n;
  }
  let n=aperture(w,"paintedOneUnderBay",L*.49,levels[0],1.45);
  const full=Math.min(L-.15,4.21);
  for(const [i,y] of levels.slice(1).entries()){
    const width=full*([1,.986,.976,1] as const)[i]!,u=L*.5;
    const apron:Ink=(e===24&&i===0)||(e===32&&i===2)?"baseGray":"chalk";
    if(w.lod==="far"){
      w.rect("paintedOneGlazed."+i+".apron","loggiaApron",apron,u-width/2,u+width/2,y-1.42,y-.63,.078);
      w.rect("paintedOneGlazed."+i+".pane.0","windowPane","glass",u-width/2,u+width/2,y-.60,y+.70,.068);n++;
    }else n+=bank(w,{id:"paintedOneGlazed."+i,centre:u,centreY:y,width,height:1.39,panes:w.lod==="near"?6:4,depth:e>=20?.69:.58,
      apron,lowerPanelH:.73,surround:i===1&&e%4===0?"shopCharcoal":i===2&&e===14?"umber":"frame",glass:whiteGlass});
  }
  return n;
}
