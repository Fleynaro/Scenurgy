import { buildFlight, type FlightAsset } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { bindMechanisms } from "../../gallery/interactions/partition";
import type { SpaceRequest, SpaceSelection } from "../space-launch";
import { contactLod, type FlightLod } from "./flight-lod";
import { flightFormation, maxShips } from "./formation";
import { buildPilot, type Pilot } from "./pilot-asset";

/** Render-only data. Never let a different tessellation replace simulation bounds. */
export interface Appearance {
  readonly meshes: readonly GalleryMesh[];
  readonly engines: FlightAsset["engines"];
}

export type Hull = Pick<FlightAsset, "profile" | "half" | "center" | "pilot" | "hits"> &
  Appearance & {
    readonly lod?: FlightLod;
    readonly groups?: FlightAsset["groups"];
    readonly exhausts?: FlightAsset["exhausts"];
  };
export interface Fleet {
  readonly ships: readonly Hull[];
  readonly pilot?: Pilot;
}
export interface DetailRequest {
  readonly selection: SpaceSelection;
  readonly quality: SpaceRequest["quality"];
  readonly lod: FlightLod;
}

/** @param selection - Same ship, preset and customization across all bands.
 * @param quality - User's geometry budget; the most distant hulls only need Eco.
 * @param lod - Authored provider distance, not a GL decimation.
 * @returns Canonical asset in the ship builder's own coordinate frame. */
function drawing({ selection, quality, lod }: DetailRequest) {
  if (!selection.model.startsWith("star-wars/")) throw Error("Unknown spacecraft provider.");
  return buildFlight(selection.model.slice("star-wars/".length), {
    lod,
    geometry: lod === "far" ? "eco" : quality,
    damage: false,
    ...(selection.preset !== undefined && { preset: selection.preset }),
    ...(selection.values && { values: selection.values }),
  });
}

/** @param asset - Provider build, including engine circuits for this tessellation.
 * @returns Only the drawable streams, not the semantic and editing trees. */
function appearance({ model, engines }: FlightAsset): Appearance {
  const { meshes } = engines.length
    ? bindMechanisms({ meshes: model.meshes, emissionControls: engines })
    : model;
  return { meshes, engines };
}

/** @param request - One new band for one occurrence. @returns No new rigid proxy. */
export async function drawContact(request: DetailRequest) {
  return appearance(await drawing(request));
}

/** @param request - Player first, followed by independently placed contacts.
 * @returns One immutable body per occurrence, but initial detail selected using
 * the real spawn formation, so a large nearby craft never flashes its proxy.
 * Run in the assembly worker. Only draw an upgrade where the camera needs it.
 */
export async function buildFleet(request: SpaceRequest): Promise<Fleet> {
  if (request.contacts.length >= maxShips) throw RangeError("Choose up to six contacts.");
  const ships: Hull[] = [];
  const { quality } = request;
  for (const [i, selection] of [request.pilot, ...request.contacts].entries()) {
    const lod = i === 0 ? "near" : "far";
    const asset = await drawing({ selection, quality, lod });
    const { profile, center, half, hits, pilot } = asset;
    // Keep the same compact collision survey as before, regardless of
    // visual LOD. Only the player's frame has a mounted character.
    ships.push({
      profile,
      center,
      half,
      hits,
      lod,
      ...appearance(asset),
      ...(i === 0 && { groups: asset.groups, exhausts: asset.exhausts }),
      ...(i === 0 && pilot && { pilot }),
    });
  }
  const formation = flightFormation(
    ships.map((ship, i) => ({ ...ship, id: String(i) })),
    request.seed,
  );
  for (const [slot, selection] of request.contacts.entries()) {
    const index = slot + 1,
      ship = ships[index],
      pose = formation[index];
    if (!ship || !pose) throw Error("Missing flight contact.");
    const { x, y, z } = pose.position;
    // Spawn eye estimate only. The live view accounts for the boom, zoom and
    // actual viewport from the first frame, without ever moving these proxies.
    const lod = contactLod(Math.hypot(...ship.half), Math.hypot(x, y, z), 0.98);
    if (lod !== "far")
      ships[index] = { ...ship, ...(await drawContact({ selection, quality, lod })), lod };
  }
  return { ships, ...(ships[0]?.pilot && { pilot: await buildPilot(ships[0].pilot) }) };
}
