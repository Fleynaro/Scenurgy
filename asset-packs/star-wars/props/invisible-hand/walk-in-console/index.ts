import type {
  AssetConstruction,
  GalleryBuilder,
  GalleryMesh,
  InstalledProvider,
} from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { buildProp, placeProp, type PropPlacement } from "../../shared/mount";
import type { Controls, PropModel } from "../../shared/contract";
import type { Detail } from "../../shared/stock";
import { linkProp } from "../../shared/provider";
import { kind, walkInConsoleProvider, walkInConsoleType } from "./identity";
import { draw, walkInMount } from "./shape";
import { fields, settings, finishes, presets, type WalkInParams } from "./settings";

export { walkInConsoleSymbols, walkInConsoleProvider, walkInConsoleType } from "./identity";
export { walkInMount, layout as walkInLayout } from "./shape";
export {
  settings as walkInSettings,
  defaults as walkInDefaults,
  type WalkInParams,
} from "./settings";
const model: PropModel = {
  kind,
  settings,
  design: (p) => draw(p as WalkInParams),
  finishes: (p) => finishes(p as WalkInParams),
};
/** The standalone and gallery paths resolve the same versioned shape. */
export function linkWalkInConsole(pin: PackPin): InstalledProvider {
  return linkProp(pin, model, walkInConsoleProvider, walkInConsoleType, "hand.walkIn");
}
export function buildWalkInConsole(lod: Detail = 0, edits: Controls = {}) {
  return buildProp(model, walkInMount(), lod, edits);
}

/** A broad-phase reservation is *not* a navigation surface. Bake each
 * short permanent collider to the room's contact soup, never an AABB
 * around the whole U. All current strips use unrotated local boxes. */
function compound(c: AssetConstruction, placement: PropPlacement): Float32Array {
  const centers = new Map(c.parts.map((p) => [p.id, p.pose.position]));
  const out = new Float32Array(c.colliders.length * 12 * 9);
  const { at, yaw } = placement,
    s = Math.sin(yaw),
    co = Math.cos(yaw);
  let cursor = 0;
  for (const item of c.colliders) {
    const anchor = centers.get(item.part);
    if (
      !anchor ||
      item.response !== "solid" ||
      item.shape.kind !== "box" ||
      item.pose.rotation[3] !== 1
    )
      throw Error("Unexpected walk-in console contact");
    const [w, h, d] = item.shape.size,
      [dx, dy, dz] = item.pose.position;
    // The low three bits select the positive half on X, Y, Z respectively.
    for (const quad of [
      [0, 2, 3, 1],
      [4, 5, 7, 6],
      [0, 4, 6, 2],
      [1, 3, 7, 5],
      [0, 1, 5, 4],
      [2, 6, 7, 3],
    ] as const) {
      for (const i of [0, 1, 2, 0, 2, 3] as const) {
        const bits = quad[i];
        const x = anchor[0] + dx + (bits & 1 ? 0.5 : -0.5) * w,
          y = anchor[1] + dy + (bits & 2 ? 0.5 : -0.5) * h,
          z = anchor[2] + dz + (bits & 4 ? 0.5 : -0.5) * d;
        out[cursor++] = at[0] + co * x + s * z;
        out[cursor++] = at[1] + y;
        out[cursor++] = at[2] + co * z - s * x;
      }
    }
  }
  return out;
}
/** @param meshes - Caller-owned assembly; append after successful validation.
 * @param placement - Footprint centre and yaw, +Z toward the entrance.
 * @returns The same port interface as the other deck fittings, but with
 * open contact geometry instead of an enclosing rigid reservation. */
export function placeWalkInConsole(
  meshes: GalleryMesh[],
  lod: Detail,
  placement: PropPlacement,
  edits: Controls = {},
) {
  const scratch: GalleryMesh[] = [];
  const placed = placeProp(scratch, lod, model, walkInMount(), placement, edits);
  const contact = compound(placed.construction, placement);
  meshes.push(...scratch);
  return { ...placed, contact };
}

const modes = ["near", "mid", "far"] as const;
export function walkInConsoleGallery(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder {
  return {
    id: "hand-walk-in-console",
    category: "Props",
    name: "Walk-in wing console",
    description:
      "An open horseshoe of independent inclined displays. Enter at the front and stand inside on the deck.",
    tags: ["Star Wars", "Invisible Hand", "Observation deck", "console", "walk-in"],
    fields: [
      {
        key: "lod",
        kind: "select",
        label: "Geometry detail",
        group: "Representation",
        options: modes.map((value) => ({ value, label: value })),
      },
      ...fields,
    ],
    presetSheet: {
      url: new URL("./examples.jpg", import.meta.url).href,
      columns: 3,
      aspect: 492 / 371,
    },
    presets: presets.map(([name, description, edits]) => ({
      name,
      description,
      values: { ...settings(edits, true), lod: "near" },
    })),
    async build({ lod, ...raw }) {
      const level = modes.findIndex((m) => m === lod);
      if (level < 0) throw RangeError("Invalid walk-in console LOD");
      const p = settings(raw);
      const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
      return buildGalleryProvider(manifest, linkWalkInConsole, p, level, 1, finishes(p));
    },
  };
}
