import type {Ink} from "../../../../../construction/observed-model";
import selection from "./observed-ground.generated.json";

type Tag={finish:"compactedEarth"|"rolledGravel";vertices:readonly number[][]};
const scope=selection.cells as Readonly<Record<string,Readonly<Record<string,Tag>>>>;
export const southwestObservedGround=selection.segments;
/** Retain the current positions and winding. If another version of the road
 * moves even one vertex, an outdated evidence tag cannot repaint that mesh. */
export function southwestRoadInk(cell:string,index:number,triangle:readonly number[][]):Ink{
 const tag=scope[cell]?.[String(index)];
 if(!tag||!tag.vertices.every((p,i)=>p.length===triangle[i]?.length&&p.every((v,j)=>v===triangle[i]![j])))return "roadWingTarmac";
 return tag.finish==="rolledGravel"?"vergeDirtTread":"soil";
}
