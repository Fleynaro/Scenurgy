import {type Survey} from "../../../../../construction/observed-model";
import {measuredFoliage,type CrownKnot} from "../../../../../construction/foliage-envelope";
import {bar} from "./equipment";
type PublicBand={readonly site:"209585"|"209586";readonly key:string;readonly lawn:string;readonly knots:readonly CrownKnot[];readonly fork?:number};
/** Reprojected across the public August 2023 street views. These are envelopes of
 * observed crowns, not a census of individual trees/species. Each profile is confined
 * to its own archived lawn, not a randomly generated line inside the play footprint.
 * Two nearer western silhouettes projected into the current road centreline within
 * 0.8 m. Their positions remain unresolved, so no trunk is inserted in that lane. */
export const publicYardBands:readonly PublicBand[]=[
 {site:"209585",key:"nearShoulder",lawn:"2515240",knots:[[-77.5,-39.55,.53,1.58,.2],[-76.55,-39.45,.95,2.77,.27],[-74.65,-39.65,1.15,3.04,.26],[-73.22,-39.85,.85,2.80,.24],[-71.6,-40,.40,1.51,.22]]},
 {site:"209585",key:"nearWestShrub",lawn:"2515240",knots:[[-84.2,-38.9,.38,1.24,.15],[-83.4,-38.96,.79,2.23,.18],[-82.6,-39.05,.82,2.48,.17],[-81.8,-39.16,.45,1.44,.19]]},
 {site:"209585",key:"rearGarden",lawn:"4708165",fork:2,knots:[[-76.4,-51.1,.45,2.9,.48],[-74.6,-50.85,1.39,4.0,.62],[-72.3,-50.5,1.66,4.48,1.12],[-70.6,-50.55,1.42,3.94,.76],[-68.4,-50.9,.48,2.62,.49]]},
 {site:"209586",key:"westRound",lawn:"3689233",fork:1,knots:[[-184.8,-43.05,.53,3.8,1.12],[-183.8,-43.2,1.5,6.12,1.28],[-182.65,-43.48,1.64,6.39,1.37],[-181.55,-43.7,.50,3.64,.95]]},
 {site:"209586",key:"middleLow",lawn:"3689233",fork:2,knots:[[-180.1,-43.73,.42,2.91,.73],[-178.8,-43.85,1.32,4.57,1.04],[-177.3,-43.95,1.42,5.67,1.25],[-175.9,-44.3,.51,3.31,.61]]},
 {site:"209586",key:"eastTall",lawn:"3689233",fork:2,knots:[[-169.9,-44.55,.58,4.66,1.06],[-168.55,-44.7,1.35,6.52,1.25],[-166.85,-44.82,1.51,7.36,1.43],[-165.25,-44.96,1.43,6.54,1.12],[-163.25,-45.14,.42,3.51,.95]]}
];
export function drawNorthwestPlayPlanting(s:Survey,site:PublicBand["site"]){
 for(const b of publicYardBands)if(b.site===site){const id="nw.play.s"+site+".plants."+b.key;
  measuredFoliage(s,id,b.knots,"cool");
  if(b.fork!==undefined){const [x,z,,,base]=b.knots[b.fork]!;
   bar(s,id+".stem","publicCourtyardTree","bark",[x,.072,z],[x+.07,base+.42,z-.13],.083);
   if(s.lod!=="far")for(const sign of [-1,1])bar(s,id+".fork","courtyardTreeFork","bark",[x+.025,base*.74,z-.04],[x+sign*.56,base+.92,z+sign*.29],.042);
  }
 }
}

