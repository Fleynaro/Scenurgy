import { equipmentRig, mountEquipmentRig } from "./rig";
import {
  type AssetConstruction,
  type GalleryBuilder,
  type GalleryMesh,
  type InstalledProvider,
} from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import type { Controls } from "../../shared/contract";
import type { Detail } from "../../shared/stock";
import { buildProp, placeProp, type PropPlacement } from "../../shared/mount";
import { linkProp } from "../../shared/provider";
import { mountedInspection } from "../../shared/mounted-inspection";
import { equipmentKinds, equipmentProvider, equipmentType, type EquipmentKind } from "./identity";
import { compound, equipmentMount, orientBounds } from "./stock";
import type { EquipmentModel } from "./model";
import { ceilingArm, groundArm } from "./manipulator";
import { cylinders } from "./utility-cylinder";
import { fan, fixedVent } from "./duct-fan";
import { tanks } from "./wall-tanks";
import { harness } from "./cable-harness";

export {
  equipmentKinds,
  equipmentType,
  equipmentProvider,
  hangarEquipmentSymbols,
  type EquipmentKind,
} from "./identity";
export { equipmentMount, poseEquipmentContacts } from "./stock";
export type { Controls as EquipmentEdits } from "../../shared/contract";
/** Independent operations and Models cards. The two arms share one stock
 * algorithm but cannot share their mutually incompatible host contracts. */
const models: Record<EquipmentKind, EquipmentModel> = {
  "ceiling-arm": ceilingArm,
  "ground-arm": groundArm,
  "utility-cylinder": cylinders,
  "wall-tanks": tanks,
  "duct-fan": fan,
  "cable-harness": harness,
};
// Unattended environment compositions use fixed guide vanes and no joint
// inventory. Only a requested animated unit needs running clearance.
const installation = (kind: EquipmentKind, interactive: boolean) =>
  !interactive && kind === "duct-fan" ? fixedVent : models[kind];
const sheets: Record<EquipmentKind, string> = {
  "ceiling-arm": new URL("./manipulator/overhead.jpg", import.meta.url).href,
  "ground-arm": new URL("./manipulator/pedestal.jpg", import.meta.url).href,
  "utility-cylinder": new URL("./utility-cylinder/examples.jpg", import.meta.url).href,
  "wall-tanks": new URL("./wall-tanks/examples.jpg", import.meta.url).href,
  "duct-fan": new URL("./duct-fan/examples.jpg", import.meta.url).href,
  "cable-harness": new URL("./cable-harness/examples.jpg", import.meta.url).href,
};
const summary = (kind: EquipmentKind, construction: AssetConstruction) => ({
  kind,
  mount: equipmentMount(kind),
  bounds: construction.bounds,
  construction,
});
/** Validate sparse edits and measure the physical recipe. Does not allocate
 * optical vertex/index buffers and never depends on a selected render LOD. */
export function planHangarEquipment(kind: EquipmentKind, edits: Controls = {}, interactive = true) {
  const model = installation(kind, interactive);
  return summary(kind, model.design(model.settings(edits, true)).describe());
}
/** Procedural local geometry, a distinct physical triangle soup and the
 * original source-relative SDK interfaces. +Z is forward, Y is up, metres. */
export function buildHangarEquipment(
  kind: EquipmentKind,
  lod: Detail = 0,
  edits: Controls = {},
  interactive = true,
) {
  const model = installation(kind, interactive);
  const visual = buildProp(model, equipmentMount(kind), lod, edits);
  return {
    ...visual,
    ...(interactive &&
      equipmentRig(kind, visual.construction, visual.meshes, model.settings(edits, true))),
    plan: summary(kind, visual.construction),
    contact: compound(visual.construction, { position: [0, 0, 0], rotation: [0, 0, 0, 1] }),
  };
}
/** Apply a host yaw in radians (+Z toward +X), then translation. Only
 * positions/normals, contact and bounds are in the assembly frame. Instance
 * prefixing affects rendered surface owners, slots and returned mount IDs,
 * never the canonical construction or its physical socket offsets. */
export function placeHangarEquipment(
  meshes: GalleryMesh[],
  lod: Detail,
  kind: EquipmentKind,
  placement: PropPlacement,
  edits: Controls = {},
) {
  const staged: GalleryMesh[] = [];
  const placed = placeProp(staged, lod, models[kind], equipmentMount(kind), placement, edits);
  const plan = summary(kind, placed.construction);
  const contact = compound(placed.construction, placed.deckPose),
    bounds = orientBounds(plan.bounds, placed.deckPose);
  meshes.push(...staged);
  const prefix = placement.id + ".";
  const local = equipmentRig(
    kind,
    placed.construction,
    staged,
    models[kind].settings(edits, true),
    prefix,
  );
  const rig = mountEquipmentRig(local, {
    pose: placed.deckPose,
    path: [placement.id],
    part: (part) => prefix + part,
  });
  return { ...placed, plan, contact, bounds, ...rig };
}
/** Both the gallery and the worker registry open this sealed operation. */
export function linkHangarEquipment(
  pin: PackPin,
  kind: EquipmentKind,
  interactive = false,
): InstalledProvider {
  return linkProp(
    pin,
    installation(kind, interactive),
    equipmentProvider(kind),
    equipmentType(kind),
    "handling",
  );
}
export const linkHangarEquipmentProviders = (pin: PackPin) =>
  equipmentKinds.map((k) => linkHangarEquipment(pin, k));
const modes = ["near", "mid", "far"] as const;
/** Every card is independent of a ship mesh. The 48 m workshop half-size
 * covers a maximum-reach suspended assembly at full uniform scale. */
export function hangarEquipmentCards(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  return equipmentKinds.map((kind): GalleryBuilder => {
    const model = models[kind];
    return {
      id: "invisible-hand-" + kind,
      name: model.name,
      description: model.description,
      category: "Props",
      tags: ["Star Wars", "Invisible Hand", "Main Hangar", "equipment", kind],
      fields: [
        {
          key: "lod",
          kind: "select",
          group: "Representation",
          label: "Geometry detail",
          options: modes.map((value) => ({ value, label: value })),
        },
        ...model.fields,
      ],
      presets: model.examples.map(([name, description, patch]) => ({
        name,
        description,
        values: { ...model.settings(patch, true), lod: "near" },
      })),
      presetSheet: { url: sheets[kind], columns: 3, aspect: 1.25 },
      async build({ lod, ...raw }) {
        const level = modes.findIndex((x) => x === lod);
        if (level < 0) throw RangeError("Unknown equipment detail");
        const p = model.settings(raw);
        const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
        let source: AssetConstruction | undefined;
        const subject = await buildGalleryProvider(
          manifest,
          (pin) => linkHangarEquipment(pin, kind, true),
          p,
          level,
          1,
          model.finishes(p),
          { min: [-48, -48, -48], max: [48, 48, 48] },
          "standard",
          (construction) => {
            source = construction;
          },
        );
        if (!source) throw Error("Missing equipment construction");
        const rig = equipmentRig(kind, source, subject.meshes, p);
        return mountedInspection({ ...subject, ...rig }, equipmentMount(kind));
      },
    };
  });
}
