import type { Dials } from "../catalog/dials";
import { controls as dresser } from "../storage/dresser/controls";
import { controls as filingCabinet } from "../storage/filing-cabinet/controls";
import { controls as nightstand } from "../storage/nightstand/controls";
import { controls as wardrobe } from "../storage/wardrobe/controls";
import { controls as sideboard } from "../storage/sideboard/controls";
import { controls as linenChest } from "../storage/linen-chest/controls";
import { controls as bookcase } from "../storage/bookcase/controls";
import { controls as chinaCabinet } from "../storage/china-cabinet/controls";

/** Read-only editor data: no catalog installation, geometry, host or renderer
 * is imported until the user chooses a World generation or restore action. */
export interface FurnitureWorldFields {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly {
    readonly id: string;
    readonly label: string;
    readonly initial: string;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly choices?: readonly string[];
  }[];
}

/** Expose the actual physical dials; the complete recipe also retains the
 * provider's default finish settings. Never parse a formatted label as a key. */
function expose<T extends Dials>(
  id: string,
  label: string,
  controls: T,
  minimums: Partial<Record<keyof T, number>> = {},
): FurnitureWorldFields {
  const fields = Object.entries(controls).flatMap(([name, dial]) => {
    const field = dial.field(name);
    if (field.kind !== "range" || field.group === "Finish" || field.display === "color") return [];
    const { min, max, step } = field;
    return [
      Object.freeze({
        id: name,
        label: field.label,
        initial: String(dial.initial),
        min: Math.max(min, minimums[name] ?? min),
        max,
        step,
      }),
    ];
  });
  return Object.freeze({ id, label, fields: Object.freeze(fields) });
}

export const furnitureWorldFields: readonly FurnitureWorldFields[] = Object.freeze([
  expose("dresser", "Chest of drawers", dresser),
  expose("filing-cabinet", "Filing cabinet", filingCabinet),
  expose("nightstand", "Nightstand", nightstand),
  expose("wardrobe", "Wardrobe", wardrobe),
  expose("sideboard", "Sideboard", sideboard),
  expose("linen-chest", "Linen chest", linenChest),
  // The static zero-door case remains available in Models. An explicitly
  // interactive edition needs at least one real occurrence to operate.
  expose("bookcase", "Bookcase", bookcase, { doors: 1 }),
  expose("china-cabinet", "China cabinet", chinaCabinet),
]);
