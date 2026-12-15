/**
 * Data-only catalogue. The vector editor must be able to link into the game
 * shell without pulling even a lazy edge to the vehicle or character packs.
 * A game owns a route and its control hints, never a world-generation branch.
 */
export interface GameDescriptor {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly href: string;
  readonly controls: readonly string[];
}

export const driveGame: GameDescriptor = {
  id: "drive",
  title: "Test drive",
  description: "Drive a car, motorcycle, truck or bus through cities and open country.",
  href: "/games.html?game=drive",
  controls: [
    "W / ↑ · Accelerate",
    "S / ↓ · Brake, then reverse",
    "A D / ← → · Steer",
    "Space · Handbrake",
    "Mouse · Look around (drag if unavailable)",
    "Ctrl + drag / ± · Zoom",
    "Home · Recenter",
    "C · Chase, cockpit, hood, overhead",
    "R · Find a safe start",
    "Esc · Release mouse and pause",
  ],
};

export const spaceGame: GameDescriptor = {
  id: "space",
  title: "Space flight",
  description: "Choose a Star Wars spacecraft and explore an open practice arena.",
  href: "/games.html?game=space",
  controls: [
    "W · Thrust",
    "A D · Roll",
    "S / Space · Brake to stop",
    "Shift · Boost",
    "Mouse / drag · Steer · hold Z for free look · Home to recenter",
    "F / Click · Fire blaster",
    "C · Change view",
    "R · Restart flight",
    "Esc · Release mouse and pause",
  ],
};

export const cityGame: GameDescriptor = {
  id: "city",
  title: "City sandbox",
  description: "Walk through the city, pick a parked car near your start and take it for a drive.",
  href: "/games.html?game=city",
  controls: [
    "W A S D / arrows · Walk",
    "Shift · Run",
    "Space · Jump on foot",
    "F · Enter at either front door or exit",
    "Q · Equip or stow Pulse tool",
    "Click / Enter · Pulse · T · Recharge",
    "W A S D / Space · Drive or handbrake",
    "Mouse / drag · Look around",
    "C · Change driving view",
    "R · Return to the start",
    "Esc · Pause",
  ],
};

export const games: readonly GameDescriptor[] = [driveGame, cityGame, spaceGame];

/**
 * @param search - Query portion of the Games URL, never a script or module path.
 * @returns The explicitly installed game or no selection for the catalogue.
 * Reject ambiguous and removed routes instead of launching a different game.
 */
export function selectedGame(search: string): GameDescriptor | undefined {
  const keys = new URLSearchParams(search).getAll("game");
  if (keys.length === 0) return undefined;
  const game = games.find(({ id }) => id === keys[0]);
  if (!game || keys.length !== 1) throw RangeError("Choose one installed game.");
  return game;
}
