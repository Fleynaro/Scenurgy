import { describe, expect, it } from "vitest";
import { galleryJson, type GalleryField, type GalleryMesh } from "@scenurgy/asset-sdk";
import { checkedValues, measure, readSettings } from "../../apps/client/gallery/catalog";
import { measureModel } from "../../apps/client/gallery/rendering/bounds";
import { modelPayload, readModelReply } from "../../apps/world-host/director-translation/model";

const builder = {
  key: "proof/preview",
  pack: "proof",
  id: "preview",
  name: "Preview",
  category: "Tests",
  tags: [],
  presets: [],
  description: "A preview with a structured setting",
  fields: [{ kind: "json", key: "plan", label: "Plan", maxBytes: 90 }] satisfies GalleryField[],
};

/** @param span - Test bounds; this triangle is not an astronomical model. */
function sample(span: number): GalleryMesh {
  return {
    part: "face",
    material: "white",
    color: [1, 1, 1],
    positions: new Float32Array([0, 0, 0, span, 0, 0, 0, span, 0]),
    indices: new Uint16Array([0, 1, 2]),
    colors: new Float32Array(12).fill(1),
  };
}

describe("portable structured settings", () => {
  it("admits the same exact string in the workbench, saved settings, and model relay", () => {
    const plan = '{ "x": [2, 3] }';
    const values = checkedValues(builder, { plan });
    expect(values.plan).toBe(plan);
    expect(readSettings(builder, { builder: builder.key, version: 1, values })).toEqual(values);
    expect(modelPayload(builder, values, "Set x")).toContain('"jsonMaxBytes":90');
    expect(
      readModelReply(
        JSON.stringify({ kind: "patch", values: { plan: '{"x":[1]}' } }),
        values,
        (next) => checkedValues(builder, next),
      ),
    ).toEqual({ kind: "patch", values: { plan: '{"x":[1]}' } });
  });

  it("rejects duplicate keys, oversized UTF-8 bytes and unbounded field declarations", () => {
    expect(() => checkedValues(builder, { plan: '{"x":0,"x":1}' })).toThrow();
    expect(() => galleryJson('"' + "🌌".repeat(23) + '"', 90)).toThrow();
    expect(() => galleryJson("{}", 65_536)).toThrow();
    expect(() => checkedValues(builder, { plan: { x: 1 } })).toThrow();
  });
});

describe("independent subject and backdrop streams", () => {
  it("charges all colour bytes but measures only the visible subject's frame", () => {
    const subject = sample(2),
      stars = { ...sample(100), background: true, unlit: true };
    const model = { presentation: "space" as const, meshes: [stars, subject] };
    expect(measureModel(model)).toEqual({ center: [1, 1, 0], size: [2, 2, 0], span: 2 });
    expect(measure(model)).toMatchObject({ triangles: 2, bytes: 180, size: [2, 2, 0] });
    expect(measureModel({ ...model, meshes: [stars] }).span).toBe(100);
    expect(() => measure({ meshes: [stars, subject] })).toThrow(/display channel/);
  });
});
