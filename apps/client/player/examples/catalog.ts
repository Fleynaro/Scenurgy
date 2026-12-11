import makers from "./makers.json?raw";
import coppice from "./coppice.json?raw";
import divide from "./divide.json?raw";
import commons from "./commons.json?raw";
import quays from "./quays.json?raw";
import estate from "./estate.json?raw";
import hollows from "./hollows.json?raw";
import terraces from "./terraces.json?raw";
import station from "./station.json?raw";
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
    id: "makers",
    title: "A place to make things",
    description:
      "With no objects specified, find somewhere to work and rest, with storage and a source of light.",
    version: 1,
    source: makers,
  },
  {
    id: "coppice",
    title: "The woodland crossing",
    description: "A secluded cabin, a footpath over water and an old well in a clearing.",
    version: 1,
    source: coppice,
  },
  {
    id: "divide",
    title: "High country",
    description: "Follow the watershed between a lake, a river and a rocky ridge.",
    version: 1,
    source: divide,
  },
  {
    id: "commons",
    title: "Market commons",
    description: "Stalls share a public square with homes, lamps, a gathering place and a well.",
    version: 1,
    source: commons,
  },
  {
    id: "quays",
    title: "City on two banks",
    description:
      "Twelve buildings, a river, busy quays and a connected route to an outlying lodge.",
    version: 1,
    source: quays,
  },
  {
    id: "estate",
    title: "House on the hill",
    description:
      "Explore a two-storey hall, its approach, garden seats and a detached guest house.",
    version: 1,
    source: estate,
  },
  {
    id: "hollows",
    title: "Three hollows",
    description: "Find a loop of paths between three rock entrances with a nearby field camp.",
    version: 1,
    source: hollows,
  },
  {
    id: "terraces",
    title: "Glass and greenery",
    description:
      "A modern district with a protected park, a public hall and a cluster of high-rises.",
    version: 1,
    source: terraces,
  },
  {
    id: "station",
    title: "Orbital relay",
    description:
      "Build a landing site beside a research habitat with contrasting lighting in a stony landscape.",
    version: 1,
    source: station,
  },
  {
    id: "boundary",
    title: "The far bank",
    description: "Two outposts, a winding crossing, a reserve for future use and scattered woods.",
    version: 1,
    source: boundary,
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
    version: 1,
    title: "One seat turned away",
    description: "Inspect a trestle table and four upholstered seats. One walnut chair faces away.",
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
