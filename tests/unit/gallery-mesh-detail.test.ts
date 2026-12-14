import { describe, expect, it } from "vitest";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { BranchingTreeBuilder } from "@scenurgy/nature-pack/trees";
import { meshDetail } from "../../apps/client/gallery/meshDetail";

describe("native mesh detail picker", () => {
  it("keeps the five numeric options from the actual branching tree provider", () => {
    const result = meshDetail(new BranchingTreeBuilder().fields);
    expect(result?.field.key).toBe("detail");
    expect(result?.options.map(({ value }) => value)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps native labels and option IDs instead of assuming Near, Mid and Far", () => {
    const options = [
      { value: "survey", label: "Survey grade" },
      { value: "silhouette", label: "Silhouette only" },
    ] as const;
    const fields: GalleryField[] = [{ key: "lod", kind: "select", label: "Mesh", options }];
    expect(meshDetail(fields)?.options).toBe(options);
  });

  it("does not mistake unmarked, single-option, ambiguous or oversized controls for tiers", () => {
    const slider = { key: "detail", kind: "range", label: "Polish", min: 0, max: 5, step: 1 } as const;
    expect(meshDetail([slider])).toBeUndefined();
    expect(meshDetail([{ ...slider, key: "lod", max: 2_000 }])).toBeUndefined();
    expect(meshDetail([{ ...slider, key: "lod", max: 0 }])).toBeUndefined();
    expect(
      meshDetail([
        { ...slider, geometryLod: true },
        { ...slider, key: "other", geometryLod: true },
      ]),
    ).toBeUndefined();
  });
});
