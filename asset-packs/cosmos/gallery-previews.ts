import { spaceSystemExamples } from "./system/titles";

// Only display metadata belongs in the player. The gallery worker resolves
// the same names against its installed system and owns the actual layouts.
export default [
  {
    id: "space-system",
    name: "Cosmos",
    description: "Explore space scenes without terrain.",
    presets: spaceSystemExamples,
  },
] as const;
