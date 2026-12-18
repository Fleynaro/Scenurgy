import type {Survey,Ink,XYZ,XZ} from "../../../../../construction/observed-model";
import type {ScOwner} from "./draw";

export const sadovoeEightPublicEvidence={
  stationIds:["1408430705_649032631_23_1691909193","1408430734_649031923_23_1691909194",
    "1408430806_649030823_23_1691909197","1408430919_649029779_23_1691909199",
    "1408431063_649028645_23_1691909202","1408431242_649033798_23_1759225472"],
  annex:"1580509134",shed:"4320026988",
  // The mapped 3 m value is the archive fallback. Two independent 2023
  // views show two above-grade levels; the late-2025 exterior confirms the mass.
  annexArchiveHeight:3,annexPhotoHeight:5.86,
} as const;

function edge(s:Survey,prefix:string,ring:readonly XZ[],i:number){
  const a=ring[i]!,b=ring[(i+1)%ring.length]!,l=Math.hypot(b[0]-a[0],b[1]-a[1])/100;
  const u:XZ=[(b[0]-a[0])/(100*l),(b[1]-a[1])/(100*l)];
  const area=ring.reduce((v,p,j)=>{const q=ring[(j+1)%ring.length]!;return v+p[0]*q[1]-q[0]*p[1]},0);
  const n:XZ=[Math.sign(area)*u[1],-Math.sign(area)*u[0]],normal:XYZ=[n[0],0,n[1]];
  const pt=(t:number,h:number,offset=0):XYZ=>[a[0]/100+t*u[0]+offset*n[0],h,a[1]/100+t*u[1]+offset*n[1]];
  const quad=(key:string,role:string,ink:Ink,o:number,p:number,lo:number,hi:number,t=0)=>
    s.quad(prefix+"."+key,role,ink,pt(o,lo,t),pt(p,lo,t),pt(p,hi,t),pt(o,hi,t),normal);
  const box=(key:string,role:string,ink:Ink,o:number,cy:number,t:number,w:number,h:number,d:number)=>
    s.box(prefix+"."+key,role,ink,pt(o,cy,t),u,n,w,h,d);
  return {l,pt,quad,box};
}

/** Walk-side facade only. The exact archive rings remain the shell and validation frame. */
export function drawEightAnnexPublicFront(s:Survey,owner:ScOwner){
  const part=owner.group.parts.find(p=>p.id===sadovoeEightPublicEvidence.annex)!;
  const r=part.polys[0]!.rings[0]!,h=sadovoeEightPublicEvidence.annexPhotoHeight;
  for(const i of [0,1] as const){
    const {l,quad,box,pt}=edge(s,"sadovoe.no8.annex.e"+i,r,i),panelTop=2.78;
    // Keep broad coloration at distance without running siding or trim at Far.
    quad("siding","observedCreamSiding","shutterBuff",.015,l-.015,.17,panelTop,.018);
    if(s.lod==="far")continue;
    quad("plinth","mineralPlinth","seamConcrete",.015,l-.015,.019,.19,.021);
    quad("rail","paintedPanelJoint","sill",.015,l-.015,panelTop-.04,panelTop+.045,.045);
    quad("eave","thinPaleRoofEdge","fadedZincRoof",.015,l-.015,h-.128,h-.011,.044);
    if(s.lod==="near")for(let j=0;j<20;j++){
      const y=.23+j*.122;
      quad("shingleCourse","horizontalSidingReveal",j%5===1?"shutterJoint":"creamSlat",.035,l-.035,y,y+.018,.025);
    }
    const bays=i===0?[2.36,5.51,8.65,11.86,15.59,19.77,22.94]:[4.41,12.41];
    const pane=(u:number,y:number,w:number,v:number,key:string)=>{
      quad(key+".casing","lightWindowCasing","frame",u-w/2,u+w/2,y-.027,y+v+.035,.046);
      quad(key+".glass","visibleWindowGlass","smokeGlass",u-w/2+.088,u+w/2-.088,y+.09,y+v-.079,.058);
      quad(key+".mullion","verticalWindowMullion","frame",u-.023,u+.024,y+.065,y+v-.063,.062);
      if(s.lod==="near"){
        quad(key+".transom","windowTransom","frame",u-w/2+.08,u+w/2-.08,y+.61,y+.65,.063);
        box(key+".sill","shallowWindowSill","sill",u,y-.027,.061,w+.10,.062,.107);
      }
    };
    for(const [j,o] of bays.entries()){
      // The visible south face is predominantly blank cladding above its secondary canopy.
      if(i===0||j===1)pane(o,3.54,i===0?1.31:1.04,1.26,"upper"+j);
      if(i===0&&j!==5)pane(o,1.01,1.14,1.22,"lower"+j);
      if(i===1&&j===1)pane(o,1.67,.66,.68,"side"+j);
    }
    const o=i===0?19.68:10.47,w=i===0?1.56:1.15,d=i===0?1.38:.64;
    quad("threshold","darkEntryReveal","black",o-.67,o+.67,.091,2.32,.081);
    quad("door","observedCivicDoor",i===0?"shopWalnut":"door",o-.57,o+.53,.094,2.22,.094);
    box("step","publicEntranceStep","stone",o,.078,.55,i===0?1.55:1.32,.154,1.03);
    const arches=s.lod==="near"?11:6;
    const curve=(q:number)=>2.41+(i===0?.34:.24)*Math.cos(Math.PI*q*.5);
    for(let k=0;k<arches;k++){
      const a=-1+2*k/arches,b=-1+2*(k+1)/arches,up:XYZ=[0,1,0];
      s.quad("sadovoe.no8.annex.e"+i+".canopy","archedPublicCanopy",i===0?"marketWarmFascia":"shopCharcoal",
        pt(o+a*w*.5,curve(a),.060),pt(o+b*w*.5,curve(b),.060),pt(o+b*w*.5,curve(b),d),pt(o+a*w*.5,curve(a),d),up);
      s.quad("sadovoe.no8.annex.e"+i+".fascia","paintedCurvedFascia","frame",
        pt(o+a*w*.5,curve(a)-.085,d+.013),pt(o+b*w*.5,curve(b)-.085,d+.013),
        pt(o+b*w*.5,curve(b),d+.013),pt(o+a*w*.5,curve(a),d+.013),[0,0,1]);
    }
    if(i===0){
      for(const k of [-1,1])box("post","slenderCanopySupport","shutterJoint",o+k*.71,1.25,d-.055,.051,2.36,.051);
      box("plaque","unletteredArchitecturalPlaque","marketWarmFascia",o+.97,1.94,.043,.31,.23,.053);
    }
  }
}

/** Only publicly visible brick and paint; it is not a survey of this structure's use. */
export function drawEightStreetBrickShell(s:Survey,owner:ScOwner){
  const r=owner.group.parts[0]!.polys[0]!.rings[0]!;
  for(const i of [0,1,2,3,7] as const){
    const {l,quad,box}=edge(s,"sadovoe.no8.streetBrick.e"+i,r,i);
    quad("base","greyBrickPlinth","pale",.005,l-.005,.009,.68,.019);
    if(i===2||i===7)quad("side","paleSilicateBrickReturn","pale",.006,l-.006,.68,2.974,.017);
    quad("coping","wornParapetCoping","fadedZincRoof",.005,l-.005,2.93,2.995,.039);
    if(s.lod==="far")continue;
    if(i===0){
      const o=l*.49;
      quad("jamb","greyServiceDoorJamb","stone",o-.55,o+.55,.045,2.10,.038);
      quad("door","plainClosedServiceDoor","sill",o-.465,o+.465,.071,2.007,.056);
      quad("header","darkWeatheredBrickHeader","deepBrick",o-.60,o+.60,2.101,2.207,.032);
      if(s.lod==="near")box("handle","ordinaryDoorPull","zinc",o+.31,.98,.080,.041,.121,.046);
    }
    if(i===3)quad("oldPaint","unletteredOldBrickPaint","terra",.020,l-.020,1.04,1.31,.023);
  }
}
