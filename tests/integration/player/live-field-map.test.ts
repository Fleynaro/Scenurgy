import { expect, it } from "vitest";
import { author, canonicalJson } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  strataSitePack,
} from "@scenurgy/settlement-pack/specialists/input";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  createMapReview,
  changeDrawing,
} from "../../../apps/client/player/site-editor/vector-review";
import { changeZoneField } from "../../../apps/client/player/site-editor/zone-fields";
import { linkedScopes } from "../../../apps/client/player/site-editor/linked-scopes";
import { clearing, treeSeed, nonce } from "./live-field-input";

const cell = (x: number, z: number) => z * clearing.size + x;
it("shows only the winning source on each channel and moves the default without moving paint", () => {
  const review = createMapReview(),
    base = review(clearing);
  expect(base.terrain).toEqual([]);
  expect(base.warnings.size).toBe(0);
  expect(base.inherited?.get(cell(4, 8))).toEqual([
    { at: [4, 8], layer: "height", value: 0.35, zones: ["cape"] },
  ]);
  expect(base.paint.get(cell(4, 8))).toEqual({ height: 0.35, forest: 0.67 });
  expect(base.inherited?.get(cell(5, 8))).toContainEqual({
    at: [5, 8],
    layer: "forest",
    value: 0,
    zones: ["yard"],
  });
  const yard = clearing.zones?.[1];
  if (!yard) throw Error("Lost yard");
  const moved = changeDrawing(clearing, "zone.yard", {
    ...yard,
    vertices: [
      [2, 2],
      [9, 2],
      [9, 4],
      [2, 4],
    ],
  });
  const after = review(moved);
  expect(after.cells.get("zone.cape")).toBe(base.cells.get("zone.cape"));
  expect(after.inherited?.get(cell(5, 8))).toContainEqual({
    at: [5, 8],
    layer: "forest",
    value: 0.3141592653589793,
    zones: ["cape"],
  });
  expect(after.paint.get(cell(5, 3))).toEqual({ height: 0.35, forest: 0 });
  expect(after.paint.get(cell(4, 8))).toEqual(base.paint.get(cell(4, 8)));
  expect(moved.samples).toBe(clearing.samples);
  expect(after.paint.get(cell(13, 11))).toBeUndefined(); // concave bite
});
it("never guesses a shoulder winner, even if an unrelated cell layer was painted", () => {
  const review = createMapReview();
  const overlap: SiteSketch = {
    ...clearing,
    zones: [
      ...(clearing.zones ?? []),
      {
        id: "shoulder",
        vertices: [
          [7, 10],
          [12, 10],
          [12, 13],
          [7, 13],
        ],
      },
    ],
    zoneFields: [...(clearing.zoneFields ?? []), { zone: "shoulder", layer: "forest", value: 0.5 }],
    samples: [
      { at: [7, 10], layer: "height", value: 0.8 },
      { at: [7, 11], layer: "forest", value: 0 },
    ],
  };
  for (const request of [
    overlap,
    { ...overlap, zoneFields: [...(overlap.zoneFields ?? [])].reverse() },
  ]) {
    const map = review(request);
    expect(map.warnings.get(cell(7, 10))).toMatch(/shoulder, yard disagree on forest/u);
    expect(map.paint.get(cell(7, 10))).toEqual({ height: 0.8 });
    expect(map.warnings.has(cell(7, 11))).toBe(false);
    expect(map.paint.get(cell(7, 11))).toEqual({ height: 0.35, forest: 0 });
    expect(map.inherited?.get(cell(7, 11))).toHaveLength(1);
    expect(map.warnings.has(cell(8, 10))).toBe(true);
    expect(map.warnings.has(cell(10, 10))).toBe(false);
    expect(map.paint.get(cell(10, 10))).toEqual({ forest: 0.5 });
  }
});
it("keeps hard lines independent of defaults, and applies only deliberate edits", () => {
  const review = createMapReview(),
    base = changeZoneField(clearing, "yard", "road", 0);
  const course: SiteSketch = {
    ...base,
    courses: [
      {
        id: "arc",
        layer: "road",
        vertices: [
          [5, 8],
          [7, 8],
        ],
      },
    ],
  };
  expect(review(course).warnings.get(cell(6, 8))).toMatch(
    /Course requires road 1 but yard supplies 0/u,
  );
  const fixed = review({
    ...course,
    samples: [...course.samples, { at: [6, 8], layer: "road", value: 1 }],
  });
  expect(fixed.warnings.size).toBe(2);
  expect(fixed.warnings.has(cell(6, 8))).toBe(false);
  expect(fixed.paint.get(cell(6, 8))).toEqual({ road: 1, forest: 0, height: 0.35 });
  const revised = changeZoneField(base, "cape", "forest", 0.71);
  expect(revised.zoneFields?.[0]).toEqual({ zone: "cape", layer: "forest", value: 0.71 });
  expect(revised.zoneFields?.[1]).toBe(base.zoneFields?.[1]);
  expect(changeZoneField(revised, "cape", "forest", 0.71)).toBe(revised);
  expect(changeZoneField(base, "yard", "road")).toEqual(clearing);
  expect(() => changeZoneField(base, "yard", "water", 0.5)).toThrow(/absent/u);
  expect(() => changeZoneField(base, "elsewhere", "height", 1)).toThrow(/region/u);
  expect(() => changeZoneField(base, "yard", "height", NaN)).toThrow(/between/u);
  const square: SiteSketch = {
    ...clearing,
    size: 48,
    zones: [
      {
        id: "all",
        vertices: [
          [0, 0],
          [48, 0],
          [48, 48],
          [0, 48],
        ],
      },
    ],
    zoneFields: [
      { zone: "all", layer: "forest", value: 0.5 },
      { zone: "all", layer: "height", value: 0.7 },
    ],
    items: [],
  };
  const overload = review(square);
  expect(overload.terrain).toEqual([expect.stringContaining("4,096")]);
  expect(overload.inherited).toBeUndefined();
  expect(overload.paint.size).toBe(1);
});

it("discloses a structurally linked assignment without copying it into the form", async () => {
  const row = author.require(
    "night",
    "strata:field",
    author.shape("zone.yard"),
    "height",
    0.612345678901,
  );
  const linked = linkedScopes([row], clearing);
  expect(linked.field("yard", "height")).toBe(true);
  expect(linked.field("yard", "forest")).toBe(false);
  const merged = linked.project(clearing);
  expect(createMapReview()(merged).paint.get(cell(4, 8))).toEqual({
    height: 0.612345678901,
    forest: 0.67,
  });
  expect(() => {
    linked.protect(changeZoneField(clearing, "yard", "height", 0));
  }).toThrow(/linked default/u);
  expect(() => {
    linked.protect({ ...clearing, zones: [] });
  }).toThrow(/linked default/u);
  expect(() => {
    linked.protect(changeZoneField(clearing, "yard", "forest", 0.02));
  }).not.toThrow();
  expect(clearing.zoneFields).toHaveLength(3);
  const kit = await installSiteProviders([districtSitePack, strataSitePack]);
  const site = siteAuthoring(() => Promise.resolve(kit));
  const basic = await site.author(treeSeed, nonce, new Map([["sketch", canonicalJson(clearing)]]));
  const advanced = await site.review(
    basic,
    basic.command.replace('"constraints":[', '"constraints":[' + canonicalJson(row) + ","),
  );
  const editable = await site.editFields?.link?.(advanced);
  if (!editable) throw Error("Could not expose the direct fields beside a hard assignment");
  expect(editable.descriptors.map((d) => d.text)).toEqual([canonicalJson(row)]);
  expect(JSON.parse(editable.fields.get("sketch") ?? "{}")).toEqual(clearing);
  expect((await editable.author(treeSeed, nonce, editable.fields)).hash).toEqual(advanced.hash);
});
