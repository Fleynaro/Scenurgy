import type { TreeDetail, TreeSpecies } from "@scenurgy/nature-pack/landscape";
import type { LandscapeWork } from "./landscape-wire";
import { isLandscapeSource } from "./landscape-wire";

/** A bounded one-family job. `finest` requests that representation and
 * the coarser shells a resident may need when a signed window recentres. */
export interface CanopyWork extends Omit<LandscapeWork, "kind" | "cell"> {
  readonly kind: "terrain.canopy";
  readonly species: TreeSpecies;
  readonly finest: TreeDetail;
  readonly stock: string;
}

const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** @param value - Detached input. @returns True only for a finite catalog of
 * forms and schedules tied to an existing landscape. No executable callbacks. */
export function isCanopyWork(value: unknown): value is CanopyWork {
  return (
    record(value) &&
    value.kind === "terrain.canopy" &&
    (value.species === "spruce" || value.species === "oak" || value.species === "palm") &&
    (value.finest === 0 || value.finest === 1 || value.finest === 2) &&
    typeof value.stock === "string" &&
    value.stock.length === 64 &&
    /^[0-9a-f]+$/u.test(value.stock) &&
    isLandscapeSource(value)
  );
}
