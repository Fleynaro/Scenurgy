/** Shared surface, kinematic and inspection contracts for coachbuilders
 * outside Vehicles. This entry point does not register any showroom cards. */
export { Car, Pen, type Paint, type V } from "./mesh";
export { type CoachSurvey, previewCabinDatums } from "./layout";
export { body } from "./body";
export { wheels } from "./wheels";
export { glazedShell, glasshouse, type Canopy } from "./cabin";
export { mirrors, loft } from "./cabin-fittings";
export { doorBays } from "./side-doors";
export { steeringColumn, seatStation } from "./boarding";
export { side, deck } from "./coachwork";
export { serviceDefaults } from "./service-settings";
export { well, carMechanisms } from "./service-bays";
export { numberPlate } from "./fascia";
export { palette, finishID } from "./materials";
export { curveSamples } from "../fabrication/curves";
export { carRunningGear } from "./running-gear";
export { construction } from "./builder";
export { automobilesManifest } from "./catalog";
export { serviceTypes } from "./preview";
export { interiorTypes } from "./cabin-interior";
export { defaults, type CarParameters } from "./parameters";
