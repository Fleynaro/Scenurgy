import {drawGreyPanelHomes} from "../../15-21493-9899/podlesnaya-paired-grey-west";
import {drawPodlesnayaWestBuildings} from "../../15-21493-9899/podlesnaya-west-residence-public";
import {drawPodlesnayaLongHome} from "../../15-21493-9899/podlesnaya-long-south-front";
import {drawPodlesnayaNorthPanels} from "../../15-21493-9899/podlesnaya-north-paired-panels";
import {drawKufoninaNorthCrossPageHomes} from "../../15-21493-9899/kufonina-north-crosspage-homes";
import {drawEastResidentialHouses} from "../../15-21493-9900/northeast-mulyanka-east-residential";
import {drawYablokovaNorthForkHouses} from "../../15-21492-9899/northeast-yablokova-north-fork";
import {drawNorthBoundaryArchiveHouses,drawNorthCorridorHouses} from "../northeast-mulyanka-boundary-extension";
import type {Survey} from "../../../../../construction/observed-model";
import {drawSourceBeds,mulyankaOuterCellBounds} from "./geometry";
import {block1579944723} from "./house-1579944723";
import {block1579944803} from "./house-1579944803";
import {block1579944913} from "./house-1579944913";
import {block1579945123} from "./house-1579945123";
import {block1579945293} from "./house-1579945293";
import {block1579945453} from "./house-1579945453";
import {block1579947213} from "./house-1579947213";
import {block1579947343} from "./house-1579947343";
import {block1579948433} from "./house-1579948433";
import {block1579948573} from "./house-1579948573";
import {block1579948663} from "./house-1579948663";
import {block1579948853} from "./house-1579948853";
import {block1579949263} from "./house-1579949263";
import {block1579949363} from "./house-1579949363";
import {block1579954013} from "./house-1579954013";
import {block1579955703} from "./house-1579955703";
import {block1579955783} from "./house-1579955783";
import {block1579956063} from "./house-1579956063";
import {block1579957523} from "./house-1579957523";
import {block1579957563} from "./house-1579957563";
import {block1579957703} from "./house-1579957703";
import {block1579957783} from "./house-1579957783";
import {block1579958033} from "./house-1579958033";
import {block2942990191} from "./house-2942990191";
import {block3786332310} from "./house-3786332310";
import {block3786334100} from "./house-3786334100";
import {block3786336930} from "./house-3786336930";
import {block3786382800} from "./house-3786382800";
import {block3892297840} from "./house-3892297840";
import {block3904346010} from "./house-3904346010";
import {block3904474300} from "./house-3904474300";
import {block3904498760} from "./house-3904498760";
import {block3904775030} from "./house-3904775030";
import {block3904781360} from "./house-3904781360";
import {block3905158990} from "./house-3905158990";
import {block3905190970} from "./house-3905190970";
import {block3905213400} from "./house-3905213400";
import {block3905288620} from "./house-3905288620";
import {block4123372882} from "./house-4123372882";
import {block4178824333} from "./house-4178824333";
import {block4178890033} from "./house-4178890033";
import {block4178927873} from "./house-4178927873";
import {block4622394714} from "./house-4622394714";
import {block5742921897} from "./house-5742921897";
import {block5742922067} from "./house-5742922067";
import {block6457133212} from "./house-6457133212";
import {block6457133222} from "./house-6457133222";
import {block6457485912} from "./house-6457485912";
import {block6798246684} from "./house-6798246684";
import {block6798246694} from "./house-6798246694";
import {block6798246784} from "./house-6798246784";
import {block6798246794} from "./house-6798246794";
import {block6798246814} from "./house-6798246814";
import {block6798246854} from "./house-6798246854";
import {block6798360154} from "./house-6798360154";
import {block6798360164} from "./house-6798360164";
import {block6798539744} from "./house-6798539744";
import {block6798539814} from "./house-6798539814";
import {block6799066494} from "./house-6799066494";
import {block6986150860} from "./house-6986150860";
import {block6986150990} from "./house-6986150990";
import {block6986152290} from "./house-6986152290";
import {block6986156600} from "./house-6986156600";
import {block6986156760} from "./house-6986156760";
import {block6986172550} from "./house-6986172550";
import {block6992508200} from "./house-6992508200";
import {block6992596300} from "./house-6992596300";
import {block6992596310} from "./house-6992596310";
import {block6992596510} from "./house-6992596510";
import {block6992596520} from "./house-6992596520";
import {block6992596540} from "./house-6992596540";
import {block6992596650} from "./house-6992596650";
import {block6992602130} from "./house-6992602130";
import {block6992602140} from "./house-6992602140";
import {block6992602150} from "./house-6992602150";
import {block6992602170} from "./house-6992602170";

export {mulyankaOuterCellBounds};
const owners=[
 block1579944723,
 block1579944803,
 block1579944913,
 block1579945123,
 block1579945293,
 block1579945453,
 block1579947213,
 block1579947343,
 block1579948433,
 block1579948573,
 block1579948663,
 block1579948853,
 block1579949263,
 block1579949363,
 block1579954013,
 block1579955703,
 block1579955783,
 block1579956063,
 block1579957523,
 block1579957563,
 block1579957703,
 block1579957783,
 block1579958033,
 block2942990191,
 block3786332310,
 block3786334100,
 block3786336930,
 block3786382800,
 block3892297840,
 block3904346010,
 block3904474300,
 block3904498760,
 block3904775030,
 block3904781360,
 block3905158990,
 block3905190970,
 block3905213400,
 block3905288620,
 block4123372882,
 block4178824333,
 block4178890033,
 block4178927873,
 block4622394714,
 block5742921897,
 block5742922067,
 block6457133212,
 block6457133222,
 block6457485912,
 block6798246684,
 block6798246694,
 block6798246784,
 block6798246794,
 block6798246814,
 block6798246854,
 block6798360154,
 block6798360164,
 block6798539744,
 block6798539814,
 block6799066494,
 block6986150860,
 block6986150990,
 block6986152290,
 block6986156600,
 block6986156760,
 block6986172550,
 block6992508200,
 block6992596300,
 block6992596310,
 block6992596510,
 block6992596520,
 block6992596540,
 block6992596650,
 block6992602130,
 block6992602140,
 block6992602150,
 block6992602170
] as const;
export function drawNortheastMulyankaOuter(s:Survey,cell?:string,showArchiveShells=true):number{
 drawSourceBeds(s,cell);
 const eastCount=drawEastResidentialHouses(s,cell,showArchiveShells)+drawKufoninaNorthCrossPageHomes(s,cell)+drawPodlesnayaNorthPanels(s,cell)+drawPodlesnayaLongHome(s,cell)+drawPodlesnayaWestBuildings(s,cell)+drawGreyPanelHomes(s,cell);
 if(!showArchiveShells)return eastCount+drawYablokovaNorthForkHouses(s,cell,false,false);
 return owners.reduce((n,b)=>n+Number(b(s,cell)),drawNorthBoundaryArchiveHouses(s,cell)+drawNorthCorridorHouses(s,cell)+drawYablokovaNorthForkHouses(s,cell)+eastCount);
}
