import { parseDurableId } from "@scenurgy/contracts";
import type { GalleryField, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { galleryDraw } from "./gallery-mesh";
import type { PrismBuffers } from "./prism-mesh";

export const galleryAnchor = {
  frame: parseDurableId("gallery:settlement", ""),
  westMm: 0,
  floorMm: 0,
  centerZmm: 0,
};
const finishes: Record<string, GalleryMesh["color"]> = {
  stone: [0.62, 0.62, 0.57],
  plaster: [0.89, 0.81, 0.66],
  timber: [0.54, 0.36, 0.22],
  slate: [0.32, 0.4, 0.46],
};

/** Choose a physical stream or isolate a material in the original render assembly. */
export function assemblyField(slot: string, label: string): GalleryField {
  return {
    key: "view",
    label: "Geometry view",
    kind: "select",
    options: [
      { value: "assembly", label: "Complete assembly" },
      { value: slot, label },
      { value: "contact", label: "Welded collision mesh" },
    ],
  };
}

/** @param buffers - Fresh output of a pinned builder. @param view - Display selection from its adapter.
 * @returns Draws in native frame metres and independently reported stream counts. */
export function prismModel(buffers: PrismBuffers, view: unknown): GalleryModel {
  const { geometry, collision, parts } = buffers;
  const meshes: GalleryMesh[] =
    view === "contact"
      ? collision.solids.map((run) => ({
          part: run.id,
          material: "Collision",
          color: [0.3, 0.74, 0.66],
          ...galleryDraw(collision, [run]),
        }))
      : parts
          .filter((run) => view === "assembly" || run.slot === view)
          .map((run) => ({
            part: run.id,
            material: run.slot,
            color: finishes[run.slot] ?? [0.7, 0.7, 0.7],
            ...galleryDraw(geometry, [run]),
          }));
  if (!meshes.length) throw new RangeError("The selected construction view is unavailable");
  return {
    meshes,
    facts: {
      "Render parts": parts.length,
      "Render vertices": geometry.positions.length / 3,
      "Contact vertices": collision.positions.length / 3,
      "Collision solids": collision.solids.length,
    },
  };
}
