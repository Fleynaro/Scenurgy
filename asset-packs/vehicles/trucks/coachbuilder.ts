/** Public fabrication entry point for regional coachbuilders. The rigid
 * ladder, axle stations, paint vocabulary and host motion contracts can be
 * shared without importing a showroom card or changing the freight recipe. */
export { Truck, Pen, type Paint, type V } from "./mesh";
export { chassis } from "./chassis";
export { body } from "./bodies";
export { construction } from "./construction";
export { trucksManifest } from "./catalog";
export { palette, finishID } from "./materials";
export { curveSamples } from "../fabrication/curves";
export { roadWheelsets } from "../fabrication/road-wheelsets";
export {
  roadSurvey,
  roadFinish,
  stagedRoadVehicle,
  type RoadLeaf,
} from "../fabrication/road-frame";
export { centerRoadVehicle } from "../fabrication/road-trial";
export { installedStock, within, hinge, articulate } from "../fabrication/showroom";
export type { SeatPort } from "../fabrication/chassis";
