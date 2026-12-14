import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryFixture } from "@scenurgy/asset-sdk/gallery-provider";
/** Viewer-only examples and controls for the pack-owned Tidemark courier builder. */
export default {
  id: "tidemark",
  name: "Tidemark courier",
  description:
    "Inspect the Meridian mail boat’s twin runners, wheelhouse and sealed mail compartment.",
  category: "Vehicles",
  tags: ["Authored", "Courier", "GLB"],
  fields: [
    {
      key: "finish",
      label: "Livery",
      kind: "select",
      options: [
        {
          value: "postal",
          label: "Postal orange",
        },
        {
          value: "harbor",
          label: "Harbor teal",
        },
      ],
    },
    {
      key: "lod",
      label: "Geometry detail",
      kind: "select",
      options: [
        {
          value: "near",
          label: "Refined",
        },
        {
          value: "far",
          label: "Coarse",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Postal service",
      description: "Refined runners and postal orange lacquer.",
      values: {
        finish: "postal",
        lod: "near",
      },
    },
    {
      name: "Harbor duty",
      description: "Coarse runners and teal harbor lacquer.",
      values: {
        finish: "harbor",
        lod: "far",
      },
    },
  ],
  async build(values) {
    const { linkMeridianCourier, meridianManifest, bundledTidemarkSource, tidemarkDesign } =
      await import("../index");
    return buildGalleryFixture(
      meridianManifest,
      (pin) => linkMeridianCourier(pin, bundledTidemarkSource),
      { design: tidemarkDesign, finish: String(values.finish) },
      values.lod === "near" ? 0 : 1,
      1,
      {
        "meridian:postal": { rgb: 0xce7435, roughness: 0.39, metallic: 0.22 },
        "meridian:harbor": { rgb: 0x258d89, roughness: 0.39, metallic: 0.22 },
        "meridian:alloy": { rgb: 0x8f9faa, roughness: 0.38, metallic: 0.63 },
        "meridian:sealedGlass": { rgb: 0x233c5b, roughness: 0.21, metallic: 0.31 },
      },
      {
        preview(_settings, stock) {
          const chest = stock.parts.find(
            (p) => p.id === "mailChest" && p.type === "meridian:MailCompartment",
          );
          const deck = stock.parts.find(
            (p) => p.id === "bridge" && p.type === "meridian:BridgeDeck",
          );
          if (!chest || !deck) throw Error("Missing Tidemark cargo station");
          const cargo = stock.colliders.find((c) => c.part === chest.id);
          const landing = stock.colliders.find((c) => c.part === deck.id);
          if (
            cargo?.response !== "solid" ||
            landing?.response !== "solid" ||
            cargo.shape.kind !== "box" ||
            landing.shape.kind !== "box"
          )
            throw Error("Missing Tidemark cargo bounds");

          // The sealed compartment is a single item, not a hinged lid. Lift
          // it from its recess before travelling aft; at the end of the run
          // lower it into the 2.1 m open channel, not on top of a float.
          const bottom = chest.pose.position[1] + cargo.pose.position[1] - cargo.shape.size[1] / 2;
          const clearance =
            deck.pose.position[1] + landing.pose.position[1] + landing.shape.size[1] / 2 + 0.13;
          const stern =
            deck.pose.position[2] + landing.pose.position[2] - landing.shape.size[2] / 2;
          const front = chest.pose.position[2] + cargo.pose.position[2] + cargo.shape.size[2] / 2;
          const root = chest.id;
          return {
            joints: [
              {
                id: "unload",
                path: [root],
                label: "Mail chest",
                initial: 0,
                durationTicks: 168,
                stops: [
                  { id: "stowed", label: "Stow", value: 0 },
                  { id: "ashore", label: "Unload", value: 1 },
                ],
                motions: [
                  { root, kind: "translate", phase: [0, 0.25], delta: [0, clearance - bottom, 0] },
                  {
                    root,
                    kind: "translate",
                    phase: [0.25, 0.75],
                    delta: [0, 0, stern - 0.5 - front],
                  },
                  {
                    root,
                    kind: "translate",
                    phase: [0.75, 1],
                    delta: [0, stock.bounds.min[1] - clearance, 0],
                  },
                ],
              },
            ],
          };
        },
      },
    );
  },
} satisfies GalleryBuilder;
