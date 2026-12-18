import type {Survey} from "../../../../../construction/observed-model";
import {roadSign} from "../../../../../signs/public-street-signs";
import {publicSpeedLimit} from "../../../../../signs/public-speed-limit";
/** A street fixture, not a component of the adjacent tower. Two front-facing
 * exterior observations intersect on the verge; reverse views validate the
 * first station pair to <0.6 m. Do not bend or move road 13565979 to meet it. */
export const northeastTrafficPost={
 key:"ne-public-hump-20",cell:"x2-z2",enu:[247.99,207.24],yaw:169.7,road:"13565979",nearbyWalk:"10074322",
 frontal:["1408434087_648976354_23_1759222475","1408434570_648979465_23_1759222471"],
 reverse:["1408433437_648973379_23_1759222480","1408433162_648972379_23_1759222481"],
 quality:"September 2025 street-facing survey; approximate pole position; later oblique plate lettering not confirmed",
} as const;
/** Regional call supplies no cell; a streamed call supplies its current ENU key. */
export function drawNortheastTowerTrafficPost(d:Survey,cell?:string):number{
 const v=northeastTrafficPost;if(cell!==undefined&&cell!==v.cell)return 0;
 const [e,n]=v.enu,id="kondratovo.ne.street.hump20";
 roadSign(d,id+".hump","hump-board",e,n,v.yaw,true,3.02);
 publicSpeedLimit(d,id+".speed",e,n,v.yaw,2.38,20);return 1;
}
