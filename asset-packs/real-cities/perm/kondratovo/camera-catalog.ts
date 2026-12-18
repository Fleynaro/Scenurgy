import {geoPoint} from "./coords";import {cameraFromSurvey,type StageCamera} from "./native-frame";import {originalCamera} from "./reference/original-camera";
/** Public native viewpoints. A crop/preset only changes projection, never a physical object's pose.
 * Eastern street: photo-bearing pair toward #3/#4 from one common station; the wider group crop
 * deliberately spans both bearings. It is not a calibrated copy of a pre-existing photograph. */
const [east,north]=geoPoint(56.108878,57.975363);
const [groceryE,groceryN]=geoPoint(56.109889,57.975316);
const groceryCamera=[groceryE,2.2,groceryN,-56.2805,1.3389,49.8133,784/480] as const;
export const surveyViews={
 original:originalCamera,
 kiosk:cameraFromSurvey(-.8875559,2.2,-28.2898213,207.8546386,0,68,540/340),
 street:cameraFromSurvey(-6.745377,2.2,-119.394621,0,0,90,480/306),
 school:cameraFromSurvey(17.59,2.2,-129.089,267,6,77,480/306),
 parking:cameraFromSurvey(9,26,-28,272,-52,75,1.65),
 parkingSite:cameraFromSurvey(9,26,-28,272,-52,75,1.65),
 marketLawn:cameraFromSurvey(323.967734,2.2,-149.566510,25.16086,-6.5,48,784/480),
 cultureWestCrossing:cameraFromSurvey(262.25085758,2.2,-145.22732195,106.49,-11,80,784/480),
 eightWestVerge:cameraFromSurvey(61.891806568,2.2,-.77916177,-74.51881482,-4,62,784/480),
 sixAWestWalk:cameraFromSurvey(-5.62127,2.2,-86.65149,315.88,-10,89,784/480),
 fourNorthWalk:cameraFromSurvey(123.3105246,2.2,-9.57654224,261.533,-11,82,784/480),
 twentyTwoNorth:cameraFromSurvey(-138.98981,2.2,13.25631,155.7525,22,78,784/480),
 sixANorth:cameraFromSurvey(-80.53024,2.2,4.67866,164.6833,25,95,784/480),
 sadovoeOutbound:cameraFromSurvey(366.8295,2.2,-379.8909,279.7519,-11,84,784/480),
 sadovoeEast:cameraFromSurvey(336.5314,2.2,-377.4432,242.3803,-9,95,784/480),
 sadovoeSouth:cameraFromSurvey(244.2762,2.2,-369.7649,97.8179,-10,94,784/480),
 partialTwoG:cameraFromSurvey(336.4958,2.2,11.182,17.3336,6,53.0232,784/480),
 northeastTwo:cameraFromSurvey(334.7651,2.2,222.3230,135,3,63,784/480),
 northwestLogHip:cameraFromSurvey(-206.202,2.2,104.6999,9.5,6,46,784/480),
 eastOrange:cameraFromSurvey(336.4956,2.2,11.182,-81.77,6,36,784/480),
 centralX:cameraFromSurvey(402.9045,2.2,-160.4743,-128.67,-8,91,784/480),
 kamaArrow:cameraFromSurvey(396.517,2.2,-192.997,152.85,-15,92,784/480),
 marketForecourt:cameraFromSurvey(404.03699,2.2,-241.44543,-32.19,-14,90,784/480),
 marketForecourtDebug:cameraFromSurvey(404.03699,2.2,-241.44543,-32.19,-14,90,784/480),
 storeSideBays:cameraFromSurvey(375.6334,2.2,-238.5524,60.84,-13,92,784/480),
 northwestBlueRed:cameraFromSurvey(-174.3671,2.2,156.3775,-51,6,76,784/480),
 northwestGreen:cameraFromSurvey(-206.202,2.2,104.6999,-114.78,6,36,784/480),
 marketSignal:cameraFromSurvey(335.444738,2.2,-120.941615,103,.8,91,784/480),
 marketSignalWide:cameraFromSurvey(314.910188,2.2,-96.217539,132,-.6,51,784/480),
 kamaNewZebra:cameraFromSurvey(396.5171,2.2,-192.9971,-71.1396,-13,91,784/480),
 centralMouth:cameraFromSurvey(377.4021,2.2,-169.4983,102.1153,-12,90,784/480),
 northwestSeven:cameraFromSurvey(-147.8594,2.2,172.4147,-48,6,77,784/480),
 southCrossWhite:cameraFromSurvey(214.511,2.2,-367.094,95.36,-4.7,78,784/480),
 southCrossFaded:cameraFromSurvey(323.986,2.2,-381.008,71.38,-4.7,78,784/480),
 blueNorth:cameraFromSurvey(204.0659,2.2,222.8711,148.87,6,36,784/480),
 outerWest:cameraFromSurvey(-164.0881,2.2,-237.787,178,6,46,784/480),
 eastRoofs:cameraFromSurvey(402.9045,2.2,-160.4743,-6,5,68,784/480),
 darkPavilion:cameraFromSurvey(78.462,2.2,-133.095,-163.543,-2.51,27,784/480),
 westHousing:cameraFromSurvey(-221.83,2.2,-28.95,-49,4,80,784/480),
 garageStreet:cameraFromSurvey(55.678190,2.2,54.352489,60.3,3,69,16/9),
 grocer31:cameraFromSurvey(321.976,2.2,-403.841,-146.2100,-3.6116,48.7416,784/480),
 eastCafe:cameraFromSurvey(262.250857,2.2,-145.227322,38,-3.7,50,784/480),
 centralRetail:cameraFromSurvey(138.048279,2.2,-136.880246,142,2,62,16/9),
 centralKiosks:cameraFromSurvey(262.250857,2.2,-145.227322,216,3,74,16/9),
 kamaBrickRow:cameraFromSurvey(357.16298,2.2,-145.66548,32.336,-5.0586,101,784/480),
 kamaShops:cameraFromSurvey(323.968,2.2,-149.567,115,-1,91,784/480),
 kamaMarket:cameraFromSurvey(335.445,2.2,-120.942,101,-2,81,784/480),
 roof17:cameraFromSurvey(-23.019061,2.2,-337.138794,151.233696,8,39,784/480),
 grocery:cameraFromSurvey(...groceryCamera),
 twoA:cameraFromSurvey(278.4039859203,2.2,-132.8633570865,46.5520144,40.2369506,101,784/480),
 eastBlock:cameraFromSurvey(east,2.2,north,230,5,77,1.62),
 frontages:cameraFromSurvey(-165,145,-225,42,-37,75,1.55),
} as const;
export function fixedStreetCamera(view:unknown):StageCamera|undefined{
 return typeof view==="string"&&Object.prototype.hasOwnProperty.call(surveyViews,view)?surveyViews[view as keyof typeof surveyViews]:undefined;
}
