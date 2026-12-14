import { expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed, type GenerationDraft } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  verifyFrontierStock,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { route } from "../settlement/site-footpath";

const legacyQuarter = { period: 0.47, richness: 0.54, hue: 76 };
const interior = { richness: 0.63, hue: 38 };
const deskStyle = { period: 0.84, richness: interior.richness, hue: 0 };
const seed = parseWorldSeed(88031);
const roomCentre: Cell = [7, 10];
const suffix = "b94a1dfe-1085-4f29-9586-872444f7fe49";
const signal = new AbortController().signal;
const tiers = ["near", "far"] as const;

/** @param style - Outer defaults, independent of the district and exact role overrides.
 * @param contradictory - Require a second incompatible exact era for one role.
 * @returns Ordinary Standard authoring, review, transfer-independent writer and cold receipt. */
async function signedWorld(style: SiteStyle, contradictory = false) {
  const kit = await bundledSite();
  const context = allocatePlayerDraft(seed, suffix);
  const { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, context);
  const sketch: SiteSketch = {
    size: 37,
    cellSize: 4,
    relief: 2.1,
    vegetation: 0.19,
    rivers: 0,
    lakes: 0,
    style,
    zones: [
      {
        id: "inside",
        vertices: [
          [0, 0],
          [37, 0],
          [37, 37],
          [0, 37],
        ],
      },
    ],
    samples: [],
    items: [
      { id: "hall", form: "rooms:Interior", floors: 2, pin: roomCentre, region: [3, 4, 16, 27] },
      { id: "desk", form: "furnish:WritingDesk" },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "coffer", form: "props:TravelChest" },
    ],
    links: [
      { kind: "servedBy", from: "hall", to: "desk" },
      { kind: "servedBy", from: "desk", to: "seat" },
      { kind: "servedBy", from: "hall", to: "coffer" },
    ],
    courses: [
      {
        id: "north-spine",
        layer: "road",
        vertices: [
          [3, 19],
          [36, 19],
        ],
      },
      {
        id: "south-spine",
        layer: "road",
        vertices: [
          [3, 29],
          [36, 29],
        ],
      },
      {
        id: "cross-spines",
        layer: "road",
        vertices: [
          [3, 19],
          [3, 29],
        ],
      },
    ],
    frontages: [
      {
        id: "ordinary-bank",
        type: "built:Housing",
        min: [39, 24],
        end: [63, 36],
        count: [1, 1],
        floors: [2, 2],
      },
      {
        id: "overridden-bank",
        type: "built:Housing",
        min: [39, 12],
        end: [63, 23],
        count: [1, 1],
        floors: [2, 2],
        style: legacyQuarter,
      },
    ],
  };
  const base = await capability.author(seed, suffix, new Map([["sketch", canonicalJson(sketch)]]));
  const source = JSON.parse(base.command) as GenerationDraft;
  const reviewed = await capability.review(
    context,
    canonicalJson({
      ...source,
      constraints: [
        author.require(
          "room-richer",
          "palette:richnessIn",
          author.shape("zone.inside"),
          interior.richness,
        ),
        author.require("darker-room", "palette:hueIn", author.shape("zone.inside"), interior.hue),
        author.require("desk-red", "palette:hue", author.ref("desk"), deskStyle.hue),
        ...(contradictory
          ? [author.require("desk-before", "palette:period", author.ref("desk"), 0.12)]
          : []),
        ...source.constraints,
        author.require("desk-after", "palette:period", author.ref("desk"), deskStyle.period),
      ],
    }),
  );
  const journal = new WorldJournal(genesis);
  const before = journal.snapshot();
  const writer = await installedWorldGeneration();
  const result = await writer.handle(journal, reviewed.command, signal);
  return { result, journal, before, genesis };
}

/** @param geometry - Indexed physical Site output at one actual LOD.
 * @param owner - Verified persistent owner of this build, not a whole-world digest.
 * @returns Visible native thickness/height, component face counts and actual
 * drawn swatches/materials. Extents are measured relative to the object, so
 * an independent solver moving a furnishing cannot fake a shape difference. */
function observed(geometry: SiteGeometry, owner: string) {
  const counts = new Map<string, number>();
  const finishes = new Set<string>();
  for (const { parts, material, indices, colors } of geometry.batches)
    for (const p of parts) {
      if (p.owner !== owner) continue;
      counts.set(p.part, (counts.get(p.part) ?? 0) + p.faceCount);
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); ++i) {
        const vertex = indices[i];
        if (vertex === undefined) throw Error("Missing native indexed corner");
        finishes.add(
          material + ":" + Array.from(colors.subarray(4 * vertex, 4 * vertex + 3)).join(","),
        );
      }
    }
  const extent = geometry.owners.find(({ id }) => id === owner)?.bounds;
  if (!extent || !counts.size || !finishes.size) throw Error("Missing measured construction");
  const x = extent.max[0] - extent.min[0];
  const z = extent.max[2] - extent.min[2];
  return {
    geometry: {
      parts: [...counts].sort(),
      spanMm: [
        Math.round(Math.min(x, z) * 1000),
        Math.round((extent.max[1] - extent.min[1]) * 1000),
        Math.round(Math.max(x, z) * 1000),
      ],
    },
    materials: [...finishes].sort(),
  };
}

/** @param style - Map-wide defaults being varied.
 * @returns Both construction tiers independently rebuilt under the exact cold reader. */
async function trace(style: SiteStyle) {
  const { journal, result, genesis } = await signedWorld(style);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const checkpoint = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(checkpoint));
  const kit = await siteForLock(cold.head().catalog);
  const { plan, request } = await restoreSite(cold, undefined, kit);
  expect(plan.placed.find(({ id }) => id === "hall")).toMatchObject({
    at: roomCentre,
    style: { ...style, ...interior },
  });
  expect(plan.placed.find(({ id }) => id === "desk")).toMatchObject({
    style: deskStyle,
    bay: { owner: "hall" },
  });
  expect(plan.placed.find(({ id }) => id === "coffer")).toMatchObject({
    style: { ...style, ...interior },
    bay: { owner: "hall" },
  });
  const district = (id: string, applied: SiteStyle) => {
    const plots = plan.districts?.filter(({ zone }) => zone === id);
    expect(plots).toHaveLength(1);
    const chosen = plots?.[0];
    if (!chosen) throw Error("Missing legitimate signed district");
    expect(chosen.item).toMatchObject({ floors: 2, style: applied });
    return chosen;
  };
  const ordinary = district("ordinary-bank", style);
  const override = district("overridden-bank", legacyQuarter);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  expect(route(plan, [36, 19], [36, 29]).length).toBeGreaterThan(0);
  const roads = [ordinary, override].map((p) => {
    expect(field.sample(...p.front)).toMatchObject({ road: true, water: false, port: p.port });
    return { at: p.item.at, front: p.front, port: p.port };
  });
  const measures = tiers.map((detail) => {
    const districtMesh = (plot: typeof ordinary) => {
      const page: Cell = [
        Math.floor(plot.item.at[0] / frontierSide),
        Math.floor(plot.item.at[1] / frontierSide),
      ];
      const { geometry } = buildFrontierBlock(field, page, detail);
      if (!geometry) throw Error("Missing continuing geometry");
      return observed(geometry, plot.item.id);
    };
    const close = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    return {
      desk: observed(close, "desk"),
      coffer: observed(close, "coffer"),
      ordinary: districtMesh(ordinary),
      override: districtMesh(override),
    };
  });
  for (const p of [ordinary, override]) {
    const page: Cell = [
      Math.floor(p.item.at[0] / frontierSide),
      Math.floor(p.item.at[1] / frontierSide),
    ];
    const { geometry } = buildFrontierBlock(field, page);
    if (!geometry) throw Error("Missing signed owner for independent proof");
    expect(verifyFrontierStock(field, page, geometry)).toBe(true);
  }
  expect(cold.captureRootCheckpoint()).toEqual(checkpoint);
  return { measures, roads };
}

it("uses independent era/finish controls in two physically connected district styles and native furnishings", async () => {
  const early = await trace({ period: 0.18, richness: 0.29, hue: 108 });
  const late = await trace({ period: 0.71, richness: 0.64, hue: 268 });
  expect(early.roads).toEqual(late.roads);
  for (const [i, original] of early.measures.entries()) {
    const revised = late.measures[i];
    if (!revised) throw Error("Missing detail tier");
    expect(original.desk).toEqual(revised.desk);
    expect(original.override).toEqual(revised.override);
    for (const id of ["ordinary", "coffer"] as const) {
      expect(original[id].geometry).not.toEqual(revised[id].geometry);
      expect(original[id].materials).not.toEqual(revised[id].materials);
    }
  }
}, 30000);

it("refuses contradictory exact era requirements without publishing even a valid district prefix", async () => {
  const closed = await signedWorld({ period: 0.32, richness: 0.49, hue: 170 }, true);
  expect(closed.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(closed.journal.head()).toBe(closed.before.head);
  expect(closed.journal.read()).toBe(closed.before.view);
  expect(closed.journal.batches(undefined, 2)).toEqual([]);
  expect(closed.journal.commandReceipts(undefined, 2)).toEqual([]);
});
