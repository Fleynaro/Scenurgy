import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { siteVehicles } from "@scenurgy/vehicles-pack/site";
import {
  strataSitePack,
  cavernSitePack,
  traverseSitePack,
  regionalSitePack,
  riparianSitePack,
} from "@scenurgy/settlement-pack/specialists/input";
import { packs } from "../../settlement/promenade-session";

export const bytes = (s: string) => new TextEncoder().encode(s).length;
export const brief =
  "Проложи дорогу от родника до убежища через дальний мост. На полуострове посади рощу, оставь точечное исключение.";
/** Explicit diagnostic composition only. Never add this list to the player,
 * worker registration or the historical catalog selector from a test. */
export const suppliers = [
  ...packs,
  strataSitePack,
  siteBuildings,
  siteVehicles,
  cavernSitePack,
  traverseSitePack,
  riparianSitePack,
  regionalSitePack,
];
