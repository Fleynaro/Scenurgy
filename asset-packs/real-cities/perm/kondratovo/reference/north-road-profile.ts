import {kioskForecourt} from "../chunks/15-21490-9902/kiosk-forecourt-outline";
import type {PlanPoint} from "../coords";
import type {StreetFeature} from "../street-surface";
/** An ordinary vector crosswalk is the route of a PEDESTRIAN from pavement to
 * pavement, not the rectangular footprint of the paint. The original, registered
 * picture shows fifteen worn strips, white at both ends. Retain the exact 9.845 m
 * reference line including its two approaches and set a separate paint interval
 * within it. These offsets are visual estimates, not provider lane measurements. */
export const anchorPaint={sourceId:"711474",trimStart:.045,trimEnd:.774,bandCount:15,
 extent:2.91,white:[.525,.506,.469],ochre:[.504,.437,.299]} as const;
/** Interpolate easting along an existing vector at a given world northing;
 * neither the survey path nor its vertices are adjusted. */
export function eastAt(path:readonly PlanPoint[],z:number):number|undefined{
 for(let i=1;i<path.length;i++){const a=path[i-1]!,b=path[i]!,dz=b[1]-a[1];
  if(Math.abs(dz)>.001 && z>=Math.min(a[1],b[1])-.001 && z<=Math.max(a[1],b[1])+.001)
    return a[0]+(b[0]-a[0])*(z-a[1])/dz;
 }
 return undefined;
}
/** The east pavement is flush alongside this street, unlike the parking pockets on
 * the west. Its near edge gives better evidence of carriageway width than pretending
 * the full pedestrian line (which also includes sidewalks) is driving asphalt. */
export function anchorLaneWidth(objects:readonly StreetFeature[]):number|undefined{
 const road=objects.find(f=>f.id==="11852634")?.paths[0],walk=objects.find(f=>f.id==="2104640")?.paths[0];
 if(!road||!walk)return; const z=walk.at(-1)![1],xr=eastAt(road,z),xw=eastAt(walk,z);
 return xr!==undefined&&xw!==undefined?2*(xw-.875-xr):undefined;
}
/** Unmarked roadside apron occupies the gap between the two known longitudinal
 * alignments SOUTH of the rounded lawn peninsula. The outer boundary is an
 * estimate from the observed pavement and sidewalk, not individual parking stalls.
 * No cars nor spawning instructions are supplied by the pavement builder. */
export function anchorApron(objects:readonly StreetFeature[]):readonly PlanPoint[]|undefined{
 const nose=objects.find(f=>f.id==="1850470")?.paths[0], road=objects.find(f=>f.id==="11852634")?.paths[0],
       rear=objects.find(f=>f.id==="14280480")?.paths[0];
 if(!nose||!road||!rear)return;
 const a=nose[0]!,b=nose.at(-1)!,kioskEast=kioskForecourt[0]!,kioskWest=kioskForecourt.at(-1)!;
 const rearN=eastAt(rear,a[1]),rearS=eastAt(rear,kioskWest[1]);
 if(rearN===undefined||rearS===undefined||eastAt(road,kioskEast[1])===undefined)return;
 // b..a is a real lawn edge. End at the observed northern paver island, not 21m beyond it
 // at the arbitrary display crop. The longitudinal walk's street-side edge is 0.875m
 // from its centreline. No parking surface extends through the street travel lane.
 return [b,a,[rearN+.875,a[1]],[rearS+.875,kioskWest[1]],kioskWest,kioskEast];
}
