import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import type { SiteItem, SiteRequest } from "./model";

/** Construct the bounded surveyed terrain and optional connected frontage from the physical solver. */
export const surfaceGallery: GalleryBuilder = {
  id: "site-surface",
  name: "Surveyed site",
  description:
    "Surveyed terrain, water and vegetation with an optional path between a dwelling and a well.",
  category: "Terrain",
  tags: ["landscape", "river", "ground", "road", "compound"],
  heavy: true,
  fields: [
    { kind: "range", key: "seed", label: "Survey seed", min: 0, max: 999, step: 1 },
    { kind: "range", key: "relief", label: "Relief", min: 0, max: 4, step: 0.25, unit: "m" },
    { kind: "range", key: "vegetation", label: "Vegetation density", min: 0, max: 1, step: 0.05 },
    { kind: "toggle", key: "river", label: "Generate a river" },
    { kind: "toggle", key: "frontage", label: "Build house, well and connecting path" },
    {
      kind: "select",
      key: "detail",
      label: "Construction detail",
      options: [
        { value: "near", label: "Near" },
        { value: "far", label: "Far" },
      ],
    },
  ],
  presets: [
    {
      name: "Wayside well",
      description: "A house and a well with a verified route across a lightly wooded survey.",
      values: {
        seed: 13,
        relief: 1,
        vegetation: 0.25,
        river: false,
        frontage: true,
        detail: "near",
      },
    },
    {
      name: "Wooded river",
      description: "A river winds through a denser landscape of trees and low relief.",
      values: {
        seed: 42,
        relief: 2,
        vegetation: 0.7,
        river: true,
        frontage: false,
        detail: "near",
      },
    },
    {
      name: "Crossing to the well",
      description: "A connected frontage spans the river on a built deck with railings.",
      values: {
        seed: 8,
        relief: 1,
        vegetation: 0.25,
        river: true,
        frontage: true,
        detail: "near",
      },
    },
  ],
  async build(v) {
    const [{ solveSite }, { buildSiteGeometry }, { siteGalleryModel }] = await Promise.all([
      import("./solve"),
      import("../builders/site/index"),
      import("../builders/site/gallery-model"),
    ]);
    const style = { period: 0.18, richness: 0.7, hue: 35 };
    const items: readonly SiteItem[] = v.frontage
      ? [
          {
            id: "dwelling",
            form: "house",
            width: 3,
            depth: 3,
            floors: 1,
            style,
            support: "land",
            entrance: true,
          },
          {
            id: "well",
            form: "well",
            width: 1,
            depth: 1,
            floors: 1,
            style,
            support: "land",
            entrance: true,
          },
        ]
      : [];
    const request: SiteRequest = {
      size: 13,
      cellSize: 2.5,
      seed: Number(v.seed),
      style,
      relief: Number(v.relief),
      vegetation: Number(v.vegetation),
      rivers: v.river ? 1 : 0,
      lakes: 0,
      samples: [],
      items,
      links: v.frontage ? [{ from: "dwelling", to: "well", kind: "connect", distance: 1 }] : [],
    };
    const result = solveSite(request, { maxWork: 200_000 });
    if (result.kind !== "Witness") throw Error(result.reason + " — " + result.detail);
    const model = siteGalleryModel(
      buildSiteGeometry(result.plan, v.detail === "far" ? "far" : "near"),
    );
    return {
      ...model,
      // A site cutaway already supplies its own graded earth and lower rim.
      // Do not put another infinite terrain plane beneath the finite section.
      stage: { profile: "landscape", floor: "none", sky: "none", elevation: 0.61 },
      facts: {
        ...model.facts,
        "Survey stations": request.size ** 2,
        "Road stations": result.plan.tiles.filter((t) => t.road).length,
      },
    };
  },
};
