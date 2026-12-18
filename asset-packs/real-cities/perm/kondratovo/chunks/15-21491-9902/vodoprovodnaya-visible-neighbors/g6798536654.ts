import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g6798536654.source.json";

export const vodBlueWhiteVolumeSource=source;
/** A persistent blue-and-white exterior opposite the old construction
 * frontage; the two dark rectangles are retained as ventilation grilles. */
export const vodBlueWhiteVolume=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово — бело-синяя постройка на Водопроводной",
 category:"Дома",description:"Две тёмные решётки на светлой стене и приглушённые синие края по двум панорамам. Границы и 3 м из архива.",
 witnesses:source.visible.stations.map(s=>s.id),
 mainInk:"baseGray",base:"seamConcrete",roof:"weatheredAnthraciteRoof",partNamespace:"kondratovo.vodBlueWhiteVolume",
 draw(w,m){
  const n=source.visible.outward;
  if(m==="archive"||w.edge!==2||w.outward[0]*n[0]!+w.outward[1]*n[1]!<.999)return;
  const L=w.length,mid=L*.5;
  w.wall("paleRenderedBay","whiteServicePanel","chalk",.021,L-.021,.125,2.88,.008);
  w.wall("leftBlueSheet","paintedMetalPanel","darkBlue",.036,L*.23,.16,2.86,.015);
  w.wall("rightBlueSheet","paintedMetalPanel","darkBlue",L*.77,L-.035,.16,2.86,.015);
  w.wall("shadeBelowCoping","edgeFlashing","shopCharcoal",.023,L-.023,2.82,2.94,.022);
  for(const [j,[y,z]] of ([[.27,.83],[1.49,2.27]] as const).entries()){
   const W=Math.min(1.69,L*.27),a=mid-W*.5,b=mid+W*.5;
   w.wall("darkVent"+j,"ventilationPanel","shopCharcoal",a,b,y,z,.019);
   if(w.lod==="far")continue;
   const n=w.lod==="near"?7:4;
   for(let i=1;i<=n;i++){
    const h=y+(z-y)*i/(n+1);
    w.wall("slot"+j+"."+i,"ventRib","black",a+.035,b-.035,h-.011,h+.011,.024);
   }
  }
 },
});