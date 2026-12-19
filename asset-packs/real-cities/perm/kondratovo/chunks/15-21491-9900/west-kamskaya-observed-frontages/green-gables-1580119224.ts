import {drawNorthernBrickBody} from "./low-brick-6798531984";
import type {Survey,XZ} from "../../../../../construction/observed-model";
import type {WestKamskayaFrontageProfile,WestKamskayaShape} from "./index";

export const greenId="1580119224";
const gable:WestKamskayaFrontageProfile={
 id:greenId,row:791,stations:[1759222608,1759222612,1759222615],front:3,peak:6,eave:3.20,
 frontInk:"russet",sideInk:"russet",gableInk:"chalk",otherGable:1,roof:"kamskayaGreenSheet",roofTrim:"sill",
 openings:[{wall:3,u:.49,y:4.20,w:.52,h:.88,kind:"window",frame:"sill",lights:1},{wall:1,u:.52,y:4.14,w:.48,h:.81,kind:"window",frame:"sill",lights:1}],
};
type Paint=(s:Survey,p:WestKamskayaFrontageProfile,g:WestKamskayaShape,o:XZ)=>boolean;
/** Two physically separate rings share this source owner. Sight lines from
 * either end hit the southern ridge; never duplicate its photographed gable
 * or windows onto the separate northern body that subsequent views resolve. */
export function drawGreenCompound(s:Survey,g:WestKamskayaShape,o:XZ,paint:Paint){
 if(g.walls.length!==8||g.tops.length!==4||g.plans.length||g.walls[0]?.[2]!==-275.898||g.walls[4]?.[2]!==-285.099)return false;
 if(!paint(s,gable,{walls:g.walls.slice(0,4),tops:g.tops.slice(0,2),plans:[]},o))return false;
 const k="kondratovo.west-kamskaya.observed.b"+greenId+".north-archive";
 return drawNorthernBrickBody(s,{walls:g.walls.slice(4),tops:g.tops.slice(2),plans:[]},o,k);
}
