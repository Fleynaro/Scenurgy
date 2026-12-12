import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { GalleryBuilder, GalleryMesh } from "@scenurgy/asset-sdk";
import { Parameters, readHexColor } from "../../apps/client/gallery/Parameters";
import {
  acceptsKey,
  checkedValues,
  curated,
  discover,
  matches,
  measure,
} from "../../apps/client/gallery/catalog";
import { ImageCache } from "../../apps/client/gallery/session";

const mesh: GalleryMesh = {
  part: "rim",
  material: "clay",
  color: [0.8, 0.7, 0.3],
  positions: new Float32Array([3, 2, 1, 5, 2, 1, 3, 6, 1, 999, 999, 999]),
  indices: new Uint16Array([0, 1, 2]),
};
const sample: GalleryBuilder = {
  id: "saucer",
  name: "Serving dish",
  description: "Glazed ceramic surface",
  category: "Pottery",
  tags: ["studio"],
  fields: [
    { kind: "range", key: "diameter", label: "Diameter", min: 0.1, max: 1.1, step: 0.1 },
    { kind: "toggle", key: "gloss", label: "Polished" },
  ],
  presets: [{ name: "Dinner", description: "A deep lip", values: { diameter: 0.3, gloss: true } }],
  build() {
    throw Error("Discovery must not build any geometry");
  },
};
const load =
  (...entries: GalleryBuilder[]) =>
  () =>
    Promise.resolve({ default: entries });
describe("builder browser", () => {
  it("keeps RGB bytes exact in the editor, settings and worker schema", () => {
    const field = {
      key: "glaze",
      label: "Glaze",
      kind: "range",
      display: "color",
      min: 0,
      max: 0xffffff,
      step: 1,
    } as const;
    for (const [text, rgb] of [
      ["#000000", 0],
      ["  00aB01 ", 0x00ab01],
      ["#FFFFFF", 0xffffff],
    ] as const) {
      const draft = checkedValues({ fields: [field] }, { glaze: readHexColor(text) });
      expect(draft.glaze).toBe(rgb);
    }
    for (const text of ["", "#123", "#ff12zz", "0x00aabb", "#12345678", "123456!"]) {
      expect(readHexColor(text)).toBeUndefined();
    }
    expect(() => checkedValues({ fields: [field] }, { glaze: "#123456" })).toThrow();
    // Exercise the actual markup with an unrelated pack and control name.
    // A narrower domain keeps its slider even with an invalid display hint.
    const render = (count: number, max: number) => {
      const toggles = Array.from({ length: count }, (_, i) => ({
        kind: "toggle" as const,
        key: "toggle" + String(i),
        label: "Option " + String(i),
        group: "Set " + String(i),
      }));
      const fields = [{ ...field, max }, ...toggles];
      const values = checkedValues(
        { fields },
        {
          glaze: 0xab01,
          ...Object.fromEntries(toggles.map((f) => [f.key, false])),
        },
      );
      return renderToStaticMarkup(
        createElement(Parameters, {
          item: {
            ...sample,
            key: "craft/saucer",
            pack: "craft",
            fields,
            presets: [{ name: "Azure", description: "Blue glaze", values }],
          },
          values,
          onInput: () => {},
          apply: () => {},
        }),
      );
    };
    const full = render(6, 0xffffff);
    expect(full).toContain('type="color"');
    expect(full).toContain('value="#00ab01"');
    expect(full).toContain('aria-label="Glaze hex"');
    expect(full).toContain('value="#00AB01"');
    expect(full).toContain("All groups");
    const small = render(5, 0xffff);
    expect(small).not.toContain("Parameter group");
    expect(small).not.toContain('type="color"');
    expect(small).toContain('type="range"');
  });
  it("accepts a new pack with overlapping local IDs and isolates failed imports and definitions", async () => {
    const { catalog, builders } = await discover({
      "../craft/gallery.ts": load(
        sample,
        { ...sample, id: "bowl", rigged: true },
        { ...sample, id: "amphora", heavy: true },
        sample,
      ),
      "../travel/gallery.ts": load(sample, { ...sample, id: "cup", presets: [] }),
      "../absent/gallery.ts": () => Promise.reject(new Error("offline")),
    });
    expect(catalog.warnings).toHaveLength(3);
    expect(builders.size).toBe(4);
    expect(catalog.items.filter((item) => item.rigged).map((item) => item.key)).toEqual([
      "craft/bowl",
    ]);
    const sorted = curated(structuredClone(catalog.items));
    expect(sorted.map((i) => i.key)).toEqual([
      "craft/saucer",
      "travel/saucer",
      "craft/bowl",
      "craft/amphora",
    ]);
    expect(sorted.filter((c) => matches(c, " cERamIc  dinner Polished CRAFT "))).toHaveLength(3);
    expect(sorted.filter((c) => matches(c, "travel unknown"))).toHaveLength(0);
  });
  it("reads previous gallery keys without creating callable aliases or shadowing other cards", async () => {
    const { catalog, builders } = await discover({
      "../craft/gallery.ts": load({
        ...sample,
        previousKeys: ["old/dish", "old/shared", "travel/saucer", "../invalid"],
      }),
      "../travel/gallery.ts": load({ ...sample, previousKeys: ["old/shared"] }),
    });
    expect([...builders.keys()]).toEqual(["craft/saucer", "travel/saucer"]);
    expect(catalog.warnings).toHaveLength(3);
    const matching = (key: unknown) =>
      catalog.items.filter((c) => acceptsKey(c, key)).map((c) => c.key);
    expect(matching("old/dish")).toEqual(["craft/saucer"]);
    expect(matching("travel/saucer")).toEqual(["travel/saucer"]);
    for (const invalid of ["old/shared", "../invalid", null, ["old/dish"]]) {
      expect(matching(invalid)).toEqual([]);
    }
  });
  it("rejects non-step, unknown, out-of-bounds or untyped recipe controls", () => {
    const valid = { diameter: 0.3, gloss: true };
    expect(checkedValues(sample, valid)).toEqual(valid);
    for (const invalid of [
      null,
      {},
      [],
      { ...valid, unknown: "x" },
      { ...valid, gloss: 1 },
      ...[-1, NaN, 1.2, 0.35, Infinity, "0.3"].map((diameter) => ({ ...valid, diameter })),
    ])
      expect(() => checkedValues(sample, invalid)).toThrow();
  });
  it("bounds geometry by referenced vertices and rejects invalid streams", () => {
    expect(measure({ meshes: [mesh] })).toMatchObject({
      size: [2, 4, 0],
      triangles: 1,
      vertices: 4,
    });
    for (const invalid of [
      { indices: new Uint32Array([0, 1, 4]) },
      { colors: new Float32Array(4) },
      { normals: new Float32Array(2) },
      { indices: new Uint32Array([0, 0, 0]) },
    ])
      expect(() => measure({ meshes: [{ ...mesh, ...invalid }] })).toThrow();
  });
  it("bounds encoded preview bytes, including replacements and least-recently used eviction", () => {
    const cache = new ImageCache(6);
    const image = new Blob(["abc"]);
    cache.write("one", image);
    cache.write("two", image);
    cache.read("one");
    cache.write("three", image);
    expect(cache.read("two")).toBeUndefined();
    cache.write("one", new Blob(["a"]));
    cache.write("other", new Blob(["bc"]));
    expect(cache.read("three")).toBe(image);
    cache.write("large", new Blob(["oversized"]));
    expect(cache.read("large")).toBeUndefined();
  });
});

it("filters dependent controls after worker transfer without discarding dormant values", async () => {
  const fields = [
    ...sample.fields,
    {
      kind: "toggle" as const,
      key: "rim",
      label: "Paint rim",
      visibleWhen: [{ gloss: [true], diameter: [0.3, 0.5] }, { diameter: [0.7] }],
    },
  ];
  const draft = { diameter: 0.3, gloss: false, rim: true };
  const builder = {
    ...sample,
    fields,
    presets: [{ name: "Rim", description: "Colour", values: draft }],
  };
  const { catalog } = await discover({ "craft/gallery.ts": load(builder) });
  const item = structuredClone(catalog.items[0]);
  if (!item) throw Error("Missing conditional builder");
  const render = (diameter: number, gloss: boolean) =>
    renderToStaticMarkup(
      createElement(Parameters, {
        item,
        values: checkedValues(item, { ...draft, diameter, gloss }),
        onInput: () => {},
        apply: () => {},
      }),
    );
  expect(render(0.3, false)).not.toContain("Paint rim");
  expect(render(0.5, true)).toContain("Paint rim");
  expect(render(0.7, false)).toContain("Paint rim");
  expect(checkedValues(item, draft)).toEqual(draft);
  expect(() => checkedValues(item, { diameter: 0.3, gloss: false })).toThrow();
  const bad = await discover({
    "craft/gallery.ts": load({
      ...builder,
      fields: [
        ...sample.fields,
        { key: "rim", label: "Paint", kind: "toggle", visibleWhen: [{ absent: [true] }] },
      ],
    }),
  });
  expect(bad.catalog.items).toHaveLength(0);
});
