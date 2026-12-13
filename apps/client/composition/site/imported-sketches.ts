import { residentRoomsCatalog } from "./resident-rooms.edition";
import { rootedHabitatCatalog } from "./rooted-habitat.edition";

/** Explicit grants for the ordinary imported-sketch author and aggregate
 * Site writer. Each digest also needs its own independently verified reader.
 * Do not infer authority from the reader table: some entries are read-only
 * or require their own measured session. The original sampled-rooms grant
 * remains separately deployed, as do Standard and every menu tool. */
export const importedSiteSketches: readonly string[] = Object.freeze([
  rootedHabitatCatalog,
  residentRoomsCatalog,
]);
