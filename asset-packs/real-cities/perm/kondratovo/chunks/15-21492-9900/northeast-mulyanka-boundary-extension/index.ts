import type {Survey} from "../../../../../construction/observed-model";
import {owner as g1579956143} from "./g1579956143";
import {owner as g1579956393} from "./g1579956393";
import {owner as g1579956473} from "./g1579956473";
import {owner as g3904609490} from "./g3904609490";
import {owner as g3904679060} from "./g3904679060";
export {drawNorthBoundaryArchiveRoads,northBoundaryArchiveSource,northBoundaryArchiveBounds,northBoundaryArchiveMetrics,northBoundaryArchiveBoxes} from "./geometry";
import {owner as g1579955593} from "./g1579955593";
import {owner as g1579955633} from "./g1579955633";
import {owner as g1579956233} from "./g1579956233";
import {owner as g1579956283} from "./g1579956283";
import {owner as g1579956443} from "./g1579956443";
import {owner as g3904833690} from "./g3904833690";
import {owner as g4116870022} from "./g4116870022";
import {owner as g4123372412} from "./g4123372412";
import {owner as g4126255292} from "./g4126255292";
import {owner as g4346224796} from "./g4346224796";
import {owner as g4803897956} from "./g4803897956";
import {owner as g6457133202} from "./g6457133202";
import {owner as g6457133262} from "./g6457133262";
import {owner as g6457485902} from "./g6457485902";
import {owner as g6797723724} from "./g6797723724";
import {owner as g6798246714} from "./g6798246714";
import {owner as g6798539794} from "./g6798539794";
import {owner as g6798539804} from "./g6798539804";
import {owner as g6992596660} from "./g6992596660";
import {owner as g6992596670} from "./g6992596670";
import {owner as g1614431589} from "./g1614431589";
import {owner as g3904833800} from "./g3904833800";
import {owner as g4123372462} from "./g4123372462";
import {owner as g6457485892} from "./g6457485892";
import {owner as g6797723694} from "./g6797723694";
import {owner as g6797723704} from "./g6797723704";
import {owner as g6797723714} from "./g6797723714";
import {owner as g6798246774} from "./g6798246774";
import {owner as g6798539764} from "./g6798539764";
import {owner as g6992596550} from "./g6992596550";
import {owner as g3905193190} from "./g3905193190";
import {owner as g6798539734} from "./g6798539734";
export {drawNorthCorridorRoads,northCorridorSource,northCorridorBounds,northCorridorMetrics,northCorridorHouses} from "./corridor";

const owners=[g1579956143,g1579956393,g1579956473,g3904609490,g3904679060];
export const northBoundaryArchiveCards=owners.map(o=>o.card);
export function drawNorthBoundaryArchiveHouses(s:Survey,cell?:string,overview=false):number{
 return owners.reduce((n,owner)=>n+Number(owner.place(s,cell,overview)),0);
}
const corridorOwners=[g3905193190,g6798539734,g1614431589,g3904833800,g4123372462,g6457485892,g6797723694,g6797723704,g6797723714,g6798246774,g6798539764,g6992596550,g1579955593,g1579955633,g1579956233,g1579956283,g1579956443,g3904833690,g4116870022,g4123372412,g4126255292,g4346224796,g4803897956,g6457133202,g6457133262,g6457485902,g6797723724,g6798246714,g6798539794,g6798539804,g6992596660,g6992596670];
export const northCorridorCards=corridorOwners.map(o=>o.card);
export function drawNorthCorridorHouses(s:Survey,cell?:string):number{
 return corridorOwners.reduce((n,owner)=>n+Number(owner.place(s,cell)),0);
}
