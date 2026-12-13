import type { SiteEditionLink } from "./editions";

/** Imported World drafts only. This digest names the full Standard roster
 * at release, except that the rooms slot admits sampled native bearing.
 * Neither a room count nor the existence of a graph selects an edition. */
export const sampledRoomsCatalog =
  "04f99cfa249bacf9c4c4fd85319be3b2a69776fbb6dfd1e042ae9201fb7fa84d";

// Use fixed, explicit versions even for suppliers untouched by the room.
// Adding tomorrow's default supplier must not invalidate a saved journal.
export const sampledRoomsCompanions = [
  ["blockstreet", "1.0.0"],
  ["built", "1.0.0"],
  ["civic-fixtures", "1.0.0"],
  ["district", "1.0.0"],
  ["feeder", "1.0.0"],
  ["feederbranches", "1.0.0"],
  ["fold", "1.0.0-4500.205.either"],
  ["furnish", "1.0.0"],
  ["habitat", "1.9.0"],
  ["hollow", "1.1.0"],
  ["karst", "1.2.0"],
  ["move", "1.0.0"],
  ["orientation", "1.0.0"],
  ["palette", "1.1.0"],
  ["parcelinfill", "1.0.0"],
  ["props", "1.0.0"],
  ["regional", "1.0.0"],
  ["rift", "1.2.0-4500.205.either.4850.38"],
  ["rural-fittings", "1.0.0"],
  ["station-fixtures", "1.0.0"],
  ["street-fixtures", "1.1.0"],
  ["streetfronts", "1.0.0"],
  ["streetjunctions", "1.0.0"],
  ["streetlanes", "1.0.0"],
  ["streetribbons", "1.0.0"],
  ["streetsections", "1.0.0"],
  ["traverse", "1.0.0"],
  ["urbanblocks", "1.0.0"],
  ["urbanpairs", "1.1.0"],
  ["urbanrims", "1.3.0"],
  ["utility-fixtures", "1.0.0"],
] as const;

/** @returns The same assembly on import, layout, packet read and Continue.
 * The installation helper discovers each exact version in current or
 * retained stock. The edition linker then verifies the aggregate digest. */
export async function loadSampledRooms() {
  const [{ installPinnedSiteProviders }, { sampledRooms }] = await Promise.all([
    import("../site-installation"),
    import("@scenurgy/levels-pack/site-stock"),
  ]);
  return installPinnedSiteProviders(sampledRoomsCompanions, [sampledRooms]);
}
export default [
  { catalog: sampledRoomsCatalog, load: loadSampledRooms },
] satisfies readonly SiteEditionLink[];
