import type { GalleryBuilder, GalleryMesh, InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { buildProp, placeProp, type PropPlacement } from "../../shared/mount";
import { linkProp } from "../../shared/provider";
import { mountedInspection } from "../../shared/mounted-inspection";
import type { Controls } from "../../shared/contract";
import type { Detail } from "../../shared/stock";
import { compound, orientBounds } from "../hangar-equipment/stock";
import {
  bridgeFittingKinds,
  bridgeFittingProvider,
  bridgeFittingType,
  type BridgeFittingKind,
} from "./identity";
import { bridgeFittingMount } from "./layout";
import type { FittingModel } from "./model";
import { bridgeConsole } from "./console";
import { bridgeTerminal } from "./terminal";
import { bridgePendant } from "./pendant";
import { bridgeSeat } from "./seat";
import { commandChair } from "./chair";
export {
  bridgeFittingKinds,
  bridgeFittingProvider,
  bridgeFittingType,
  bridgeFittingSymbols,
  type BridgeFittingKind,
} from "./identity";
export { bridgeFittingMount } from "./layout";
export type { Controls as BridgeFittingEdits } from "../../shared/contract";

const models: Record<BridgeFittingKind, FittingModel> = {
  "bridge-console": bridgeConsole,
  "bridge-terminal": bridgeTerminal,
  "bridge-pendant": bridgePendant,
  "bridge-seat": bridgeSeat,
  "command-chair": commandChair,
};
const thumbnails: Record<BridgeFittingKind, string> = {
  "bridge-console": new URL("./console/presets.jpg", import.meta.url).href,
  "bridge-terminal": new URL("./terminal/presets.jpg", import.meta.url).href,
  "bridge-pendant": new URL("./pendant/presets.jpg", import.meta.url).href,
  "bridge-seat": new URL("./seat/presets.jpg", import.meta.url).href,
  "command-chair": new URL("./chair/presets.jpg", import.meta.url).href,
};
/** @param kind - Independently installed operation. @param edits - Sparse
 * controls. @returns Reservation and physical identities, no render buffers. */
export function planBridgeFitting(kind: BridgeFittingKind, edits: Controls = {}) {
  const model = models[kind],
    settings = model.settings(edits, true),
    construction = model.design(settings).describe();
  return {
    kind,
    settings,
    construction,
    mount: bridgeFittingMount(kind),
    bounds: construction.bounds,
  };
}
/** @param kind - Furniture identity, not a style. @param lod - Exactly one
 * optical representation. @param edits - Independent parameters.
 * @returns The independent SDK contacts and owned, local gallery draws. */
export function buildBridgeFitting(kind: BridgeFittingKind, lod: Detail = 0, edits: Controls = {}) {
  const local = buildProp(models[kind], bridgeFittingMount(kind), lod, edits);
  return {
    ...local,
    contact: compound(local.construction, { position: [0, 0, 0], rotation: [0, 0, 0, 1] }),
  };
}
/** @param meshes - Transactional append destination. @param lod - Draw scope.
 * @param kind - Independent provider. @param placement - Yaw around the mount.
 * @param edits - Sparse controls. @returns Per-piece contact and transformed
 * clearance, not an opaque blocking box over chair or truss openings. */
export function placeBridgeFitting(
  meshes: GalleryMesh[],
  lod: Detail,
  kind: BridgeFittingKind,
  placement: PropPlacement,
  edits: Controls = {},
) {
  const staged: GalleryMesh[] = [];
  const result = placeProp(staged, lod, models[kind], bridgeFittingMount(kind), placement, edits);
  const contact = compound(result.construction, result.deckPose),
    bounds = orientBounds(result.construction.bounds, result.deckPose);
  meshes.push(...staged);
  return { ...result, contact, bounds };
}
/** @param pin - Verified catalog edition. @param kind - Checked provider key.
 * @returns Executable operation with normal recipe, budget and cancellation fences. */
export function linkBridgeFitting(pin: PackPin, kind: BridgeFittingKind): InstalledProvider {
  return linkProp(
    pin,
    models[kind],
    bridgeFittingProvider(kind),
    bridgeFittingType(kind),
    "bridgeFit",
  );
}
/** @returns Worker entries in stable catalog order. */
export const linkBridgeFittingProviders = (pin: PackPin) =>
  bridgeFittingKinds.map((kind) => linkBridgeFitting(pin, kind));
const details = ["near", "mid", "far"] as const;
/** @param manifest - Real manifest, not a surrogate workshop pin.
 * @returns Standalone selectors opening the same sealed recipes as assembly. */
export function bridgeFittingCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  return bridgeFittingKinds.map((kind): GalleryBuilder => {
    const m = models[kind];
    return {
      id: "invisible-hand-" + kind,
      name: m.name,
      description: m.description,
      category: "Props",
      tags: ["Star Wars", "Invisible Hand", "Command Bridge", kind],
      fields: [
        {
          key: "lod",
          kind: "select",
          label: "Geometry detail",
          group: "Representation",
          options: details.map((value) => ({ value, label: value })),
        },
        ...m.fields,
      ],
      presets: m.examples.map(([name, description, edits]) => ({
        name,
        description,
        values: { ...m.settings(edits, true), lod: "near" },
      })),
      presetSheet: { url: thumbnails[kind], columns: 3, aspect: 1.25 },
      async build({ lod, ...edits }) {
        const level = details.findIndex((v) => v === lod);
        if (level < 0) throw RangeError("Unknown bridge fitting representation");
        const p = m.settings(edits);
        const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
        const subject = await buildGalleryProvider(
          manifest,
          (pin) => linkBridgeFitting(pin, kind),
          p,
          level,
          1,
          m.finishes(p),
        );
        return mountedInspection(subject, bridgeFittingMount(kind));
      },
    };
  });
}
