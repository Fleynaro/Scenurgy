import type {XZ} from "../../../../../construction/observed-model";
import {piecewiseObservedRoof,type Plane} from "../../../construction/analytic-observed-roof";
import type {VerifiedSource} from "../../../construction/observed-frontage";

export const coreEaveM=8.77, wingEaveM=8.56, ridgeM=9.51,crownM=10.83;

/** The low zinc cap spans the exact archived courses. Four 2023/2025
 * exterior views put the front eave near the late 8-metre band, not the
 * nominal catalogue height. The shallow rear slope remains an estimate.
 * @param data Same immutable geometry used by the archive toggle. */
export function marketZincRoof(data:VerifiedSource):NonNullable<VerifiedSource["pitched"]>{
 const part=data.parts.find(p=>p.id==="105877242"),ring=part?.polys[0]?.rings[0];
 if(!part||!ring||ring.length!==14)throw Error("Keep the registered Krasavinsky main exterior");
 const [ua,za]=ring[7]!,[ub,zb]=ring[8]!,L=Math.hypot(ub-ua,zb-za),n:XZ=[(za-zb)/L,(ub-ua)/L];
 const bounds=ring.map(p=>(p[0]*n[0]+p[1]*n[1])/100),lo=Math.min(...bounds),hi=Math.max(...bounds);
 const k=(ridgeM-coreEaveM)/((hi-lo)/2);
 const planes:readonly Plane[]=[[k*n[0],k*n[1],coreEaveM-k*lo],[-k*n[0],-k*n[1],coreEaveM+k*hi]];
 return piecewiseObservedRoof(part,coreEaveM,planes);
}
