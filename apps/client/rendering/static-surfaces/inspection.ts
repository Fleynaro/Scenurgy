import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import type { FlightPick } from "../flight";
import { inspectSurface, metricPosition } from "../inspection";
import type { PlayerInspection } from "../inspection";
import { surfaceAtFace } from "../preview-surfaces";
import type { StaticSurface } from "./projection";
import { zero } from "./projection";

/** @param surface - One independently checked instance. @returns A reader retaining only compact
 * attribution after GPU upload, so the host can transfer or reclaim its vertex and index buffers. */
export function staticInspector({
  id,
  frame,
  construction,
  appearance,
  study,
  geometry: { surfaces },
  originMetres = zero,
}: StaticSurface) {
  const slots = new Map(construction?.slots.map((slot) => [slot.id, slot]));
  const parts = new Map(construction?.parts.map((part) => [part.id, part]));
  const attributed = construction !== undefined;
  return (hit: PickingInfo): FlightPick<PlayerInspection> | null => {
    if (!hit.pickedPoint) return null;
    const range = attributed && surfaces ? surfaceAtFace(surfaces, hit.faceId) : undefined;
    const slot = range && slots.get(range.slot);
    const part = slot && parts.get(slot.part);
    // A different finish would describe a slot that this single-material viewport did not draw.
    if (attributed && (!slot || !part || slot.appearance !== appearance)) return null;
    const material = slot?.appearance ?? appearance;
    const fields = [
      { label: "Owner", value: id },
      ...(study ? [{ label: "Finish study", value: study }] : []),
      ...(part
        ? [
            { label: "Part", value: part.id },
            { label: "Type", value: part.type },
          ]
        : []),
      ...(material ? [{ label: "Material", value: material }] : []),
      ...(slot
        ? [
            { label: "Slot", value: slot.id },
            { label: "Substance", value: slot.substance },
          ]
        : []),
      { label: "Placement", value: metricPosition(originMetres) },
      { label: "Frame", value: frame },
    ];
    return {
      value: inspectSurface(hit.pickedPoint, part ? id + " · " + part.id : id, fields),
      ...(range && { range }),
    };
  };
}
