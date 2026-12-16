import {
  battlePlanets,
  battleShips,
  type BattleEra,
  type BattleSide,
  type BattleShip,
  type BattlePlanetId,
} from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { supportsFlight } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
import { draw, utility, type Battle } from "./battle";
import type { SpaceSelection } from "../space-launch";

/** Small, closed scalar request. Neither typed UI callers nor other tabs
 * can supply occurrence IDs, health or a hand-picked unsupported roster. */
export interface BattleOptions {
  readonly observe?: boolean;
  readonly era: BattleEra;
  readonly side: BattleSide;
  readonly fighters: number;
  readonly capitals: number;
  readonly support: boolean;
  readonly scale: number;
  readonly difficulty: Battle["difficulty"];
}
/** @param title - Optional specific names follow the pack's type separator.
 * @returns Only the class name when the cast uses the drawing repeatedly. */
export function classLabel(title: string) {
  return title.split(" · ")[0] || title;
}

/** @param names - Display names in occurrence order.
 * @returns Separate class labels for repeated units, never multiple copies
 * of a uniquely named story ship. A lone named visitor keeps its full title. */
export function fleetLabels(names: readonly string[]) {
  return names.map((name, index) => {
    if (names.indexOf(name) === names.lastIndexOf(name)) return name;
    const n = names.slice(0, index + 1).filter((x) => x === name).length;
    return String(n).padStart(2, "0") + " · " + classLabel(name);
  });
}

export const factions: Record<BattleSide, string> = {
  republic: "Galactic Republic",
  separatists: "Separatist Alliance",
  empire: "Galactic Empire",
  rebels: "Rebel Alliance",
};
export const eras: Record<BattleEra, readonly [BattleSide, BattleSide]> = {
  republic: ["republic", "separatists"],
  empire: ["rebels", "empire"],
};
export const defaultRules: BattleOptions = {
  era: "republic",
  side: "republic",
  fighters: 8,
  capitals: 2,
  support: true,
  scale: 1,
  difficulty: "standard",
};
export const pilotRoster = battleShips.filter(
  (p) => p.role === "fighter" && supportsFlight("star-wars/" + p.id),
);

/** @param value - UI or untrusted handoff. @returns A supported, pack-authored backdrop. */
export function planetId(value: unknown): BattlePlanetId {
  const planet = battlePlanets.find((p) => p.id === value);
  if (!planet) throw RangeError("Unknown orbital backdrop.");
  return planet.id;
}

/** @param value - Explicit scalar choices. @returns Bounded copy with validated
 * era/faction pair, no exposure to inherited options or scenario injection. */
export function battleOptions(value: unknown): BattleOptions {
  if (
    !value ||
    typeof value !== "object" ||
    Object.getPrototypeOf(value) !== Object.prototype ||
    Object.keys(value).some(
      (x) => !["era", "side", "fighters", "capitals", "support", "scale", "difficulty", "observe"].includes(x),
    )
  )
    throw RangeError("Invalid fleet settings.");
  const { era, side, fighters, capitals, support, scale, difficulty, observe } = value as Record<
    string,
    unknown
  >;
  if (era !== "republic" && era !== "empire") throw RangeError("Unknown fleet era.");
  const found = eras[era].find((s) => s === side);
  if (
    !found ||
    (observe !== undefined && typeof observe !== "boolean") ||
    typeof fighters !== "number" ||
    !Number.isInteger(fighters) ||
    fighters < 2 ||
    fighters > 10 ||
    (capitals !== 1 && capitals !== 2) ||
    typeof support !== "boolean" ||
    typeof scale !== "number" ||
    !(scale >= 0.8 && scale <= 1.6) ||
    (difficulty !== "relaxed" && difficulty !== "standard" && difficulty !== "intense")
  )
    throw RangeError("Invalid faction, wing size or battle settings.");
  return { era, side: observe ? eras[era][0] : found, fighters, capitals, support, scale, difficulty, ...(observe && {observe}) };
}

/** @param options - Admitted setup. @param seed - Same seed as simulation.
 * @param pilot - First occurrence, with the user's own selected look.
 * @returns Installed profiles in stable slot order. The first large craft
 * always has an active role; a support capital can join in the second row.
 * Compact wings keep their three-model cooking budget. Larger wings use
 * more eligible silhouettes before any of them repeats. */
export function roster(options: BattleOptions, seed: number, pilot?: SpaceSelection): BattleShip[] {
  const { era, side, fighters, capitals, support } = options;
  const player = pilotRoster.find(
    (p) => p.side === side && p.era === era && pilot?.model === "star-wars/" + p.id,
  );
  const result: BattleShip[] = [];
  if (!options.observe) {
    if (!player) throw RangeError("Choose a fighter assigned to this era and faction.");
    result.push(player);
  }
  for (const [slot, faction] of eras[era].entries()) {
    const pool = battleShips.filter(
      (p) => p.side === faction && p.era === era && supportsFlight("star-wars/" + p.id),
    );
    function series(role: BattleShip["role"], n: number, salt: number) {
      const list = pool.filter((p) => p.role === role);
      const first = Math.floor(draw(seed, slot, salt) * list.length);
      const sorted = [...list.slice(first), ...list.slice(0, first)];
      if (role === "capital")
        sorted.sort((a, b) => Number(utility(a.duty)) - Number(utility(b.duty)));
      // A lower unit count still implies the old variety and assembly cost.
      // Larger wings unlock at most one additional source for each added
      // slot (seven → four, eight to ten → five), never a promised class
      // without a qualified drawing in this faction.
      const budget = role === "fighter" ? 3 + Math.min(2, Math.max(0, n - 6)) : 2;
      const span = Math.min(budget, sorted.length);
      for (let j = 0; j < n; j++) {
        const next = sorted[j % span];
        if (!next) throw RangeError("This fleet is missing an installed " + role + ".");
        result.push(next);
      }
    }
    series("capital", capitals, -12);
    series("fighter", fighters, -14);
    if (support && pool.some((p) => p.role === "other")) series("other", 1, -16);
  }
  return result;
}
