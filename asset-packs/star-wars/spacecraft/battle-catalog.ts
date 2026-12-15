/** Public, data-only Star Wars scenario catalog. No renderer, IO or hull imports. */
export { battleShips, flightLore, candidateShips } from "./battle/ships";
export type { BattleShip, BattleRole, BattleDuty, BattleSide, BattleEra, FlightLore } from "./battle/ships";
export { battlePlanets } from "./battle/planets";
export type { BattlePlanet, BattlePlanetId, OrbitSurface } from "./battle/planets";
