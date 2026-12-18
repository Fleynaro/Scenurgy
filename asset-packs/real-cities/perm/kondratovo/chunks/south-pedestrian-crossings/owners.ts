/**
 * Exact archival crossing ID -> single gameplay owner (ENU cells, not map
 * tiles). A source centreline can have clipped fragments in multiple cells.
 * Those fragments should all be hidden in the detail view, but only the owner
 * imports the paint/fixture code. The schematic overview still uses the axes.
 */
export const southCrossingOwner=Object.freeze({
 "13216027":"x2-z-4","17391250":"x3-z-4",
 "4939183":"x4-z-2","13248060":"x3-z-2",
} as const);
export const southCrossingIds=Object.keys(southCrossingOwner) as (keyof typeof southCrossingOwner)[];
export const southCrossingAxisIds:ReadonlySet<string>=new Set(southCrossingIds);
export const southCrossingCells:ReadonlySet<string>=new Set(Object.values(southCrossingOwner));

/** Cells whose road slices carry local approach paint or public guard rails. */
export const kamskayaApproachCells:ReadonlySet<string>=new Set(["x3-z-2","x4-z-2","x4-z-3"]);
