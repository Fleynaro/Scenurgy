import type { GalleryValues } from "@scenurgy/asset-sdk";
import { coreShip } from "./core";
import { frame } from "./drawing";
import { decodeLucrehulkParameters } from "./parameters";

/** @param settings - Validated gallery controls, without the opt-in switch.
 * @returns Non-bearing layers and the specific owner that carries each.
 * Visit only the small Core Ship drawing; never execute a mesh closure.
 * This keeps optional service patches, window rows and fleet markings tied
 * to what was actually authored, without a list of numeric panel suffixes.
 * Fairings, landing struts and the ring coupling use real contact instead.
 * In particular, do not turn the Core Ship's catalogue parent into a
 * permanent weld across a retracted or cut docking arm. */
export function coreLaminates(settings: GalleryValues) {
  const { lod, ...controls } = settings;
  const p = decodeLucrehulkParameters(controls);
  const mounts = new Map<string, string>();
  if (!p.core) return mounts;
  const detail = lod === "far" ? 2 : lod === "mid" ? 1 : 0;
  coreShip(p, frame(p), (name, role, parent, _centre, _finish, _draw, through = 2) => {
    if (!parent || detail > through) return;
    if (role === "groove" || role === "window" || role === "patch" || role === "bar")
      mounts.set(name, parent);
  });
  return mounts;
}
