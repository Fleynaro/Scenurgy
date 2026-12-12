import { installCirculation, installedCirculation } from "./catalog";
import { prepareCirculationSupplier } from "./suppliers";
import { rockWalkProvider } from "./rock-walk";
import { upperWalkProvider } from "./upper-walk";

/** An opt-in supply list, not a second planner. An installation may serve a
 * single shelter, a level path, a connected network, or none of them. Changing
 * an opening or elevation changes the corresponding supplier's artifact pin.
 * Never derive links from a command, a saved catalog digest or a player field. */
async function installTerraces() {
  const { pin } = await installedCirculation();
  const [halls, cuts] = await Promise.all([
    prepareCirculationSupplier("ridgeworks", "1.0.0", pin, [
      upperWalkProvider("ridgeworks", 1750),
      {
        ...upperWalkProvider("ridgeworks", -4500),
        id: "ridgeworks:offset",
        label: "Two-storey shelter with an upper exit at −4.50 m",
      },
    ]),
    prepareCirculationSupplier("terraces", "1.0.0", pin, [
      rockWalkProvider("terraces", 3000),
      {
        ...rockWalkProvider("terraces", 0),
        id: "terraces:level",
        type: "terraces:LevelRun",
        label: "Covered passage at local street grade",
      },
    ]),
  ]);
  return installCirculation(undefined, [halls, cuts]);
}

let installed: ReturnType<typeof installTerraces> | undefined;
/** @returns The separately selectable catalog; the stock lock and its
 * executable links remain the exact recipients of their own receipts. */
export const installedTerraceCirculation = () => (installed ??= installTerraces());
