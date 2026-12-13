import { corridorStudy } from "../study";
import { checkedGalleryValues, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { corridorControls, corridorFields, type Detail, type Edits } from "./controls";
import { buildTempleCorridor } from "./build";

/** Public fixture definition. The renderer receives neither this name nor a
 * style discriminator. A gallery edition is just an independent editable
 * point in the common construction domain. */
export interface CorridorEdition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly defaults: Edits;
  readonly presets: readonly (readonly [string, string, Edits])[];
  readonly sheet: string;
}
/** One construction algorithm, multiple independently registered editions. */
export class TempleCorridorBuilder {
  /** Stable public identifier, independent of any localised label. */
  readonly id: string;
  /** Gallery adapter: only projections cross into the inspector. */
  readonly card: GalleryBuilder;
  /** @param edition - Immutable seed values and independent sample casts. */
  constructor(private readonly edition: CorridorEdition) {
    const { id, name, description, defaults, presets } = edition;
    this.id = id;
    this.card = {
      id,
      name: "Jedi Temple · " + name,
      description,
      category: "Levels",
      tags: ["Star Wars", "Coruscant", "Jedi Temple", "corridor", "architecture"],
      heavy: true,
      fields: corridorFields,
      presets: presets.map(([name, description, edits]) => ({
        name,
        description,
        values: corridorControls({ ...defaults, ...edits }),
      })),
      presetSheet: { url: edition.sheet, columns: 2, aspect: 16 / 9 },
      async build(values) {
        const c = checkedGalleryValues({ fields: corridorFields }, values) as Edits;
        const { meshes, facts, plan } = await buildTempleCorridor(c.lod as Detail, c);
        return { meshes, facts, stage: corridorStudy(plan) };
      },
    };
  }
  /** @param lod - Requested detail. @param edits - Sparse overrides.
   * @returns A fresh optical mesh set, seam sockets and the static contact shell. */
  build(lod: Detail = 0, edits: Edits = {}) {
    return buildTempleCorridor(lod, { ...this.edition.defaults, ...edits });
  }
}
