import type {SourceSeamOverride} from "../area/source-seam";
import bridge from "./sadovoe-ring-corridor/connector.generated.json";
import {eastTile,ringCentre,ringRoad,westTile} from "./sadovoe-ring-corridor/survey";

export const reviewedRingSeamCell=bridge.cell;
const cm=([e,n]:readonly [number,number])=>[Math.round(e*100),Math.round(n*100)] as const;
const [left,right]=[cm(ringCentre[2]),cm(ringCentre[3])];
/** The dated corridor already owns this precise seam, not every gap in
 * the same underlying road ID. Keep that delivered mesh authoritative. */
export const reviewedRingSeam:SourceSeamOverride=(f,a,b,[,end,start])=>
 f.kind==="road"&&f.id===ringRoad&&a===westTile&&b===eastTile&&
 end[0]===left[0]&&end[1]===left[1]&&start[0]===right[0]&&start[1]===right[1];
