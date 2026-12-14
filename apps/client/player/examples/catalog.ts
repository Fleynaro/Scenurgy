import { levelExamples } from "@scenurgy/levels-pack/examples";
import level1 from "./level-1.json?raw";
import level2 from "./level-2.json?raw";
import level3 from "./level-3.json?raw";
import level4 from "./level-4.json?raw";
import level5 from "./level-5.json?raw";
import level6 from "./level-6.json?raw";
import level7 from "./level-7.json?raw";
import level8 from "./level-8.json?raw";
import level9 from "./level-9.json?raw";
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
import wetBridgeSurvey from "./wet-bridge-survey.json?raw";
import fourDistricts from "./four-districts.json?raw";
import turningCourts from "./turning-courts.json?raw";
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
    version: 4,
    source: roofs,
  },
  {
    id: "current",
    title: "Beside the current",
    description: "One house in an unmarked woodland glade, right on the bank of a winding river.",
    version: 4,
    source: current,
  },
  {
    id: "cove",
    title: "Sheltered cove",
    description:
      "A mooring on a lake and two to five places to stay within two cells of its shore.",
    version: 4,
    source: cove,
  },
  {
    id: "orchard",
    title: "Orchard court",
    description:
      "One marked tree counts toward the orchard density. A central well and a reserved strip constrain the rest.",
    version: 4,
    source: orchard,
  },
  {
    id: "lanterns",
    title: "The last lantern",
    description:
      "Cool lights line a river. A single warm, traditional lamp marks an exact spot inland.",
    version: 4,
    source: lanterns,
  },
  {
    id: "school",
    title: "Field school",
    description:
      "Three to five outdoor workstations share a forest clearing. The supply shelf has a fixed address.",
    version: 4,
    source: school,
  },
  {
    id: "garden",
    title: "Rock garden",
    description:
      "Rest beside a 26-cell outcrop and stay at least three steps from a grove of trees.",
    version: 4,
    source: garden,
  },
  {
    id: "market",
    title: "Market day",
    description:
      "Market stalls need paths to one well. Keep the homes farther out among the trees.",
    version: 4,
    source: market,
  },
  {
    id: "ridge",
    title: "Ridge district",
    description:
      "A three-storey district with a density target surrounds a single ten-storey landmark.",
    version: 4,
    source: ridge,
  },
  {
    id: "port",
    title: "A forest port",
    description:
      "Moor a small fleet on the lake. Link lakeside storage and a riverside market to a meeting hall.",
    version: 4,
    source: port,
  },
  {
    id: "makers",
    title: "A place to make things",
    description:
      "With no objects specified, find somewhere to work and rest, with storage and a source of light.",
    version: 8,
    source: makers,
  },
  {
    id: "coppice",
    title: "The woodland crossing",
    description: "A secluded cabin, a footpath over water and an old well in a clearing.",
    version: 8,
    source: coppice,
  },
  {
    id: "divide",
    title: "High country",
    description: "Visit a lakeside camp and descend a gallery near the river and rocky ridge.",
    version: 9,
    source: divide,
  },
  {
    id: "commons",
    title: "Market commons",
    description: "A group of seven shelters and three stalls need paths to a single well.",
    version: 8,
    source: commons,
  },
  {
    id: "quays",
    title: "City on two banks",
    description:
      "Eleven houses share one district and need paths to a hall. A lodge stands across the river.",
    version: 8,
    source: quays,
  },
  {
    id: "estate",
    title: "House on the hill",
    description:
      "Explore a two-storey hall, its approach, garden seats and a detached guest house.",
    version: 8,
    source: estate,
  },
  {
    id: "hollows",
    title: "Three hollows",
    description: "Follow a loop of paths between three underground galleries and a field camp.",
    version: 9,
    source: hollows,
  },
  {
    id: "terraces",
    title: "Glass and greenery",
    description:
      "A modern district with a protected park, a public hall and a cluster of high-rises.",
    version: 8,
    source: terraces,
  },
  {
    id: "station",
    title: "Orbital relay",
    description:
      "A landing pad and work area share a technical outpost with a signal lamp and eight boulders.",
    version: 8,
    source: station,
  },
  {
    id: "boundary",
    title: "The far bank",
    description: "Two outposts, a winding crossing, a reserve for future use and scattered woods.",
    version: 8,
    source: boundary,
  },
  {
    id: "wet-bridge-survey",
    title: "Survey a river crossing",
    description:
      "Start with two dry road ends across a surveyed river, then paste and review a portable bridge requirement. Nothing is built across the river until approval.",
    version: 1,
    source: wetBridgeSurvey,
  },
  {
    id: "four-districts",
    title: "Four linked districts",
    description:
      "Four districts share a road spine: apartments, shops, and two quarters with distinct periods. Extend terrain in free flight to see the signed blocks.",
    version: 1,
    source: fourDistricts,
  },
  {
    id: "turning-courts",
    title: "The turning courts",
    description:
      "Enter from the street. A bookcase lines the hall, a staircase leads to a loop upstairs, and two curved passages end in round rooms.",
    version: 1,
    source: turningCourts,
  },
  {
    id: "shift",
    title: "Shift change",
    description:
      "Connect a production hall, shop and apartments to a loading bay, public bus and private parking.",
    version: 3,
    source: shift,
  },
  {
    id: "reach",
    title: "Below the pines",
    description:
      "Every home needs a path over the same river bridge to an underground chamber by the trees.",
    version: 2,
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
  ...[level1, level2, level3, level4, level5, level6, level7, level8, level9].map(
    (source, index) => {
      const example = levelExamples[index];
      if (!example) throw Error("Missing level metadata");
      return {
        id: "level-" + String(index + 1),
        version: 1,
        title: example.title,
        description: example.description,
        source,
      };
    },
  ),
];
