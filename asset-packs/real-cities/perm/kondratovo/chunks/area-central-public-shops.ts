import type {Survey} from "../../../construction/observed-model";
import type {StudyHeightMode} from "../construction/surveyed-house";
import {shopBlueTwoFour} from "./15-21490-9903/surveyed-houses/shop-blue-two-four";
import {shopFiveOneHip} from "./15-21490-9903/surveyed-houses/shop-five-one-hip";
import {shopFiveAGrocer} from "./15-21490-9903/surveyed-houses/shop-five-a-grocer";
import {shopThreeBWood} from "./15-21490-9903/surveyed-houses/shop-three-b-wood";
import {shopThreeAGreen} from "./15-21490-9903/surveyed-houses/shop-three-a-green";
import {shopLowGreyKiosk} from "./15-21490-9903/surveyed-houses/shop-low-grey-kiosk";
import {shopBrownDisplay} from "./15-21491-9903/surveyed-houses/shop-brown-display";
import {shopBrownCornerKiosk} from "./15-21491-9903/surveyed-houses/shop-brown-corner-kiosk";

const shopping={
 "1580620164":shopBlueTwoFour,
 "105881347":shopFiveOneHip,
 "105883540":shopFiveAGrocer,
 "1580620244":shopThreeBWood,
 "105879489":shopThreeAGreen,
 "6546942802":shopLowGreyKiosk,
 "5065282076":shopBrownDisplay,
 "4164977929":shopBrownCornerKiosk,
} as const;
export const centralShopSourceIds=["1580620164","105881347","105883540","1580620244","105879489","6546942802","5065282076","4164977929"] as const;
export const centralShopByGroup:Readonly<Record<string,(typeof shopping)[keyof typeof shopping]|undefined>>=shopping;
const owners=centralShopSourceIds.map(id=>shopping[id]);
export const centralShopCards=owners.map(shop=>shop.card);
export function drawCentralShops(draw:Survey,mode:StudyHeightMode="panorama"){
 const results=owners.map(shop=>shop.place(draw,mode));
 return {
  centralShopBuildings:owners.length,
  centralShopVolumes:results.reduce((n,x)=>n+x.sourceVolumes,0),
  centralShopFacadeStations:results.reduce((n,x)=>n+x.facadeObservations,0),
  centralShopResidentialDoors:results.reduce((n,x)=>n+x.anchoredDoors,0),
 };
}
