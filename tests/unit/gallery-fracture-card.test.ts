import { expect, it, vi } from "vitest";
import {
  checkedGalleryValues,
  stagedGallery,
  withGalleryFracture,
  type GalleryBuilder,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { discover, readSettings } from "../../apps/client/gallery/catalog";

const dry: GalleryModel = Object.freeze({
  meshes: [
    {
      material: "tin",
      part: "sheet",
      color: [0.3, 0.3, 0.3] as const,
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      indices: new Uint16Array([0, 1, 2]),
    },
  ],
});
class Sheet implements GalleryBuilder {
  readonly id = "sheet";
  readonly name = "Sheet";
  readonly description = "Triangle";
  readonly category = "Stock";
  readonly tags = ["test"];
  readonly fields = ["etched", "bright"].map((key) => ({
    key,
    label: key,
    kind: "toggle" as const,
  }));
  readonly previousSettings = [{ fields: this.fields.slice(0, 1), additions: { bright: false } }];
  readonly presets = [
    { name: "Plain", description: "Bare", values: { etched: true, bright: true } },
  ];
  #stock = dry;
  build(values: GalleryValues) {
    checkedGalleryValues(this, values);
    return this.#stock;
  }
}
function prepare(model: GalleryModel, values: GalleryValues) {
  return {
    ...model,
    fracture: {
      scale: 1,
      components: [
        {
          part: "sheet",
          roughness: values.bright ? 0.2 : 0.8,
          thickness: 0.01,
          toughness: 0.5,
        },
      ],
    },
  };
}
it("isolates simulation controls and keeps the original receiver, buffers and sync return", () => {
  const source = Object.freeze(new Sheet());
  const project = vi.fn(prepare);
  const card = withGalleryFracture(source, project);
  expect(project).not.toHaveBeenCalled();
  const values = { etched: false, bright: true };
  expect(card.build({ ...values, destructible: false })).toBe(dry);
  expect(card.build(values)).toBe(dry);
  expect(project).not.toHaveBeenCalled();
  const enabled = card.build({ ...values, destructible: true });
  if ("then" in enabled) throw Error("Unexpected Promise");
  expect(enabled.meshes).toBe(dry.meshes);
  expect(enabled.fracture?.components[0]?.roughness).toBe(0.2);
  expect(project).toHaveBeenCalledExactlyOnceWith(dry, values);
  expect(dry.fracture).toBeUndefined();
  expect(source.fields).toHaveLength(2);
  expect(() => withGalleryFracture(card, project)).toThrow(/already/u);
});

it("rejects malformed direct opt-ins before any build, without rejecting legacy calls", () => {
  const source = new Sheet();
  const build = vi.spyOn(source, "build");
  const values = { etched: false, bright: true };
  const project = vi.fn(prepare);
  const enabled = vi.fn((v: GalleryValues) => prepare(dry, v));
  for (const card of [
    withGalleryFracture(source, project),
    withGalleryFracture(source, { buildEnabled: enabled }),
  ]) {
    for (const destructible of ["false", "true", 0, 1])
      expect(() => card.build({ ...values, destructible })).toThrow(/Destructible/u);
    expect(build).not.toHaveBeenCalled();
    expect(card.build(values)).toBe(dry);
    build.mockClear();
  }
  expect(project).not.toHaveBeenCalled();
  expect(enabled).not.toHaveBeenCalled();
});

it("upgrades old settings and preset drafts to disabled, but never repairs malformed input", async () => {
  const source: GalleryBuilder = new Sheet();
  const card = withGalleryFracture(
    { ...source, build: (v) => Promise.resolve(source.build(v)) },
    (m, v) => Promise.resolve(prepare(m, v)),
  );
  const { catalog } = await discover({
    "./workshop/gallery.ts": () => Promise.resolve({ default: [card] }),
  });
  expect(catalog.warnings).toEqual([]);
  const item = catalog.items[0];
  if (!item) throw Error("Missing card");
  const restore = (values: GalleryValues) =>
    readSettings(item, { version: 1, builder: item.key, values });
  expect(restore({ etched: false })).toEqual({ etched: false, bright: false, destructible: false });
  const values = restore({ etched: true, bright: true });
  expect(item.presets[0]?.values).toEqual(values);
  expect(values.destructible).toBe(false);
  expect(() => restore({ etched: 1 })).toThrow();
  expect(() => restore({ etched: true, destructible: true })).toThrow();
  expect(() => checkedGalleryValues(item, { etched: true, bright: false })).toThrow();
  expect(await card.build(values)).toBe(dry);
  const enabled = restore({ ...values, destructible: true });
  expect((await card.build(enabled)).fracture).toBeDefined();
});

it("allows private assembly evidence without a second geometry pass", async () => {
  const source = new Sheet();
  const build = vi.spyOn(source, "build");
  const buildEnabled = vi.fn((v: GalleryValues) => prepare(dry, v));
  const card = withGalleryFracture(source, { buildEnabled });
  const values = { etched: false, bright: true };
  await card.build({ ...values, destructible: true });
  expect(buildEnabled).toHaveBeenCalledExactlyOnceWith(values);
  expect(build).not.toHaveBeenCalled();
  expect(card.build({ ...values, destructible: false })).toBe(dry);
  expect(buildEnabled).toHaveBeenCalledTimes(1);
  expect(build).toHaveBeenCalledExactlyOnceWith(values);
});

it("projects and stages the precise selected mesh, even with independently sampled maps", async () => {
  const sheet: GalleryBuilder = new Sheet();
  const selected = { ...dry, meshes: [...dry.meshes] };
  const remapped = { ...dry, meshes: [...dry.meshes] };
  const geometry = vi.fn(() => selected);
  const inspection = vi.fn(() => Promise.resolve(remapped));
  const source = {
    ...sheet,
    build: sheet.build.bind(sheet),
    buildGeometry: geometry,
    buildInspection: inspection,
  };
  const project = vi.fn(prepare);
  const [card] = stagedGallery([withGalleryFracture(source, project)], { profile: "deck" });
  if (!card?.buildGeometry || !card.buildInspection) throw Error("Lost geometry capability");
  const values = { etched: false, bright: true };
  const context = { geometryQuality: "ultra" } as const;
  const input = { ...values, destructible: true };
  const sample = card.buildGeometry(input, context);
  if ("then" in sample) throw Error("Changed synchronous contract");
  expect(sample.stage?.profile).toBe("deck");
  expect(sample.meshes).toBe(selected.meshes);
  expect(geometry).toHaveBeenCalledExactlyOnceWith(values, context);
  expect(project).toHaveBeenCalledExactlyOnceWith(selected, values);
  const hd = await card.buildInspection(input, "hd", context);
  expect(hd.stage?.profile).toBe("deck");
  expect(hd.meshes).toBe(remapped.meshes);
  expect(inspection).toHaveBeenCalledExactlyOnceWith(values, "hd", context);
  expect(project).toHaveBeenLastCalledWith(remapped, values);
  expect(geometry).toHaveBeenCalledTimes(1);
  const legacy = withGalleryFracture(source, { buildEnabled: (v) => prepare(dry, v) });
  expect(() => legacy.buildGeometry?.(input, context)).toThrow(/Private fracture/);
  expect(legacy.buildGeometry?.(values, context)).toBe(selected);
});
