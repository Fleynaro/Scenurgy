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
    id: "workshop",
    version: 1,
    title: "Two worktables",
    description:
      "Two assigned pairs of seats and one spare. Select either table to inspect its own group.",
    source: workshop,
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
