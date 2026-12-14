import type { Dials } from "../catalog/dials";
import { controls as dresser } from "../storage/dresser/controls";
import { controls as filingCabinet } from "../storage/filing-cabinet/controls";
import { controls as nightstand } from "../storage/nightstand/controls";
import { controls as wardrobe } from "../storage/wardrobe/controls";
import { controls as sideboard } from "../storage/sideboard/controls";
import { controls as linenChest } from "../storage/linen-chest/controls";
import { controls as bookcase } from "../storage/bookcase/controls";
import { controls as chinaCabinet } from "../storage/china-cabinet/controls";

import { controls as consoleTable } from "../tables/console/controls";
import { controls as writingDesk } from "../tables/writing-desk/controls";
import { controls as dressingTable } from "../tables/dressing-table/controls";
import { controls as kitchenIsland } from "../fittings/kitchen-island/controls";

import { controls as chevalMirror } from "../fittings/cheval-mirror/controls";
import { controls as draftingTable } from "../tables/drafting-table/controls";
import { controls as footstool } from "../seating/footstool/controls";

import { controls as taskChair } from "../seating/task-chair/controls";
import { controls as servingTrolley } from "../fittings/serving-trolley/controls";
import { controls as roomDivider } from "../fittings/room-divider/controls";

import { controls as leafTable } from "../tables/leaf-table/controls";
import { controls as rolltop } from "../tables/rolltop/controls";
import { controls as rockingChair } from "../seating/rocking-chair/controls";
import { controls as rockingCradle } from "../lounge/rocking-cradle/controls";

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
  expose("console", "Console table", consoleTable),
  expose("writing-desk", "Writing desk", writingDesk),
  expose("dressing-table", "Dressing table", dressingTable),
  expose("kitchen-island", "Kitchen island", kitchenIsland),
  expose("cheval-mirror", "Cheval mirror", chevalMirror),
  expose("drafting-table", "Drafting table", draftingTable),
  expose("footstool", "Upholstered footstool", footstool),
  expose("task-chair", "Task chair", taskChair),
  expose("serving-trolley", "Serving trolley", servingTrolley),
  expose("room-divider", "Folding room divider", roomDivider),
  expose("rolltop", "Roll-top secretary", rolltop),
  expose("rocking-chair", "Rocking chair", rockingChair),
  expose("rocking-cradle", "Rocking cradle", rockingCradle),
  expose("leaf-table", "Extension dining table", leafTable),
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
  console: "1102841bc134ba77c55cd2df988f2f431f50e6a168bcf882033d4333c8f15ec9",
  "writing-desk": "051b123bc9e5ce1424f163cb633d73513326ebb46236473c38c2db4875f12503",
  "dressing-table": "f8c360b4b9955d47cecee91637371af551960f4ddf0b24c2d9782b5f430c88be",
  "kitchen-island": "099203203084112931df15aac73dbf31a717cc8448e139886a0e3ec884c017ba",
  "cheval-mirror": "dd8228a2e409538131ef09ab0d972866c400b45447e12a8366caa3b4053b45c2",
  "drafting-table": "16c877dbdcb4610cf5a0c1d07875fc9dea6b02ae7074e6e9256a24747da3bdff",
  footstool: "bb09ce54d5508a8aae7a00769270ec397abe59fdd0ea8fb23897ea8805839fd2",
  "task-chair": "44e98e9a2c5c30bcf5a3723f64a85fdd7dac331426d33a0b6450b1965e2b1068",
  "serving-trolley": "ee7753fc7ef2b906745520aabf5c9b886fdf64ded86c8751026c4d86b4fcbc42",
  "room-divider": "59344280856e4c312cf1b7c8cb5789af90fe5d9188adb7f0b0bbe079ec74ee1d",
  rolltop: "7ecb746671208f3d6c73610eb0ea10f4f9d6196ace1cb135f20d3ee7254a0183",
  "rocking-chair": "f4ca8d54370b950ec1908eb5fbcc0eaa239186d42a315e71c2d38b3b9c14e4e8",
  "rocking-cradle": "d2345a74f752104c16a1d4db075057a5b8135458131e8fc9296f6d05b393f096",
  "leaf-table": "1ffbc8713e0cccfaba7304f0e1b1635136b543d002a3308ba94053be4e9da0f5",
});
