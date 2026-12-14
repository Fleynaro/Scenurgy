import { buildFlight, type FlightAsset } from "@scenurgy/star-wars-pack/spacecraft/flight";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { bindMechanisms } from "../../gallery/interactions/partition";
import type { SpaceRequest } from "../space-launch";
import { transfer } from "../worker-assembly";
import { buildPilot, type Pilot } from "./pilot-asset";

export type Hull = Pick<
  FlightAsset,
  "profile" | "half" | "center" | "pilot" | "hits" | "engines"
> & { readonly meshes: readonly GalleryMesh[] };
export interface Fleet {
  readonly ships: readonly Hull[];
  readonly pilot?: Pilot;
}
export type Response = { fleet: Fleet } | { error: string };

/** Only the chosen player's high-detail cockpit is occupied. Keep the
 * other hulls in provider Far, but measure collision proxies from the same
 * builds. Never clone full semantic, editing and inspection trees to GL. */
async function build(request: SpaceRequest): Promise<Fleet> {
  const ships: Hull[] = [];
  if (request.contacts.length > 6) throw RangeError("Choose up to six contacts.");
  for (const [i, selection] of [request.pilot, ...request.contacts].entries()) {
    if (!selection.model.startsWith("star-wars/")) throw Error("Unknown spacecraft provider.");
    const { profile, center, half, engines, pilot, hits, model } = await buildFlight(
      selection.model.slice("star-wars/".length),
      {
        lod: i === 0 ? "near" : "far",
        geometry: i === 0 ? request.quality : "eco",
        damage: false,
        ...(selection.preset !== undefined && { preset: selection.preset }),
        ...(selection.values && { values: selection.values }),
      },
    );
    // Emission is a separate circuit from paint, even if a provider has
    // grouped both into a single draw. Omit unused gallery-only controls.
    const { meshes } = engines.length
      ? bindMechanisms({ meshes: model.meshes, emissionControls: engines })
      : model;
    ships.push({
      profile,
      center,
      half,
      engines,
      hits,
      meshes,
      ...(i === 0 && pilot && { pilot }),
    });
  }
  return { ships, ...(ships[0]?.pilot && { pilot: await buildPilot(ships[0].pilot) }) };
}
const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async ({ data }: MessageEvent<SpaceRequest>) => {
  try {
    const fleet = await build(data);
    scope.postMessage({ fleet } satisfies Response, transfer(fleet));
  } catch (e) {
    scope.postMessage({
      error: e instanceof Error ? e.message : "Spacecraft build failed.",
    } satisfies Response);
  }
};
