import {southwestDraft,type SouthwestDraw} from "../builder";
import {across,nativeRectangle} from "../verified-shell";
import type {XYZ} from "../../../../../../construction/observed-model";

/** Small ochre street-visible pavilion; a second view repeats the shallow blue eaves.
 * East and north wall details remain provisional. No unseen door, use or passage is invented. */
const id="6984260190",tag="swDraft.g"+id+".p"+id;
const fallback=southwestDraft({id,parts:{[id]:"structure"}});
const eave=2.40,ridge=2.65,base=.40;
export const g6984260190:SouthwestDraw=(s,g,mode="panorama")=>{
 if(mode==="archive")return fallback(s,g,mode);
 const shell=nativeRectangle(g,id);if(!shell)return fallback(s,g,mode);
 const {west,east}=shell.walls;
 const extend=(w:typeof west,d:number,u:number,y:number)=>w.at(u,y,d);
 const r=(w:typeof west)=>extend(w,.21,.50,ridge);
 for(const k of ["north","east","south","west"] as const){
  const w=shell.walls[k],seen=k==="west"||k==="south";
  across(s,w,tag+"."+k+".plinth","draftPlinth","warmBand",0,1,0,base);
  across(s,w,tag+"."+k+".wall",seen?"partialPhotoWall":"inferredDraftWall",seen?"mustardPanel":"panelConcrete",0,1,base,eave);
 }
 for(const [i,w] of [west,east].entries()){
  s.tri(tag+".gable"+i,i===0?"partialPhotoGable":"inferredDraftGable",i===0?"mustardPanel":"panelConcrete",w.at(0,eave),w.at(1,eave),w.at(.5,ridge),w.normal);
 }
 for(const d of [0,1]){
  const wp=extend(west,.21,d?1.09:-.09,eave),ep=extend(east,.21,d?1.09:-.09,eave);
  s.quad(tag+".roof"+d,"partialPhotoPitchedRoof","darkBlue",wp,ep,r(east),r(west),[0,1,0]);
  const lower=([x,y,z]:XYZ):XYZ=>[x,y-.08,z];
  const normal:XYZ=[0,0,d?1:-1];
  s.quad(tag+".roofLip"+d,"partialPhotoRoofEdge","darkBlue",lower(wp),lower(ep),ep,wp,normal);
 }
 if(s.lod!=="far"){
  // A single dark framed rectangle is visible from the street. Its use cannot be inferred.
  across(s,west,tag+".west.darkPanelFrame","partialPhotoFramedPanel","black",.365,.634,1.27,1.77,.013);
  across(s,west,tag+".west.darkPanel","partialPhotoPanel","shutterBuff",.408,.595,1.33,1.71,.021);
 }
};
