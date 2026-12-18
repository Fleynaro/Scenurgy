import type {PlanPoint} from "../../../coords";
import type {StreetFeature} from "../../../street-surface";
/** No surveyed bay polygon exists. Reconstruct the OUTLINE from the short public street's
 * recorded verge edge (north) and walking/ramp segment (south), corroborated by public
 * station pictures on both sides. The four car markers are *not* used to stretch a box.
 * The two back-verge polygons lie outside this strip and keep their original footprints. */
export function parkingBayOutline(objects:readonly StreetFeature[]):readonly PlanPoint[]|undefined {
 const lawn=objects.find(f=>f.id==="2515237"&&f.kind==="lawn")?.paths[0];
 const walk=objects.find(f=>f.id==="14280480"&&f.kind==="walk")?.paths[0];
 const road=objects.find(f=>f.id==="11852634"&&f.kind==="carriageway")?.paths[0];
 if(!lawn||!walk||!road||lawn.length<2||walk.length<2)return;
 // The actual southern lawn border was identified as edge 0→1, not a min/max fit.
 const nose=lawn[0]!,back=lawn[1]!,rearSouth=walk[walk.length-2]!,frontSouth=walk[walk.length-1]!;
 const xAt=(z:number)=>{for(let i=1;i<road.length;i++){const a=road[i-1]!,b=road[i]!;
   if(z>=Math.min(a[1],b[1])&&z<=Math.max(a[1],b[1])&&Math.abs(b[1]-a[1])>.001)return a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]);}return;};
 const xa=xAt(nose[1]),xb=xAt(frontSouth[1]);if(xa===undefined||xb===undefined)return;
 // Extend *only as underlap* to the authoritative centreline underneath the road:
 // this avoids a fake slit from uncertain road widths. It creates no extra visible lane.
 return [nose,back,rearSouth,frontSouth,[xb,frontSouth[1]],[xa,nose[1]]];
}