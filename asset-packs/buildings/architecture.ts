/** Public, renderer-free building stock shared by regional architecture packs.
 * All inputs are local to a single survey. No registry or gallery is imported. */
export { compileBuilding, type BuildingSurvey } from "./construction";
export { bookGate, publishBuildingMotion } from "./houses/gallery-motion";
export { houseRoofSection } from "./houses/roof/section";
export { apertures, type WindowProgram } from "./surface";
export { buildingDamage } from "./fracture";
export {
  apartmentCourse,
  commercialCourse,
  houseCourse,
  industrialCourse,
  housingTier,
} from "./courses";
export { fitWell, flight } from "./houses/interior/flight";
