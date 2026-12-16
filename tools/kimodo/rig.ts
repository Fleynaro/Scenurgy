import { writeFile } from "node:fs/promises";
import gallery from "../../asset-packs/characters/gallery";

const destination = process.argv[2];
if (!destination || process.argv.length !== 3) throw Error("Usage: rig.ts OUTPUT.json");

// Export the same Studio bind that Models builds from its first Human preset.
// Only the metre pivots and hierarchy cross into the offline authoring tool.
const human = gallery.find(({ id }) => id === "human");
const appearance = human?.presets?.[0];
if (!human || !appearance) throw Error("Missing Models Human preset");
const { rig } = await human.build(appearance.values);
if (!rig?.stature) throw Error("Models Human did not return a scaled rig");
await writeFile(destination, JSON.stringify({ stature: rig.stature, joints: rig.joints }) + "\n");
