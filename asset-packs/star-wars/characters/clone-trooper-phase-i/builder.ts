import type { GalleryGeometryQuality, GalleryTextureQuality } from "@scenurgy/asset-sdk";
import type { Controls } from "./recipe";
import { buildNative } from "./native/build";
import { semanticGraph } from "./native/semantics";

/** Assemble the published reference geometry with native materials, semantics and the shared actor rig.
 * Models and direct callers use this same implementation, with no imported scene or fallback stock. */
export class CloneTrooperPhaseOneBuilder {
  /**
   * @param p - Validated editable recipe. Height scales both mesh and rig uniformly.
   * @param geometry - Inspection geometry quality, in addition to the selected distance LOD.
   * @param finish - Independent generated material tier, used to limit texture payloads.
   * @returns Indexed model and the named source assembly / surface occurrence hierarchy.
   */
  build(
    p: Controls,
    geometry: GalleryGeometryQuality = "standard",
    finish: GalleryTextureQuality = "standard",
  ) {
    return { model: buildNative(p, finish, geometry), parts: semanticGraph(p.height / 1.82) };
  }
}
