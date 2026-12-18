import source from "./magnit-one-g.source.json";
import {observedFrontage,sign,windows} from "../../../construction/observed-frontage";
import type {FrontWall,VerifiedSource} from "../../../construction/observed-frontage";

import {photoShowcase} from "../kama-frontages/photo-showcase";

/** The side toward the small pavilion was not observed face-on. Its upper
 * rhythm is visible from the west approach; the northeast station, looking
 * back along the wall, resolves the long display between the intact brick
 * piers. Distances are attached to the exact NW-to-NE cadastral edge. */
function northPavilionFace(w:FrontWall){
 const windowsSeen=[
  {u:2.31,bw:1.04,p:1},{u:4.71,bw:1.05,p:1},{u:7.11,bw:1.10,p:1},
  {u:9.66,bw:1.07,p:1},{u:12.06,bw:1.18,p:2},{u:14.48,bw:1.03,p:1},
  {u:16.98,bw:1.04,p:1},{u:19.61,bw:1.22,p:2},{u:22.10,bw:1.19,p:2},
 ] as const;
 for(const [i,t] of windowsSeen.entries()){
  const foot=i%3===0?3.29:3.34,head=i>=6?5.02:4.95;
  windows(w,"northUpperSlot."+i,t.u-t.bw*.5,t.u+t.bw*.5,foot,head,t.p,
   i%3===0?"smokeGlass":i%3===1?"glass2":"skyGlass","umber");
 }
 // The display stops before the corner and above the same brick/plinth
 // course. It does not duplicate the real entrance on the chamfer.
 w.wall("northDisplayReturn","deepMasonryReveal","deepBrick",10.88,22.64,.42,2.52,.022);
 photoShowcase(w,{id:"northDisplayRibbon",left:11.09,right:22.42,bottom:.48,top:2.39,panes:7,
  frame:"shopWalnut",lights:["glass2","smokeGlass","glass2","skyGlass","glass3"],
  lower:{height:.70,paints:["shopWalnut","zinc"]},transom:2.096});
 w.wall("northDisplayLintel","brickLintel","umber",10.91,22.57,2.39,2.54,.065);
 sign(w,"northShopCaption","МАГНИТ",13.23,5.30,2.89,.34,"white",.115);
 if(w.lod!=="far") for(const [i,u] of [2.4,5.6,8.35,11.21,14.25,17.1,20.23,22.44].entries()){
  w.solid("northWallSquare."+i,"unlitExteriorFitting","darkBrick",u,2.831,.102,.136,.047);
 }
}

/**
 * Eastern brick grocery photographed in September 2025. Edge 5 is the
 * south-facing brick return along the marked bays, not a second public
 * display frontage. Keep the archived seven-sided plan and source roof.
 */
export const magnitOneG=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово · Камская 1Г",category:"Магазины",
 description:"Кирпичный двухэтажный магазин. Угловое остекление, кирпичная стена вдоль боковой парковки и отдельная длинная витрина на северной стороне. Над витриной отдельные высокие окна; входы остались на прежних местах.",
 witnesses:["1408447485_649020842_23_1759224373","1408444317_649020606_23_1759224366","1408450348_649021133_23_1759224380","1408451410_649018708_23_1759222383","1408449591_649016249_23_1759222386","1408445624_649011477_23_1759222393","1408450235_649012971_23_1759224409"],
 mainInk:"darkBrick",base:"stone",roof:"roof",
 draw(w,mode){
  const l=w.length,i=w.edge;
  w.wall("parapet","metalRoofEdge","deepBrick",0,l,5.84,6,.033);
  if(i===3){
   windows(w,"cornerUpper",l*.19,l*.81,3.32,5.17,3,"glass2","black");
   windows(w,"cornerPublicEntry",l*.26,l*.74,.14,2.42,3,"glass2","black");
   w.solid("cap","entryCanopy","deepBrick",l*.5,2.52,l*.78,.125,.48);
   sign(w,"words","МАГНИТ",l*.5,5.34,l*.65,.35,"white");
  } else if(i===4){
   // Both ordinary shopfront views show separate upper slots, terminating
   // in a glazed corner. Existing lower entry/display glass remains here.
   const bays=[.11,.25,.39,.56,.72];
   for(const [n,p] of bays.entries()){
    const u=l*p,bw=l/6*(n%4===0?.65:n%3===0?.42:.52);
    windows(w,"upper"+n,u-bw*.5,u+bw*.5,3.36+(n%3===0?0:.09),5.03,n%4===0?2:1,n%3===1?"glass":"glass2","deepBrick");
   }
   windows(w,"eastWrappedCorner",l-1.94,l-.029,3.37,5.04,2,"glass2","umber");
   windows(w,"shopDoor",l*.33,l*.56,.11,2.48,4,"smokeGlass","deepBrick");
   w.wall("recessBrick","brickRecess","deepBrick",l*.17,l*.33,.17,2.54,.048);
   windows(w,"displayWide",l*.59,l*.93,.31,2.34,5,"glass","deepBrick");
   if(w.lod!=="far"){
    w.wall("entryTransom","entryTransom","umber",l*.33,l*.56,1.99,2.06,.085);
    w.wall("storeTransom","windowMullion","umber",l*.59,l*.93,1.85,1.92,.085);
   }
   sign(w,"mark","МАГНИТ",l*.60,5.34,l*.36,.33,"white");
   w.wall("header","brickCourse","deepBrick",.32,l-.32,2.77,2.98,.068);
  } else if(i===5){
   // Source-edge u=0 is the corner nearest the mapped forecourt. The near
   // street view resolves the thin return glass and a single narrower door
   // about 9–10 m along the wall. The rear upper pair is legible in opposing
   // public views, but depth and photo-camera height are not survey data.
   w.wall("returnBrickSkirt","masonryWall","darkBrick",0,l,.152,.46,.009);
   windows(w,"returnCorner",.035,1.38,3.37,5.04,1,"glass2","umber");
   windows(w,"returnUpperPair",l*.703,l*.751,3.69,5.05,2,"glass2","darkBrick");
   windows(w,"returnDoor",8.65,9.96,.083,2.075,2,"smokeGlass","umber");
   if(w.lod!=="far"){
    w.wall("returnCornerTransom","windowMullion","umber",.045,1.38,4.72,4.774,.079);
    w.wall("returnDoorKick","doorFrame","umber",8.68,9.95,.096,.218,.081);
    w.solid("returnThreshold","threshold","stone",9.29,.054,1.42,.062,.112);
    w.wall("returnMovementJoint","controlJoint","shopCharcoal",6.19,6.207,.18,5.84,.013);
    // Small unlit fittings observed on the public exterior. They do not
    // implement illumination, electronics, or a route through the building.
    for(const [k,u] of [.94,3.24,5.82].entries())w.solid("returnBracket"+k,"exteriorFitting","black",u,3.83,.070,.123,.048);
    w.solid("returnDoorLamp","exteriorFitting","white",9.47,2.9,.447,.061,.082);
   }
  } else if(i===2&&mode==="panorama"){
   northPavilionFace(w);
  } else if(i===1||i===2){
   // These unshowy return elevations are distinct from the public display fronts.
   for(const [k,t] of [.20,.73].entries())windows(w,"short"+k,l*t-.39,l*t+.39,3.76,4.83,1,"glass2","black");
   if(i===1)windows(w,"singleDisplay",l*.42,l*.54,.46,2.22,2,"glass2","black");
  }
 }
});
