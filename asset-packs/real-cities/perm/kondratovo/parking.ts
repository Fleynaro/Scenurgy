export {districtStreetEvidence} from "./area/street-evidence";
import {parkingAreas,parkingSlots} from "./chunks/15-21490-9903/street-observations";
import {northParkingSlots} from "./chunks/15-21490-9902/parking-karl-marx";
import {marketForecourtSlots} from "./chunks/15-21491-9903/market-forecourt";
import {brickSideParkingSlots} from "./chunks/15-21491-9903/brick-side-parking";
import {sadovoeFrontageParkingSlots} from "./chunks/15-21490-9903/streets/sadovoe-frontage";
import {sadovoeEastParkingSlots} from "./chunks/15-21490-9903/streets/sadovoe-east-parking";
import {scCourtParkingSlots} from "./chunks/15-21490-9903/drafts-south-central/streets/public-court-parking";
import {scShoulderParkingSlots} from "./chunks/15-21490-9903/drafts-south-central/streets/public-shoulder-parking";
import {northCentralParkingSlots} from "./chunks/15-21490-9902/north-central-draft/parking-seven";
import {northCentralEightParkingSlots} from "./chunks/15-21490-9902/north-central-draft/parking-eight";
import {northCentralFourParkingSlots} from "./chunks/15-21490-9902/north-central-draft/parking-four";
import {northwestPublicParkingSlots} from "./chunks/15-21490-9902/parking-public-verge-nw";
import {eightWestFrontageParkingSlots} from "./chunks/15-21490-9902/north-central-draft/parking-eight-west";
import {northwestEastApronParking} from "./chunks/15-21490-9903/streets/northwest-east-apron/survey";
import {mixedDriveParking} from "./chunks/15-21490-9903/streets/northwest-mixed-drive/survey";
import {krasavinskayaNorthParking} from "./chunks/15-21492-9900/krasavinskaya-north-frontage";
import {nativeHeading,nativePoint} from "./native-frame";
/** The survey DTO stays in east/up/north and clockwise geographic degrees.
 * Renderer/game consumers use the separately named, right-handed pose. Neither
 * emits a vehicle mesh. Area-only labels cannot be promoted to individual stalls. */
export const streetParking = {
 slots:[...krasavinskayaNorthParking,...parkingSlots,...northParkingSlots,...marketForecourtSlots,...brickSideParkingSlots,...sadovoeFrontageParkingSlots,...sadovoeEastParkingSlots,...northCentralParkingSlots,...northCentralEightParkingSlots,...northCentralFourParkingSlots,...scCourtParkingSlots,...scShoulderParkingSlots,...mixedDriveParking,...northwestEastApronParking,...eightWestFrontageParkingSlots,...northwestPublicParkingSlots.map(p=>({...p,autoPlace:false as const}))].map(s=>({...s,rendererPosition:nativePoint(s.position),rendererForward:nativeHeading(s.yawDegrees)})),
 areas:parkingAreas.map(a=>({...a,rendererPosition:nativePoint(a.position)})),
};
