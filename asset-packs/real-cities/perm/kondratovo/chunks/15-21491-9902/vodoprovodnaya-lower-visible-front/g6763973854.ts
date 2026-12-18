import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g6763973854.source.json";
export const vodLowerCabinetSource=source;

/** Photographed shell from the public roadway. The blue rectangles are
 * simply painted exterior panels, without identifiers or access hardware. */
export const vodLowerCabinet=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово — серо-синий модуль у границы Слободской и Водопроводной",
 category:"Дома",description:"Две подтверждённые стороны и исходный 3-метровый контур. Серый металл, синие панели и тонкая кромка кровли.",
 witnesses:[...new Set(source.faces.flatMap(f=>f.stations.map(s=>s.id)))],
 mainInk:"baseGray",base:"seamConcrete",roof:"fadedZincRoof",partNamespace:"kondratovo.vodLowerCabinet",
 draw(w,m){
  const face=source.faces.find(s=>s.edge===w.edge);
  if(m==="archive"||!face||w.outward[0]*face.outward[0]!+w.outward[1]*face.outward[1]!<.999)return;
  const L=w.length;
  w.wall("eavePlate","metalCap","zinc",.025,L-.025,2.88,2.98,.016);
  w.wall("metalBody","metalPanel","fadedZincRoof",.025,L-.025,.46,2.85,.012);
  if(w.edge===3){
   for(const [i,t] of [.10,.50,.89].entries()){
    const x=t*L,half=Math.min(.57,L*.081),a=x-half,b=x+half;
    w.wall("blueInsert"+i,"paintedBluePanel","darkBlue",a,b,.51,2.83,.026);
    if(w.lod!=="far")w.wall("panelSeam"+i,"panelJoin","shopCharcoal",b-.018,b+.018,.53,2.81,.031);
   }
  }else{
   w.wall("blueOuterFrame","paintedBluePanel","darkBlue",.044,.138,.48,2.86,.023);
   w.wall("blueOuterFrameFar","paintedBluePanel","darkBlue",L-.138,L-.044,.48,2.86,.023);
   if(w.lod!=="far")for(let i=1,n=w.lod==="near"?13:7;i<n;i++){
    const x=L*i/n;
    w.wall("rib"+i,"claddingRib","baseGray",x-.012,x+.012,.51,2.82,.017);
   }
  }
 },
});