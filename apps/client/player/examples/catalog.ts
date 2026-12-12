import roofs from "./roofs.json?raw";
import current from "./current.json?raw";
import cove from "./cove.json?raw";
import orchard from "./orchard.json?raw";
import lanterns from "./lanterns.json?raw";
import school from "./school.json?raw";
import garden from "./garden.json?raw";
import market from "./market.json?raw";
import ridge from "./ridge.json?raw";
import port from "./port.json?raw";
import makers from "./makers.json?raw";
import coppice from "./coppice.json?raw";
import divide from "./divide.json?raw";
import commons from "./commons.json?raw";
import quays from "./quays.json?raw";
import estate from "./estate.json?raw";
import hollows from "./hollows.json?raw";
import terraces from "./terraces.json?raw";
import station from "./station.json?raw";
import shift from "./shift.json?raw";
import reach from "./reach.json?raw";
import boundary from "./boundary.json?raw";
import workspace from "./seated-workspace.json?raw";
import joinery from "./joinery.json?raw";
import workshop from "./workshop.json?raw";
import passage from "./passage.json?raw";
import upland from "./upland.json?raw";

/** Shipped portable inputs with presentation metadata only. The example ID
 * cannot reach the coordinator, influence provider selection or authorize a write. */
export interface PlayerExample {
  /** Stable UI selection identity across localizations. */
  readonly id: string;
  /** Increment when editing the declarative input. */
  readonly version: number;
  readonly title: string;
  /** Summarize what is actually available in the current installation. */
  readonly description: string;
  /** Exact source JSON including catalog digest, setting, seed and required extent. */
  readonly source: string;
}

/** Small, playable examples. A failed lock lookup disables generation of that
 * input until its dependencies are available. No fallback maps to a different pack. */
export const examples: readonly PlayerExample[] = [
  {
    id: "roofs",
    title: "Two roofs",
    description:
      "Exactly two houses in open country. No pins, no other buildings. Find where they settled.",
    version: 3,
    source: roofs,
  },
  {
    id: "current",
    title: "Beside the current",
    description: "One house in an unmarked woodland glade, right on the bank of a winding river.",
    version: 3,
    source: current,
  },
  {
    id: "cove",
    title: "Sheltered cove",
    description:
      "A mooring on a lake and two to five places to stay within two cells of its shore.",
    version: 3,
    source: cove,
  },
  {
    id: "orchard",
    title: "Orchard court",
    description:
      "One marked tree counts toward the orchard density. A central well and a reserved strip constrain the rest.",
    version: 3,
    source: orchard,
  },
  {
    id: "lanterns",
    title: "The last lantern",
    description:
      "Cool lights line a river. A single warm, traditional lamp marks an exact spot inland.",
    version: 3,
    source: lanterns,
  },
  {
    id: "school",
    title: "Field school",
    description:
      "Three to five outdoor workstations share a forest clearing. The supply shelf has a fixed address.",
    version: 3,
    source: school,
  },
  {
    id: "garden",
    title: "Rock garden",
    description:
      "Rest beside a 26-cell outcrop and stay at least three steps from a grove of trees.",
    version: 3,
    source: garden,
  },
  {
    id: "market",
    title: "Market day",
    description:
      "Market stalls need paths to one well. Keep the homes farther out among the trees.",
    version: 3,
    source: market,
  },
  {
    id: "ridge",
    title: "Ridge district",
    description:
      "A three-storey district with a density target surrounds a single ten-storey landmark.",
    version: 3,
    source: ridge,
  },
  {
    id: "port",
    title: "A forest port",
    description:
      "Moor a small fleet on the lake. Link lakeside storage and a riverside market to a meeting hall.",
    version: 3,
    source: port,
  },
  {
    id: "makers",
    title: "A place to make things",
    description:
      "With no objects specified, find somewhere to work and rest, with storage and a source of light.",
    version: 7,
    source: makers,
  },
  {
    id: "coppice",
    title: "The woodland crossing",
    description: "A secluded cabin, a footpath over water and an old well in a clearing.",
    version: 7,
    source: coppice,
  },
  {
    id: "divide",
    title: "High country",
    description: "Explore a highland camp within two cells of a lake, a river and a rocky ridge.",
    version: 7,
    source: divide,
  },
  {
    id: "commons",
    title: "Market commons",
    description: "A group of seven shelters and three stalls need paths to a single well.",
    version: 7,
    source: commons,
  },
  {
    id: "quays",
    title: "City on two banks",
    description:
      "Eleven houses share one district and need paths to a hall. A lodge stands across the river.",
    version: 7,
    source: quays,
  },
  {
    id: "estate",
    title: "House on the hill",
    description:
      "Explore a two-storey hall, its approach, garden seats and a detached guest house.",
    version: 7,
    source: estate,
  },
  {
    id: "hollows",
    title: "Three hollows",
    description: "Find a loop of paths between three rock entrances with a nearby field camp.",
    version: 7,
    source: hollows,
  },
  {
    id: "terraces",
    title: "Glass and greenery",
    description:
      "A modern district with a protected park, a public hall and a cluster of high-rises.",
    version: 7,
    source: terraces,
  },
  {
    id: "station",
    title: "Orbital relay",
    description:
      "A landing pad and work area share a technical outpost with a signal lamp and eight boulders.",
    version: 7,
    source: station,
  },
  {
    id: "boundary",
    title: "The far bank",
    description: "Two outposts, a winding crossing, a reserve for future use and scattered woods.",
    version: 7,
    source: boundary,
  },
  {
    id: "shift",
    title: "Shift change",
    description:
      "Connect a production hall, shop and apartments to a loading bay, public bus and private parking.",
    version: 2,
    source: shift,
  },
  {
    id: "reach",
    title: "Below the pines",
    description:
      "A riverside hamlet, a crossing in the inner valley, and a walk to an underground chamber on the forest edge.",
    version: 1,
    source: reach,
  },
  {
    id: "workshop",
    version: 2,
    title: "Two worktables",
    description:
      "Two assigned pairs of seats and one spare. Select either table to inspect its own group.",
    source: workshop,
  },
  {
    id: "seated-workspace",
    version: 1,
    title: "A seated workspace",
    description:
      "Ask for a place to work sitting down. The generator finds the pieces and checks the space.",
    source: workspace,
  },
  {
    id: "joinery",
    version: 2,
    title: "One seat turned away",
    description:
      "Four seats inherit oak and upholstery. One walnut chair faces away from its table.",
    source: joinery,
  },
  {
    id: "passage",
    version: 1,
    title: "Through the rock",
    description: "Walk beneath a low rock ceiling, turn back to the opening and look around.",
    source: passage,
  },
  {
    id: "upland",
    version: 1,
    title: "Upland traverse",
    description:
      "Follow the moving terrain window over two-metre relief with native contact checks.",
    source: upland,
  },
];
