import { parseLocalId } from "@scenurgy/contracts";
import type { Instance, PageInput } from "../contracts";
import { boundsOf, inBounds } from "../core";
import { expand, touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners } from "./metric";
import { parkingSuffix, type YardParkingPlan } from "./yard-parking";

/** An optional pair of welded mesh panels, not a wall. The planner has
 * already admitted the 14cm strip, two grass footings and clear vehicle end. */
export function yardParkingEdge(lot: Parcel, input: PageInput, plan: YardParkingPlan): Instance | undefined {
  const edge=plan.fence;
  if (!edge||!inBounds(input.bounds,edge.at)||
      (input.crop&&!touches(input.crop,expand(boundsOf(corners(edge.at,lot.yaw,edge.width,0.14)),0.01)))) return;
  const ps:number[]=[], ids:number[]=[];
  const bar=(x:number,y:number,z:number,w:number,h:number,d:number)=>{
    const f=ps.length/3;
    for(const [a,b,c] of [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
      [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]) ps.push(x+a!*w/2,y+b!*h/2,z+c!*d/2);
    for(const i of [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5])
      ids.push(f+i);
  };
  const wing=edge.width/2, inner=wing-0.056;
  for(const x of [-inner,0,inner]) bar(x,0.50,0,0.065,1.09,0.064);
  for(const y of [0.13,1.02]) bar(0,y,0,2*inner,0.035,0.039);
  const columns=input.lod===0?33:input.lod===1?19:7;
  const rows=input.lod===0?9:input.lod===1?6:3;
  const gauge=input.lod===0?0.008:input.lod===1?0.012:0.021;
  for(let k=1;k<columns;k++) {
    const x=inner*(2*k/columns-1);
    if(Math.abs(x)<0.047) continue;
    bar(x,0.575,gauge*0.25,gauge,0.89,gauge);
  }
  for(let k=1;k<rows;k++) bar(0,0.13+0.89*k/rows,-gauge*0.25,2*inner,gauge,gauge);
  const part=parseLocalId("welded-yard-boundary","/fence");
  return {
    id:lot.id+parkingSuffix+":mesh-edge",source:lot.source,classId:"fence",
    providerId:"base.yard-parking-edge",at:{...edge.at,y:edge.y},yaw:lot.yaw,
    context:input.contextAt(edge.at),params:{layout:"welded-parking-edge",width:edge.width,height:1.09},
    meshes:[{part,material:"yard-welded-green",metallic:0.26,roughness:0.70,
      color:[0.114,0.26,0.145],positions:new Float32Array(ps),indices:new Uint32Array(ids),
      surfaces:[{part,slot:part,firstIndex:0,indexCount:ids.length}]}],
  };
}
