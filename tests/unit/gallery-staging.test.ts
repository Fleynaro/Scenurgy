import { describe, expect, it } from "vitest";
import {
  stagedGallery,
  type GalleryBuilder,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";

const stock: GalleryModel = Object.freeze({
  meshes: [
    {
      part: "surface",
      material: "linen",
      color: [0.8, 0.7, 0.65] as const,
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint16Array([0, 1, 2]),
    },
  ],
});

// Class-private state catches wrappers that copy a callback onto an unrelated
// receiver. Binding eagerly at catalogue discovery must not build the geometry.
class Sheet implements GalleryBuilder {
  readonly id = "sheet";
  readonly name = "Sheet";
  readonly description = "Three-corner sail";
  readonly category = "Sails";
  readonly tags = ["canvas"];
  readonly fields = [];
  readonly presets = [{ name: "Cotton", description: "Unpainted", values: {} }];
  #calls = 0;
  get calls() {
    return this.#calls;
  }
  /** @param values - Test-only draft. @returns Shared immutable source geometry. */
  build(values: GalleryValues): GalleryModel {
    this.#calls++;
    if (values.invalid) throw new Error("Bad sail");
    return stock;
  }
}

/** @param cards - Single family as returned by the SDK.
 * @returns Its one card, or a useful failure on a missing registration. */
function only(cards: readonly GalleryBuilder[]) {
  const [card] = cards;
  if (!card || cards.length !== 1) throw Error("Expected one card");
  return card;
}

describe("local Gallery stage envelope", () => {
  it("keeps class receivers, errors, synchronous calls and transfer buffers intact", () => {
    const source = Object.freeze(new Sheet());
    const viewer = only(stagedGallery([source], { profile: "deck" }));
    expect(source.calls).toBe(0);
    expect(viewer.presets).toBe(source.presets);
    const value = viewer.build({});
    if ("then" in value) throw Error("Synchronous asset became asynchronous");
    expect(source.calls).toBe(1);
    expect(value.stage).toEqual({ profile: "deck" });
    expect(value.meshes).toBe(stock.meshes);
    expect(stock.stage).toBeUndefined();
    expect(() => viewer.build({ invalid: true })).toThrow("Bad sail");
  });

  it("passes through declined and existing stages, without consulting later defaults", async () => {
    const supplied: GalleryModel = { ...stock, stage: { profile: "orbit", sky: "none" } };
    const { id, name, description, fields, presets, tags, category } = new Sheet();
    const card = {
      id,
      name,
      description,
      fields,
      presets,
      tags,
      category,
      build(values: GalleryValues) {
        if (values.invalid) return Promise.reject(new Error("Missing stock"));
        return Promise.resolve(values.prepared ? supplied : stock);
      },
    };
    const decorated = only(
      stagedGallery([card], (values, model) => {
        if (model !== stock) throw Error("Existing provider stage lost");
        return values.hall ? { profile: "interior" } : undefined;
      }),
    );
    await expect(decorated.build({})).resolves.toBe(stock);
    await expect(decorated.build({ prepared: true })).resolves.toBe(supplied);
    await expect(decorated.build({ invalid: true })).rejects.toThrow("Missing stock");
    const next = only(stagedGallery([decorated], { profile: "landscape" }));
    expect((await next.build({ hall: true })).stage).toEqual({ profile: "interior" });
    expect((await next.build({})).stage).toEqual({ profile: "landscape" });
  });
});
