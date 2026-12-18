import {residentialThree} from "./residential-three";
import {creamBrickAnnex} from "./cream-brick-annex";
import {retailTwoA} from "./retail-two-a";
import {darkPitchedPavilion} from "./dark-pitched-pavilion";
import {facetedStreetDrum} from "./faceted-street-drum";
import {innerYardSmallVolume} from "./inner-yard-small-volume";
import {screenedEastVolume} from "./screened-east-volume";

/** Gallery/aggregate bridge. The game stream uses independent dynamic loads instead. */
export const southeastDraftOwners=[residentialThree,creamBrickAnnex,retailTwoA,darkPitchedPavilion,facetedStreetDrum,innerYardSmallVolume,screenedEastVolume] as const;
export const southeastDraftCards=southeastDraftOwners.map(owner=>owner.card);
