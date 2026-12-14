// Export family-specific names here. Generic names such as "defaults" and
// "parameters" stay scoped to their family when more vehicles are installed.
export {
  AutomobileBuilder,
  automobilesManifest,
  decodeAutomobileRecipe,
  linkAutomobile,
  type AutomobileRecipe,
  type CarParameters,
} from "./automobiles/index";
export {
  TruckBuilder,
  decodeTruckRecipe,
  linkTruck,
  trucksManifest,
  type TruckParameters,
  type TruckRecipe,
} from "./trucks";
export {
  BusBuilder,
  decodeBusRecipe,
  linkBus,
  busesManifest,
  type BusParameters,
  type BusRecipe,
} from "./buses";
export {
  AircraftBuilder,
  decodeAircraftRecipe,
  linkAircraft,
  aircraftManifest,
  type AircraftParameters,
  type AircraftRecipe,
} from "./aircraft";
export {
  TrainBuilder,
  buildConsist,
  planTrain,
  decodeTrainRecipe,
  linkTrain,
  trainsManifest,
  type TrainRequest,
  type TrainRecipe,
  type TrainParameters,
} from "./trains";
export {
  ShipBuilder,
  decodeShipRecipe,
  linkShip,
  shipsManifest,
  type ShipRecipe,
  type ShipParameters,
} from "./ships";
export {
  MotorcycleBuilder,
  decodeMotorcycleRecipe,
  linkMotorcycle,
  motorcyclesManifest,
  type MotorcycleParameters,
  type MotorcycleRecipe,
} from "./motorcycles";
