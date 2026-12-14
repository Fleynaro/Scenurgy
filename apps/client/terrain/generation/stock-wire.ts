import type { CoverForm, TreeDetail, TreeSpecies } from "@scenurgy/nature-pack/landscape";
import type { LandscapeWork } from "./landscape-wire";
import { isLandscapeSource } from "./landscape-wire";

/** One family, not one cell. Finest requests its actual representation and
 * all coarser fallbacks the same stock may need after a window handoff. */
interface StockDemand extends Omit<LandscapeWork, "kind" | "cell"> {
  readonly finest: TreeDetail;
  readonly stock: string;
}
export interface CanopyWork extends StockDemand {
  readonly kind: "terrain.canopy";
  /** Explicit presentation revision. Absent is the historical opaque stock. */
  readonly profile?: "nature:woodland-atlas/v1";
  readonly species: TreeSpecies;
}
export interface CoverWork extends StockDemand {
  readonly kind: "terrain.ground-stock";
  readonly form: CoverForm;
}

const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** @param value - Detached input. @returns The finite detail and recipe
 * conditions shared by both requests. Callers cannot choose a byte limit. */
function valid(value: Readonly<Record<string, unknown>>) {
  return (
    (value.finest === 0 || value.finest === 1 || value.finest === 2) &&
    typeof value.stock === "string" &&
    value.stock.length === 64 &&
    /^[0-9a-f]+$/u.test(value.stock) &&
    isLandscapeSource(value)
  );
}

/** @param value - Detached task. @returns True only for the original three
 * species; the established tree protocol never accepts ground stock. */
export function isCanopyWork(value: unknown): value is CanopyWork {
  return (
    record(value) &&
    value.kind === "terrain.canopy" &&
    (value.profile === undefined || value.profile === "nature:woodland-atlas/v1") &&
    (value.species === "spruce" || value.species === "oak" || value.species === "palm") &&
    valid(value)
  );
}

/** @param value - Detached task. @returns True for the four ground
 * families. An installed parent and the exact v4 digest are still required. */
export function isCoverWork(value: unknown): value is CoverWork {
  return (
    record(value) &&
    value.kind === "terrain.ground-stock" &&
    value.profile === undefined &&
    (value.form === "tuft" ||
      value.form === "sedge" ||
      value.form === "heath" ||
      value.form === "outcrop") &&
    valid(value)
  );
}
