import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { buildRail } from "./assembly";
import { railFields, railPresets } from "./parameters";
export { planRail, railPorts, railSection } from "./plan";
export type { RailPlan, RailPlacement } from "./plan";
export { railParameters, railFields, railDomains, railPresets } from "./parameters";
export type { RailParameters } from "./parameters";
export { buildRail } from "./assembly";
export { verifyRailEdges, verifyRailJoin } from "./witness";

/** One stateless worker-local workshop. A blind input and an edited preset
 * use the identical, checked emitter, not a scene recognizer. */
export class RailBuilder implements GalleryBuilder {
  readonly id = "rail";
  readonly name = "Railway track & junctions";
  readonly category = "Routes";
  readonly tags = [
    "rail",
    "train",
    "track",
    "tram",
    "turnout",
    "crossover",
    "switch",
    "diamond",
    "viaduct",
  ];
  readonly description =
    "Sweep rail sections, branch or cross the running lines, vary the bed, fasteners and wear, or carry a span on piers.";
  readonly heavy = true;
  readonly previewImage = new URL("./trackwork.jpg", import.meta.url).href;
  readonly featured = true;
  readonly fields = railFields;
  readonly presets = railPresets;
  /** @param input - Complete editor record. @returns Purely resident model
   * and observed costs; the caller owns all display buffers. */
  async build(input: GalleryValues): Promise<GalleryModel> {
    const values = checkedGalleryValues(this, input);
    const r = await buildRail(values);
    return {
      meshes: r.meshes,
      facts: {
        LOD: Number(values.lod),
        Gauge: String(values.gauge) + " m",
        "Rail ends": r.ports.filter((p) => p.surface === "rail").length,
        "Edge gap (µm)": Math.ceil(r.gaugeError * 1e6),
        Parts: r.construction.parts.length,
        "Contact faces": r.contact.length / 9,
        "Geometry bytes": r.stats.bytes,
      },
    };
  }
}
export const railBuilder = new RailBuilder();
