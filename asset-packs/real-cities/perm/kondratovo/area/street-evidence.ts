import inventory from "./parking-regulators.generated.json";
import {nativePoint} from "../native-frame";
type GroundPosition=readonly [number,0,number];
const position=(a:readonly number[]):GroundPosition=>[a[0]!/100,0,a[1]!/100];
/** Raw evidence is not a spawn protocol. The map reports where PUBLIC availability and signal
 * regulation exist, not stall bearings/capacity, nor the surveyed location of a mast or head.
 * A label on an actual mapped parking polygon is associated by containment (including holes)
 * only; a nearby point on the other side of a pavement is deliberately not joined.
 * Polygon pieces remain in their geographic asset owners rather than being re-embedded here. */
export const districtStreetEvidence={
  frame:inventory.frame, areaId:inventory.areaId, sourceDigests:inventory.source,
  parkingLabels:inventory.labels.map(p=>({id:p.id,position:position(p.enCm),rendererPosition:nativePoint(position(p.enCm)),
    sourceRefs:p.refs,surfaceIds:"onSurface" in p?p.onSurface:[],source:"public-map-label" as const,capacity:null,heading:null})),
  parkingSurfaces:inventory.lots.map(l=>({id:l.id,pieces:l.pieces.map(v=>({sourceTile:v.tile,phase:v.phase,
    boundsMetres:v.boundsCm.map(n=>n/100)})),capacity:null,heading:null})),
  trafficControlPoints:inventory.signals.map(p=>({id:p.id,position:position(p.enCm),rendererPosition:nativePoint(position(p.enCm)),
    sourceRefs:p.refs,kind:"signalized-location" as const,headHeading:null,physicalMastPosition:null})),
};
