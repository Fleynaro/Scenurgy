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

/** Lightweight, non-authoritative routing hints for opening the matching
 * World tool. A changed manifest must fail the lock parity test, not silently
 * retarget a saved world. Actual installation and admission recheck the pin. */
export const furnitureWorldCatalogs: Readonly<Record<string, string>> = Object.freeze({
  dresser: "8565418957960d038d7b07d2e32333202a8a4950d224bb1785a6e39f80ffb1b1",
  "filing-cabinet": "6b8bef748f853e9987b056d5b5280f97c7347790d087acc89d669a946af07491",
  nightstand: "27d365c385ba290ff79a4a708e4b8f059b1e977b9f16a3d4160a0ecbe000945f",
  wardrobe: "68854e9643408c54481135707dcfbbad8a2070caffba66f062f417578a90790a",
  sideboard: "f939b821c06f1347794897bcbd0f94d82c27be98071b81f9875a06d921af1656",
  "linen-chest": "f81bca408e67440851e47a7f9d1b85a0546f08b2641157c70b0b5c2059c6abda",
  bookcase: "269bdf147aee1570f432b48aba830d544b3d78538a730fa1315ec302dddf8c24",
  "china-cabinet": "1eabfc2d06ce922fa8790960ef8ef6abe54ce06dac193d4e73726ea41995cb6c",
});
