export {districtStreetEvidence} from "./area/street-evidence";
import {parkingAreas,parkingSlots} from "./chunks/15-21490-9903/street-observations";
import {nativeHeading,nativePoint} from "./native-frame";
/** The survey DTO stays in east/up/north and clockwise geographic degrees.
 * Renderer/game consumers use the separately named, right-handed pose. Neither
 * emits a vehicle mesh. Area-only labels cannot be promoted to individual stalls. */
export const streetParking = {
 slots:parkingSlots.map(s=>({...s,rendererPosition:nativePoint(s.position),rendererForward:nativeHeading(s.yawDegrees)})),
 areas:parkingAreas.map(a=>({...a,rendererPosition:nativePoint(a.position)})),
};
