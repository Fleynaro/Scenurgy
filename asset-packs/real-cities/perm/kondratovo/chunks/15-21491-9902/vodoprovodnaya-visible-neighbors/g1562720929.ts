import {observedFrontage,type VerifiedSource} from "../../../construction/observed-frontage";
import source from "./g1562720929.source.json";

export const vodMutedBrickVolumeSource=source;
/** Visible strip of muted brick, not a reconstruction of the fenced site
 * or its obscured lower entrances. */
export const vodMutedBrickVolume=observedFrontage(source as unknown as VerifiedSource,{
 heading:"Кондратово — видимая кирпичная постройка у Водопроводной",
 category:"Дома",description:"Сохраняет исходный 6-метровый объём. С улицы видна кирпичная полоса и карниз; скрытые проёмы и входы не добавлены.",
 witnesses:source.visible.stations.map(s=>s.id),
 mainInk:"seamConcrete",base:"stone",roof:"roof",partNamespace:"kondratovo.vodMutedBrickVolume",
 draw(w,m){
  const n=source.visible.outward;
  if(m==="archive"||w.edge!==1||w.outward[0]*n[0]!+w.outward[1]*n[1]!<.999)return;
  const L=w.length;
  w.wall("brickFace","mutedObservedMasonry","rust",.035,L-.035,.55,5.66,.008);
  w.wall("ledge","mutedBrickLedge","umber",.024,L-.024,5.64,5.75,.014);
  w.wall("capping","lowRoofEdge","darkBrick",.022,L-.022,5.77,5.93,.018);
  if(w.lod==="near")w.wall("footWeathering","brickWeathering","deepBrick",.06,L-.06,.58,.72,.012);
 },
});