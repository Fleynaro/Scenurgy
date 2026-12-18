import input from "./cream-brick-annex.source.json";
import {observedFrontage,type FrontWall,type VerifiedSource} from "../../../construction/observed-frontage";

/** One measured cream brick shell. Only two independently visible faces get
 * the colored metal panel treatment; these are exterior appearance ranges,
 * not operational doors, controls, signage, or a surveyed structure purpose. */
function blueFace(w:FrontWall,tag:string,u:number,width:number,vented:boolean,split:boolean) {
 const a=u-width/2,b=u+width/2,h=vented?2.54:1.90;
 w.solid(tag+"Trim","outerPaintedPanelFrame","zinc",u,.08+h*.5,width+.145,h,.095);
 w.wall(tag+"Blue","weatheredBlueExteriorPanel",vented?"roofCyan":"darkBlue",a,b,.10,h+.02,.103);
 if(vented){
  w.wall(tag+"LouverShadow","darkUpperLouver","shopCharcoal",a+.075,b-.075,1.70,2.42,.112);
  if(w.lod!=="far")for(let j=0;j<(w.lod==="near"?8:5);j++){
   const y=1.745+j*(w.lod==="near"?.079:.132);w.wall(tag+"Slat"+j,"paintedLouverBlade","fadedZincRoof",a+.078,b-.078,y,y+.044,.124);
  }
 }
 if(split&&w.lod!=="far")w.wall(tag+"Fold","standingMetalFold","fadedZincRoof",u-.023,u+.023,.10,vented?2.48:1.91,.132);
}
export const creamBrickAnnex=observedFrontage(input as unknown as VerifiedSource,{
 heading:"Кирпичное строение · юго-восток",category:"Дома",
 description:"Светлый кирпич, плита со свесом, раздельные голубые панели и верхние жалюзи на двух подтверждённых сторонах. Назначение не подтверждено.",
 witnesses:["1408446745_649031036_23_1691909273","1408445158_649030902_23_1691909268"],mainInk:"pale",base:"seamConcrete",roof:"roof",
 draw(w,mode){
  if(mode==="archive")return;
  // The bright band in the 2023 south view is sunlit masonry, not painted white.
  // Keep the continuous silicate brick below a weathered concrete slab.
  w.solid("concreteEave","cantileveredRoofFascia","panelConcrete",w.length*.5,w.top-.135,w.length-.01,.26,.205);
  if(w.lod!=="far")w.solid("roofDrip","darkDripEdge","fadedZincRoof",w.length*.5,w.top-.025,w.length-.015,.039,.216);
  if(w.edge===2){
   blueFace(w,"westStreetLeft",w.length*.22,w.length*.278,true,true);
   blueFace(w,"westStreetRight",w.length*.76,w.length*.306,true,true);
  } else if(w.edge===1){
   blueFace(w,"southWide",w.length*.193,w.length*.196,false,true);
   blueFace(w,"southNarrow",w.length*.486,w.length*.101,false,false);
   const v=w.length*.748;
   w.wall("southLowerVent","lowBlueGrille","roofCyan",v-.36,v+.36,.22,.74,.048);
   if(w.lod==="near")for(let i=0;i<5;i++){
    const y=.29+i*.083;w.wall("southGrilleBar"+i,"paintedLouverBlade","fadedZincRoof",v-.28,v+.28,y,y+.023,.057);
   }
  }
 }
});
