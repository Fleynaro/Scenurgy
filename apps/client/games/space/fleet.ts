import { hullIcon,type HullIcon } from "./instruments/panel-silhouette";
import { panelOwner } from "./instruments/panel-geometry";
import { buildContactShell, type ContactShell } from "./contact-shell";
import { buildFlight, type FlightAsset } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { lightDrawing, type StationLight } from "./fixtures/lights";
import type { SpaceRequest, SpaceSelection } from "../space-launch";
import { contactLod, type FlightLod } from "./flight-lod";
import { castBattle, deployment } from "./battle-fleet";
import { battleLimit, pilotSlot, utility, type Battle } from "./battle";
import { maxShips } from "./formation";
import { buildPilot, type Pilot } from "./pilot-asset";

/** Render-only data. Never let a different tessellation replace simulation bounds. */
export interface Appearance {
  /** Exact builder-local seat marker. No character, hull survey or controls. */
  readonly station?: FlightAsset["pilot"];
  readonly meshes: readonly GalleryMesh[];
  readonly engines: FlightAsset["engines"];
  /** Already partitioned, only for the installed visual revision. */
  readonly stationLights?: readonly StationLight[];
  readonly exhausts?: FlightAsset["exhausts"];
}

export type Hull = Pick<FlightAsset, "profile" | "half" | "center" | "pilot" | "hits" | "boarding"> &
  Appearance & {
    readonly contactShell?: ContactShell;
    readonly lod?: FlightLod;
    readonly groups?: FlightAsset["groups"];
    /** From the stable survey, never from the currently displayed distance. */
    readonly fixtures?: FlightAsset["fixtures"];
  };
export interface Fleet {
  readonly ships: readonly Hull[];
  readonly instrumentIcons?: Readonly<Record<string,HullIcon>>;
  readonly battle?: Battle;
  readonly pilot?: Pilot;
}
export interface DetailRequest {
  /** Private presentation contract; never accepted from a launch payload. */
  readonly namedDrives?: boolean;
  readonly selection: SpaceSelection;
  readonly quality: SpaceRequest["quality"];
  readonly lod: FlightLod;
}

/** @param selection - Same ship, preset and customization across all bands.
 * @param quality - User's geometry budget; the most distant hulls only need Eco.
 * @param lod - Authored provider distance, not a GL decimation.
 * @returns Canonical asset in the ship builder's own coordinate frame. */
function drawing({ selection, quality, lod }: DetailRequest, occupiedCockpit=false) {
  if (!selection.model.startsWith("star-wars/")) throw Error("Unknown spacecraft provider.");
  return buildFlight(selection.model.slice("star-wars/".length), {
    lod,
    geometry: lod === "far" ? "eco" : quality,
    damage: false,
    occupiedCockpit,
    ...(selection.preset !== undefined && { preset: selection.preset }),
    ...(selection.values && { values: selection.values }),
  });
}

/** @param asset - Provider build, including engine circuits for this tessellation.
 * @param namedDrives - Opt in only for per-occurrence fleet lights.
 * @returns Only the drawable streams, not the semantic and editing trees. */
function appearance({ model, engines, exhausts, fixtures }: FlightAsset, namedDrives = false): Appearance {
  return { ...lightDrawing(model.meshes, engines, namedDrives ? fixtures : undefined), exhausts };
}

/** @param request - One new band for one occurrence. @returns No new rigid proxy. */
export async function drawContact(request: DetailRequest) {
  const asset = await drawing(request);
  return { ...appearance(asset, request.namedDrives), ...(request.lod === "near" && asset.pilot && { station:asset.pilot }) };
}

/** @param request - Player first, followed by independently placed contacts.
 * @returns One immutable body per occurrence, but initial detail selected using
 * the real spawn formation, so a large nearby craft never flashes its proxy.
 * Run in the assembly worker. Only draw an upgrade where the camera needs it.
 */
export async function buildFleet(request: SpaceRequest): Promise<Fleet> {
  if (request.contacts.length >= (request.battle ? battleLimit : maxShips))
    throw RangeError("Too many spacecraft.");
  // A battle roster uses the same default look for repeated NPC drawings.
  // Build and transfer immutable arrays only once; all mutable scores, detail
  // revisions, materials and root transforms remain occurrence-local.
  const far = new Map<string, Hull>();
  const ships: Hull[] = [];
  const { quality } = request;
  const occupied = pilotSlot(request.battle);
  for (const [i, selection] of [request.pilot, ...request.contacts].entries()) {
    const lod = i === occupied ? "near" : "far";
    const shared = i !== occupied && request.battle ? far.get(selection.model) : undefined;
    if (shared) {
      ships.push(shared);
      continue;
    }
    const asset = await drawing({ selection, quality, lod }, i === occupied);
    const { profile, center, half, hits, pilot } = asset;
    // The player renders Near but all large-body contact stock is authored Far.
    const large = request.contacts.length > 0 && Math.max(...half) >= 64;
    const survey = large && i === occupied ? await drawing({ selection, quality, lod: "far" }) : asset;
    // Keep the same compact collision survey as before, regardless of
    // visual LOD. Only the player's frame has a mounted character.
    const hull: Hull = {
      profile,
      ...(asset.boarding && { boarding: asset.boarding }),
      ...(large && { contactShell: buildContactShell(survey.model.meshes.filter((mesh) => !mesh.nonSolid), center, half) }),
      center,
      half,
      hits,
      lod,
      ...appearance(asset, !!request.battle && !!survey.fixtures?.length),
      ...(request.battle && survey.fixtures?.length && { fixtures: survey.fixtures }),
      ...((i === occupied || request.battle) && { groups: asset.groups }),
      ...(i === occupied && pilot && { pilot }),
    };
    ships.push(hull);
    if (i !== occupied && request.battle) far.set(selection.model, hull);
  }
  const plan = castBattle(request, ships);
  const formation = deployment(ships, request.seed, plan, request.hangarApproach);
  // One real, unoccupied station per side is ready at the first cut. Never
  // invent a viewpoint in a droid hull or put every NPC on the Near budget.
  const stations = new Set<boolean>();
  const cooked = new Map<string, Appearance>();
  for (const [index, selection] of [request.pilot,...request.contacts].entries()) {
    if (index === occupied) continue;
    const ship = ships[index],
      pose = formation[index];
    if (!ship || !pose) throw Error("Missing flight contact.");
    const { x, y, z } = pose.position;
    // Spawn eye estimate only. The live view accounts for the boom, zoom and
    // actual viewport from the first frame, without ever moving these proxies.
    const part = plan?.parts[index];
    const standby = plan?.observe && part && !part.capital && !utility(part.duty)
      && ship.profile.cockpit && !stations.has(part.ally);
    const lod = standby ? "near" : plan?.observe ? "far" :
      contactLod(Math.hypot(...ship.half), Math.hypot(x, y, z), 0.98);
    if (lod !== "far") {
      const key = selection.model + ":" + lod;
      const visual = cooked.get(key) ?? (await drawContact({
        selection, quality, lod, ...(ship.fixtures && { namedDrives: true }),
      }));
      if (request.battle) cooked.set(key, visual);
      if (standby && visual.station) stations.add(part.ally);
      ships[index] = { ...ship, ...visual, lod };
    }
  }
  const battle = castBattle(request, ships);
  // Prepare silhouettes only for flights with authored functional glass. A fleet of
  // repeated drawings shares one 48x48 mask per actual registered hull type.
  const icons: Record<string,HullIcon> = {};
  if(occupied !== undefined && ships[occupied]?.meshes.some(m => panelOwner(m.part) || m.surfaces?.some(s => panelOwner(s.sourcePart ?? s.part))))
    for (const hull of ships) icons[hull.profile.id] ??= hullIcon(hull.meshes,hull.center,hull.half);
  return {
    ...(Object.keys(icons).length > 0 && {instrumentIcons: icons}),
    ships,
    ...(battle && { battle }),
    ...(ships[0]?.pilot && { pilot: await buildPilot(ships[0].pilot) }),
  };
}
