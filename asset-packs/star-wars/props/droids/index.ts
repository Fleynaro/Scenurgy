import type { GalleryBuilder, GalleryMesh, InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { linkProp } from "../shared/provider";
import { placeProp, buildProp, type PropPlacement } from "../shared/mount";
import type { Controls } from "../shared/contract";
import type { Detail } from "../shared/stock";
import { droidMount } from "./model";
import { droidKinds, droidProvider, droidType, type DroidKind } from "./identity";
import { astromech } from "./astromech";
import { b1 } from "./b1-battle-droid";

export { droidKinds, droidType, droidProvider, droidSymbols, type DroidKind } from "./identity";
export { droidMount } from "./model";
const models = { astromech, "b1-battle-droid": b1 };
/** Use a distinct operation and output identity for each chassis.
 * No hangar, actor skeleton or World is needed by the worker. */
export function linkDroid(pin: PackPin, kind: DroidKind): InstalledProvider {
  return linkProp(pin, models[kind], droidProvider(kind), droidType(kind), "droid");
}
export function linkDroids(pin: PackPin): InstalledProvider[] {
  return droidKinds.map((kind) => linkDroid(pin, kind));
}
/** @returns Local geometry, optical parts, physical contacts and deck port. */
export function buildDroid(kind: DroidKind, lod: Detail = 0, edits: Controls = {}) {
  return buildProp(models[kind], droidMount(kind), lod, edits);
}
/** Rigid, static placement. Geometry and conservative room reservation
 * are in assembly space. SDK part poses stay local to the returned deckPose. */
export function placeDroid(
  meshes: GalleryMesh[],
  lod: Detail,
  kind: DroidKind,
  placement: PropPlacement,
  edits: Controls = {},
) {
  return placeProp(meshes, lod, models[kind], droidMount(kind), placement, edits);
}
const modes = ["near", "mid", "far"] as const;
/** XYZ, materials and supports always come through the installed operation.
 * The selector requests one representation; it never becomes a saved edit. */
export function droidGallery(manifest: {
  readonly namespace: string;
  readonly version: string;
}): GalleryBuilder[] {
  return droidKinds.map((kind): GalleryBuilder => {
    const m = models[kind];
    return {
      id: "droid-" + kind,
      name: m.title,
      description: m.description,
      category: "Props",
      tags: ["Star Wars", "Droids", "Invisible Hand", kind],
      fields: [
        {
          key: "lod",
          kind: "select",
          group: "Representation",
          label: "Geometry detail",
          options: modes.map((value) => ({ label: value, value })),
        },
        ...m.fields,
      ],
      presetSheet: {
        url: new URL(`./${kind}/examples.jpg`, import.meta.url).href,
        columns: 3,
        aspect: 492 / 371,
      },
      presets: m.examples.map(([name, description, edits]) => ({
        name,
        description,
        values: { ...m.settings(edits, true), lod: "near" },
      })),
      async build({ lod, ...raw }) {
        const level = modes.findIndex((v) => v === lod);
        if (level < 0) throw RangeError("Invalid droid LOD");
        const p = m.settings(raw);
        const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
        return buildGalleryProvider(
          manifest,
          (pin) => linkDroid(pin, kind),
          p,
          level,
          1,
          m.finishes(p),
        );
      },
    };
  });
}
