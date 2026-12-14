import type { SpaceRequest } from "../space-launch";
import { transfer } from "../worker-assembly";
import { buildFleet, drawContact, type Fleet, type DetailRequest, type Appearance } from "./fleet";
export type { Fleet, Hull } from "./fleet";

export type Response = { fleet: Fleet } | { error: string };
export type DetailResponse = { visual: Appearance } | { error: string };

/** A one-shot build, for either launch or a single contact detail update.
 * Transfer the backing stores once, then release the worker's builder heap. */
const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async ({ data }: MessageEvent<SpaceRequest | DetailRequest>) => {
  try {
    const reply =
      "selection" in data ? { visual: await drawContact(data) } : { fleet: await buildFleet(data) };
    scope.postMessage(reply satisfies Response | DetailResponse, transfer(reply));
  } catch (e) {
    scope.postMessage({
      error: e instanceof Error ? e.message : "Spacecraft build failed.",
    } satisfies Response);
  }
};
