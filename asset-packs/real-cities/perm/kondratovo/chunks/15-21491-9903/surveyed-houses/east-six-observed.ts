import type {Ink} from "../../../../../construction/observed-model";
import {sourcePoint} from "../../../coords";
import {bank} from "../../../construction/registered-openings";
import type {ReviewedWall,StudyHeightMode} from "../../../construction/surveyed-house";
import source from "./east-six.json";

type ColorRows=readonly [Ink,Ink,Ink,Ink];
const levels=[2.27,5.04,7.78,10.52,13.20] as const;
const floorJoints=[3.50,6.21,8.96,11.69] as const;
const landingLevels=[3.99,6.68,9.33,12.00] as const;
const neutralGlazing=["glass","glass3","curtain","glass","glass2"] as const;

/** Eight real north entries split this slab. Compute the stair bay from the
 * mapped leaf rather than placing its light or the ground window over it. */
const ring=source.parts[0]!.rings[0]!;
const point=([x,z]:number[])=>sourcePoint(source.anchorTile[1]!,x!/source.units,z!/source.units,source.anchorTile[0]!);
const ringPoints=ring.map(point);
const entrances=new Map(source.doors.map(d=>{
  const [ax,az]=point(ring[d.edge]!),[bx,bz]=point(ring[(d.edge+1)%ring.length]!);
  const x=bx-ax,z=bz-az,[u,v]=point(d.point);
  return [d.edge,((u-ax)*x+(v-az)*z)/Math.hypot(x,z)] as const;
}));

// Each run is a native edge, in original ring order. The farther south face
// is a run of ordinary apartment lights punctuated by narrow projected piers,
// not identical broad boxes at every bay. Measurements are rounded to decimetres.
const southLights:Readonly<Record<number,readonly number[]>>={
  12:[1.61,4.68,7.72,10.78,13.86,16.79],16:[1.58,4.78],17:[1.58,4.64,7.74],
  21:[1.61,4.60,7.73,10.1],25:[1.46,4.56],29:[1.61,4.67,7.73,10.65],
  33:[1.46,4.52,7.58,10.57,13.43,15.91],37:[1.61,4.63,7.65,10.73,13.83,16.72],
};
const southBanks:Readonly<Record<number,{rows:ColorRows; frames:ColorRows; open?:number}>>={
  14:{rows:["chalk","sill","baseGray","mustardPanel"],frames:["umber","frame","zinc","frame"]},
  19:{rows:["sill","baseGray","chalk","shopCharcoal"],frames:["umber","sill","shopCharcoal","shopCharcoal"],open:1},
  23:{rows:["baseGray","chalk","sill","baseGray"],frames:["shopCharcoal","frame","frame","zinc"]},
  // The crowns conceal these lower aprons on parts of the trip. The outline
  // is seen; the muted infills are intentionally not claims about each sash.
  27:{rows:["sill","chalk","baseGray","chalk"],frames:["frame","frame","zinc","frame"]},
  31:{rows:["sill","baseGray","chalk","chalk"],frames:["frame","shopCharcoal","frame","frame"]},
  35:{rows:["chalk","sill","chalk","shutterJoint"],frames:["umber","frame","frame","umber"]},
};
const northernBanks:Readonly<Record<number,readonly [ColorRows,ColorRows]>>={
  4:[["chalk","baseGray","chalk","chalk"],["chalk","chalk","chalk","baseGray"]],
  45:[["chalk","baseGray","sill","chalk"],["sill","chalk","sill","chalk"]],
  49:[["chalk","sill","chalk","chalk"],["chalk","sill","chalk","sill"]],
  53:[["baseGray","chalk","sill","chalk"],["sill","chalk","chalk","chalk"]],
  57:[["chalk","chalk","baseGray","chalk"],["chalk","sill","chalk","chalk"]],
  61:[["chalk","baseGray","chalk","chalk"],["baseGray","chalk","chalk","sill"]],
  65:[["chalk","chalk","sill","chalk"],["baseGray","chalk","baseGray","chalk"]],
};

/** Economy keeps the staggered geometry/color read, without individually
 * drawing metal casing and six panes per bank. True relief is Near and Mid. */
function light(w:ReviewedWall,id:string,u:number,y:number,width:number,height=1.28){
  if(w.lod!=="far")return bank(w,{id,centre:u,centreY:y,width,height,panes:2,glass:neutralGlazing});
  const l=Math.max(.08,u-width/2),r=Math.min(w.length-.08,u+width/2);
  if(r-l<.4||!w.showAt(u,y))return 0;
  w.rect(id+".pane.0","windowPane","glass",l,r,y-height/2,y+height/2,.055);
  return 1;
}
function loggia(w:ReviewedWall,id:string,u:number,width:number,row:number,apron:Ink,frame:Ink,depth:number,open=false,joinedFar=false){
  const y=levels[row+1]!,height=1.33,foot=y-height/2,ap=.72;
  if(open){
    if(w.lod==="far")w.rect(id+".apron","loggiaApron",apron,u-width/2,u+width/2,foot-ap,foot,.081);
    else w.box(id+".apron","loggiaApron",apron,u,foot-ap/2,width,ap,depth);
    if(w.lod==="near")w.box(id+".railLip","windowSill","sill",u,foot-.045,width+.03,.06,depth+.029);
    return light(w,id+".backLight",u,y,1.30,1.28);
  }
  if(w.lod==="far"){
    w.rect(id+".apron","loggiaApron",apron,u-width/2,u+width/2,foot-ap,foot,.085);
    if(!joinedFar)w.rect(id+".pane.0","windowPane","glass",u-width/2,u+width/2,foot+.03,y+height/2,.073);
    return 1;
  }
  return bank(w,{id,centre:u,centreY:y,width,height,panes:w.lod==="near"?4:3,depth,apron,
    lowerPanelH:ap,surround:frame,glass:neutralGlazing});
}

function joints(w:ReviewedWall,stations:readonly number[],north:boolean){
  if(w.lod==="far")return; // Thin mortar lines are below the far facade detail budget.
  // Raked precast joints are expressed in the facing, not as false masonry
  // relief. North seals are substantially wider than the weathered south seals.
  const dark=north?"seamConcrete":"stone",half=north?.061:.027,eps=.014;
  for(const [i,y] of floorJoints.entries())
    w.rect("sixPanelBed."+i,"precastPanelSeam",dark,.012,w.length-.012,y-half,y+half,eps);
  for(const [i,u] of stations.entries()){
    if(u<.28||u>w.length-.28)continue;
    w.rect("sixPanelJoint."+i,"precastPanelSeam",dark,u-half,u+half,w.plinth,w.h-.11,eps*1.21);
  }
}
function normalRows(w:ReviewedWall,id:string,stations:readonly number[]){
  let n=0;
  for(const [i,u] of stations.entries())for(const [r,y] of levels.entries())
    n+=light(w,id+"."+i+"."+r,u,y,i===0&&w.length<6?1.31:1.55);
  return n;
}
// Fold the sighted shallow conduit around the source wall returns. At a
// convex vertex the two offset lines meet just beyond the wall endpoint;
// the same signed calculation trims them at inside corners.
function hasCourtConduit(e:number){return e<=6||e>=43;}
function conduit(w:ReviewedWall){
  const k=w.edgeIndex,depth=.084;
  if(w.lod==="far"||!hasCourtConduit(k))return;
  const n=ringPoints.length;
  const turn=(i:number)=>{
    const a=ringPoints[(i+n-1)%n]!,b=ringPoints[i%n]!,c=ringPoints[(i+1)%n]!;
    const u=b[0]-a[0],v=b[1]-a[1],x=c[0]-b[0],z=c[1]-b[1];
    return Math.max(-.17,Math.min(.17,depth*Math.tan(Math.atan2(u*z-v*x,u*x+v*z)/2)));
  };
  const l=hasCourtConduit((k+n-1)%n)?-turn(k):.025;
  const r=hasCourtConduit((k+1)%n)?w.length+turn(k+1):w.length-.025;
  w.rect("sixCourtMetalService","surfaceConduit","weatheredGreenRoof",l,r,3.338,3.397,depth);
}

export function drawSixObservedWall(w:ReviewedWall,mode:StudyHeightMode){
  if(mode!=="panorama"||w.partId!=="105904287")return;
  const e=w.edgeIndex,entry=entrances.get(e),pair=northernBanks[e],south=southLights[e],stack=southBanks[e];
  conduit(w);
  if(entry!==undefined||pair){
    let n=0;
    if(entry!==undefined){
      const windows=[entry-2.67,entry+2.67];
      if(e===43)windows.unshift(entry-5.73);
      if(e===6)windows.push(entry+5.73);
      const vertical=windows.slice(1).map((u,i)=>(windows[i]!+u)/2);
      vertical.push(entry-1.42,entry+1.42);
      joints(w,vertical.filter(u=>Math.abs(u-entry)>1),true);
      n+=normalRows(w,"sixCourtWindow",windows);
      for(const [r,y] of landingLevels.entries())n+=light(w,"sixStairLight."+r,entry,y,1.37,.53);
    }
    if(pair){
      const c=w.length*.5,half=w.length*.231;
      joints(w,[c],true);
      n+=light(w,"sixCourtBase.0",c-half,levels[0],1.43)+light(w,"sixCourtBase.1",c+half,levels[0],1.43);
      for(const [col,rows] of pair.entries())for(const [r,ink] of rows.entries()){
        const dark=(e===45&&r>1)||(e===49&&r===1&&col===0)||(e===53&&r===2&&col===1);
        n+=loggia(w,"sixCourtLoggia."+col+"."+r,c+(col===0?-half:half),w.length*.424,r,ink,
          dark?"umber":r===2&&col===1?"zinc":"frame",e===45||col===0?.37:.30,false,true);
      }
      // A sub-resolution separation between two panes is not a second
      // polygon at distance. Keep both opaque aprons and their colors.
      if(w.lod==="far")for(let r=1;r<levels.length;r++){
        const y=levels[r]!,extent=half+w.length*.212;
        w.rect("sixCourtJoinedGlass."+r,"windowPane","glass",c-extent,c+extent,y-.635,y+.665,.073);
      }
    }
    return n;
  }
  // Returns between offset upper banks are concrete and have just the
  // wrapping metal line, not a row of false windows on the 0.6 m edges.
  if(hasCourtConduit(e)&&w.length<1.6)return 0;
  if(south){
    joints(w,south.slice(1).map((u,i)=>(south[i]!+u)/2),false);
    return normalRows(w,"sixStreetLight",south);
  }
  if(stack){
    let n=light(w,"sixStreetBelow",w.length*.51,levels[0],1.45);
    joints(w,[],false);
    for(const [r,ink] of stack.rows.entries())
      n+=loggia(w,"sixStreetStack."+r,w.length*.51,w.length*.91,r,ink,stack.frames[r]!,e===14?.38:.31,r===stack.open);
    return n;
  }
  if(e===40||e===9){
    // Both narrow ends have one continuous vertical stack on the native
    // projecting edge. Do not copy the nearby red building into this face.
    const apr:ColorRows=e===40?["sill","chalk","baseGray","chalk"]:["chalk","sill","baseGray","chalk"];
    let n=0;
    for(const [r,ink] of apr.entries())n+=loggia(w,"sixEndStack."+r,w.length*.5,w.length*.93,r,ink,
      r===0||r===2?"umber":"frame",.35);
    return n+light(w,"sixEndBase",w.length*.5,levels[0],1.35);
  }
  if(w.length<2.22||[7,11,38,42].includes(e))return 0; // Unseen trim faces remain plain.
  return;
}
