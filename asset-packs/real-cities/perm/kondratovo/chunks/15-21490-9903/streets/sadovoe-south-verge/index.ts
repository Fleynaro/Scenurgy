import type {Survey} from "../../../../../../construction/observed-model";
import type {CrownKnot} from "../../../../../../construction/foliage-envelope";
import {drawScreen} from "./screen";
import type {AreaTile,CM} from "../../../../area/types";

/** Identical geographical ownership with and without native gallery streaming. */
export const sadovoeSouthVergeEvidence={
  tile:"15/21490/9903",cell:"x-1-z-4",road:"12000255",
  views:["1408407297_649030778_23_1759225511","1408409492_649031856_23_1759225505"],
  // Two matching silhouettes: light upright near the western screen and
  // ochre late-season foliage behind it. This is not a tree-count survey.
  uprightEN:[-44.2,-355.8],uprightHeight:7.8,
} as const;
const K=sadovoeSouthVergeEvidence;
const A:CM=[-7463,-33667],B:CM=[-2130,-33921];

/** Upper mass from two street sight lines, not leaf-by-leaf reconstruction.
 * N/E limits are conservative where the blue truck hides the second view.
 * The low band fills only the opaque foliage under those same crowns. */
const upper:readonly CrownKnot[]=[
  [-53.4,-359.9,1.52,8.35,2.24],[-55.5,-357.6,2.34,10.55,1.85],
  [-56.7,-354.4,2.48,9.7,1.60],[-57.2,-351.8,2.02,10.20,1.70],
  [-59.7,-349.5,1.83,8.1,1.4],[-61.1,-347.9,1.10,6.65,1.15],
];
const lower:readonly CrownKnot[]=[
  [-52.9,-358.0,1.1,2.9,.12],[-54.9,-355.8,1.48,3.8,.12],
  [-57.1,-352.4,1.66,3.15,.12],[-59.8,-349.8,1.23,2.76,.11],
  [-61.3,-348.3,.73,1.95,.11],
];
/** Match the exact straight in either source order rather than asserting
 * that the presence of the geographic tile alone implies this location.
 * @param p Archived point, cm. @param q Original source anchor, cm. */
const same=(p:CM,q:CM)=>p[0]===q[0]&&p[1]===q[1];

/** @param s Native geometry accumulator and active LOD.
 * @param tiles Already loaded MapToGame-derived source sections.
 * @param cell Optional game streaming owner. @param mode Preserve archive editions.
 * @returns Number of actually emitted screen/upright pairs, zero for absent evidence. */
export function drawSadovoeSouthVerge(
  s:Survey,tiles:readonly AreaTile[],cell?:string,mode:"panorama"|"archive"="panorama",
):0|1 {
  if(mode!=="panorama"||(cell!==undefined&&cell!==K.cell))return 0;
  const road=tiles.find(t=>t.available&&t.key===K.tile)?.streets
    .find(v=>v.kind==="road"&&v.id===K.road&&v.cls==="7");
  if(!road?.lines?.some(l=>l.some((p,i)=>{
    const q=l[i+1];return q&&((same(p,A)&&same(q,B))||(same(p,B)&&same(q,A)));
  })))return 0;
  drawScreen(s,"sadovoe.southVerge.crown",upper,false);
  drawScreen(s,"sadovoe.southVerge.understory",lower,true);
  const [e,n]=K.uprightEN;
  // The head is a plain visible tip. No wire attachments or street light
  // are inferred; the lower end is obscured from the second station.
  s.rod("sadovoe.southVerge.upright","observedPlainMast","seamConcrete",
    [e,0,n],[e,K.uprightHeight,n],.122,.087,s.lod==="near"?8:5);
  return 1;
}
