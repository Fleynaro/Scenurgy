import type {ReviewedWall,SurveyedHouse} from "../../../construction/surveyed-house";
import {sourcePoint} from "../../../coords";
const anchorId="2052163",body="105866995",stair="6984263610",face=3;
/** Public east elevation shows a continuous stairwell, not an isolated rooftop
 * cap. The source anchor stays attached to the original frozen feature. Only
 * the exterior drawable leaf is projected onto the overlapping cladding plane.
 * No global entry snapping, fabricated interior, or shifted plan point. */
export function observedEighteenDoor(s:SurveyedHouse){
 const d=s.doors.find(v=>v.source[2]===anchorId&&v.part===body&&v.edge===3);
 const wall=s.parts.find(v=>v.id===stair)?.rings[0];
 if(!d||!wall||wall.length!==4)return {source:s,u:undefined};
 const to=(px:number[])=>sourcePoint(s.anchorTile[1]!,px[0]!/s.units,px[1]!/s.units,s.anchorTile[0]!);
 const p=to(d.point),a=to(wall[face]!),b=to(wall[0]!),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz);
 const u=((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l,depth=Math.abs((p[0]-a[0])*dz-(p[1]-a[1])*dx)/l;
 // Reject a changed source rather than moving the door to a different elevation.
 if(u<1.6||u>l-1.6||l<8.4||l>8.8||depth>.30)return {source:s,u:undefined};
 return {source:{...s,doors:s.doors.map(v=>v===d?{...v,part:stair,edge:face}:v)},u,depth};
}
export function paintEighteenEntry(w:ReviewedWall,u:number|undefined){
 if(u===undefined||w.partId!==stair||w.edgeIndex!==face||w.base!==0||w.outward[0]<.95)return;
 // The two street views see a gray surround, a narrow side lite and the
 // box fascia on the existing canopy. Default leaf/reveal still use the
 // source point and the built-in across-LOD entrance implementation.
 const tag="publicEntry.2052163.";
 w.rect(tag+"stone","surveyedEntranceSurround","seamConcrete",u-1.85,u+1.23,.12,2.63,.045);
 w.rect(tag+"sideFrame","surveyedEntranceSideFrame","frame",u-1.64,u-.83,.78,1.77,.061);
 w.rect(tag+"sideLite","surveyedEntranceSideGlass","smokeGlass",u-1.58,u-.89,.84,1.71,.072);
 if(w.lod!=="far")w.box(tag+"fascia","surveyedCanopyFascia","warmBand",u-.29,2.755,3.57,.225,1.125);
 if(w.lod==="near")w.rect(tag+"sideTransom","surveyedFixedMullion","frame",u-1.58,u-.89,1.43,1.47,.077);
}
