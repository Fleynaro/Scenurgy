import { cityBuildingGallery } from "./buildings";
import { cityRotundaGallery } from "./rotundas";
import { cityTerrainGallery } from "./terrain";
import { coruscantGallery } from "./coruscant";
import { jediTempleExteriorGallery } from "./landmarks/jedi-temple";
export { buildCoruscant, cityDefault, coruscantGallery, type CityRequest } from "./coruscant";
export { surveyDistrict } from "./coruscant/plan";
export {
  cityBuildingGallery,
  buildCityBuilding,
  buildSkyline,
  buildCityTower,
  towerProfile,
  type TowerProfile,
} from "./buildings";
export {
  cityRotundaGallery,
  buildCityRotunda,
  civicProfile,
  type RotundaProfile,
} from "./rotundas";
export { cityTerrainGallery, buildCityTerrain } from "./terrain";
export const cityCards = [
  coruscantGallery,
  cityBuildingGallery,
  cityRotundaGallery,
  cityTerrainGallery,
  jediTempleExteriorGallery,
] as const;
