import { assert, expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { compactCommercialSiteBuildings } from "@scenurgy/buildings-pack/site";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierOrigin,
  planSiteFrontier,
  verifyFrontierStock,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
  urbanFootprintSitePack,
  urbanLateralSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  exportGenerationPreset,
  readGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bundledSite,
  installPinnedSiteProviders,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import previous from "../../../apps/client/player/examples/linked-turned.json?raw";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { occupiedPages } from "../settlement/street-seams";
import { continueSaved } from "../spatial/signed-companion-continue";

const stop = new AbortController().signal;
const standard = "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110";
type Group = NonNullable<SiteSketch["frontages"]>[number];
const slender: NonNullable<Group["footprint"]> = [9000, 11800, 9250, 11700];
const broad: NonNullable<Group["footprint"]> = [18000, 22700, 14000, 17100];
const publicHall: NonNullable<Group["footprint"]> = [21000, 25800, 19300, 22100];
const optIn = () =>
  installPinnedSiteProviders(
    [
      ["regional", "1.0.0"],
      ["feeder", "1.0.0"],
      ["feederbranches", "1.0.0"],
      ["blockstreet", "1.0.0"],
      ["urbanblocks", "1.0.0"],
      ["parcelinfill", "1.0.0"],
      ["streetsections", "1.0.0"],
      ["streetribbons", "1.0.0"],
      ["streetfronts", "1.0.0"],
      ["streetlanes", "1.0.0"],
      ["streetjunctions", "1.0.0"],
    ],
    [urbanLateralSitePack, urbanFootprintSitePack, compactCommercialSiteBuildings],
  );

/** New authored slopes, counts and finish. Both housing roles overlap in
 * storeys and share one public road, so neither type nor angle assigns size. */
function survey(swapped: boolean, contradiction = false, unrestricted = false): SiteSketch {
  const uv = ([a, b]: Cell): Cell => (swapped ? [b, a] : [a, b]);
  const region = {
    min: uv([5, -61]),
    end: uv([43, -8]),
    subdivide: true,
    sharedGrade: true,
    pageSeam: true,
    sideSeam: true,
  } as const;
  const petite = swapped ? "bookend" : "court";
  const wide = swapped ? "green" : "terrace";
  const count: Cell = swapped ? [3, 3] : [2, 2];
  return {
    size: 23,
    cellSize: 6.25,
    relief: swapped ? 0.82 : 0.74,
    vegetation: 0.26,
    lakes: 0,
    rivers: 0,
    style: { period: swapped ? 0.78 : 0.7, hue: swapped ? 121 : 59, richness: 0.48 },
    items: [{ id: "guide", form: "lamp", pin: uv([17, 5]) }],
    samples: [],
    links: [],
    courses: [{ id: "northwalk", layer: "road", vertices: [uv([11, 0]), uv([11, 22])] }],
    frontages: [
      {
        ...region,
        id: petite,
        type: contradiction ? "built:Dwelling" : "built:Housing",
        count,
        floors: [2, 2],
        ...(unrestricted
          ? {}
          : { footprint: contradiction ? [slender[0], slender[1], broad[2], broad[3]] : slender }),
        promenade: [uv([35, -55]), uv(swapped ? [28, -15] : [28, -14])],
        continuity: true,
      },
      {
        ...region,
        id: wide,
        type: "built:Housing",
        count: [2, 2],
        floors: [2, 2],
        ...(unrestricted ? {} : { footprint: broad }),
        walkWidth: 1.2,
      },
      {
        ...region,
        id: swapped ? "corner" : "trade",
        type: "built:Shop",
        count: [2, 2],
        floors: swapped ? [2, 2] : [3, 3],
        ...(unrestricted ? {} : { footprint: publicHall }),
        publicLead: [uv([11, -55]), uv(swapped ? [11, -15] : [11, -14])],
        style: { period: 0.56, hue: 38, richness: 0.37 },
      },
    ],
  };
}

async function publish(seed: number, sketch: SiteSketch) {
  const kit = await optIn();
  const author = siteAuthoring(() => Promise.resolve(kit), 0);
  const context = allocatePlayerDraft(parseWorldSeed(seed), "324aca97-8262-4298-a1de-be2f468d1076");
  const root = await author.genesis(context);
  const { metadata, authority } = await author.admission(context);
  const command = canonicalJson({ ...siteDraft(root, sketch), expectedRevision: 0 });
  const portable = await exportGenerationPreset(command, metadata, authority);
  const reader = readGenerationPreset(portable);
  const { command: rebound, hash } = await reader.rebind(
    metadata,
    authority,
    parseDurableId("proof:native-footprint", ""),
  );
  expect(JSON.parse(await exportGenerationPreset(rebound, metadata, authority))).toEqual(
    JSON.parse(portable),
  );
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  // Same ordinary aggregate host and basic recipient. The separately
  // installed opt-in link is supplied by the test host, not by the file.
  const writer = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const result = await writer.handle(journal, rebound, stop);
  return { kit, root, journal, before, result, metadata, authority, rebound, portable, hash };
}

/** Independently recover the native dimensions from the indexed delivered
 * pages. Reassemble opposite split halves in one world frame, then invert
 * the real street bearing. A rotated AABB is not the builder's footprint. */
function measure(field: SiteFrontier, lot: StreetPlot, detail: "near" | "far") {
  const normal = lot.frontNormal;
  assert(normal);
  const length = Math.hypot(...normal);
  const nx = normal[0] / length,
    nz = normal[1] / length;
  let xmin = Infinity,
    xmax = -Infinity,
    zmin = Infinity,
    zmax = -Infinity,
    count = 0;
  for (const cell of occupiedPages(lot.item)) {
    const { geometry } = buildFrontierBlock(field, cell, detail);
    assert(geometry && verifyFrontierStock(field, cell, geometry));
    const [dx, dz] = frontierOrigin(field.plan, cell);
    for (const batch of geometry.batches)
      for (const part of batch.parts) {
        if (part.owner !== lot.item.id || part.part === "frontage.walk") continue;
        count += part.faceCount;
        for (let k = 3 * part.firstFace; k < 3 * (part.firstFace + part.faceCount); k++) {
          const i = Number(batch.indices[k]) * 3;
          const x = Number(batch.positions[i]) + dx,
            z = Number(batch.positions[i + 2]) + dz;
          const u = nz * x - nx * z,
            v = nx * x + nz * z;
          xmin = Math.min(u, xmin);
          xmax = Math.max(u, xmax);
          zmin = Math.min(v, zmin);
          zmax = Math.max(v, zmax);
        }
      }
  }
  expect(count).toBeGreaterThan(0);
  return [(xmax - xmin) * 1000, (zmax - zmin) * 1000] as const;
}

async function recover(birth: Awaited<ReturnType<typeof publish>>) {
  assert(birth.result.kind === "Committed", canonicalJson(birth.result));
  expect(birth.result.outcome.hash).toBe(birth.hash);
  const saved = birth.journal.captureRootCheckpoint();
  const kit = await optIn();
  expect(kit.metadata.lock).toBe(birth.kit.metadata.lock);
  const cold = WorldJournal.recover(birth.root, structuredClone(saved));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  assert(field.kind === "Planned" && plan.districts);
  return { request, plan, field, kit, cold, plots: plan.districts };
}

it("selects two real sizes for the same abstract housing type and keeps the measured streets after cold recovery", async () => {
  const seed = 486201;
  const authored = survey(false);
  const original = await recover(await publish(seed, survey(false, false, true)));
  expect(original.plots.filter((lot) => lot.zone === "terrace").map((p) => p.item.form)).toEqual([
    "built:Dwelling",
    "built:Dwelling",
  ]);
  const born = await publish(seed, authored);
  const { request, plan, plots, field, kit, cold } = await recover(born);
  expect(plan.blockStreets).toEqual(original.plan.blockStreets);
  expect(plan.placed).toEqual(original.plan.placed);
  expect(
    cold
      .batchAtRevision(1)
      ?.events.some(
        (event) =>
          event.kind === "Asset.Bind" &&
          Object.hasOwn(event.binding.recipe.construction, "siteSource"),
      ),
  ).toBe(true);
  assert(authored.frontages && request.frontages);
  expect(request.frontages).toEqual(authored.frontages);
  expect(checkDistricts(request, plan, kit)).toBe(true);
  expect(plan.placed.find((item) => item.id === "guide")?.at).toEqual([17, 5]);
  expect(plan.blockStreets).toHaveLength(1);
  expect(plots.length).toBe(6);
  expect(new Set(plots.map((lot) => lot.item.turn)).size).toBeGreaterThan(1);
  const evidence: { form: string; widthMm: number; depthMm: number }[] = [];
  for (const [i, group] of authored.frontages.entries()) {
    assert(group.footprint);
    const [minW, maxW, minD, maxD] = group.footprint;
    const same = plots.filter((lot) => lot.zone === group.id);
    expect(same).toHaveLength(group.count[0]);
    for (const lot of same) {
      expect(lot.item.form).toBe(["built:Dwelling", "built:Apartments", "built:Shop"][i]);
      expect(lot.item.floors).toBe(group.floors?.[0]);
      const near = measure(field, lot, "near");
      const far = measure(field, lot, "far");
      expect(near[0]).toBeGreaterThanOrEqual(minW);
      expect(near[0]).toBeLessThanOrEqual(maxW);
      expect(near[1]).toBeGreaterThanOrEqual(minD);
      expect(near[1]).toBeLessThanOrEqual(maxD);
      expect(far[0]).toBeCloseTo(near[0], 3);
      expect(far[1]).toBeCloseTo(near[1], 3);
      evidence.push({
        form: lot.item.form,
        widthMm: Math.round(near[0]),
        depthMm: Math.round(near[1]),
      });
    }
  }
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info("NATIVE FOOTPRINT", JSON.stringify({ lock: kit.metadata.lock, evidence }));
  // Tightening just the native depth must fail a physically checked layout,
  // even when the authored orientation, parcel and actual roads are untouched.
  const [target, ...siblings] = request.frontages;
  assert(target);
  expect(
    checkDistricts(
      {
        ...request,
        frontages: [
          { ...target, footprint: [slender[0], slender[1], broad[2], broad[3]] },
          ...siblings,
        ],
      },
      plan,
      kit,
    ),
  ).toBe(false);
}, 32_000);

it("refuses a physically impossible depth on a fixed residence without publishing any group or pinned item", async () => {
  const { journal, before, result } = await publish(486201, survey(false, true));
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Unresolved" });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);
}, 30_000);

it("preserves the unchanged budget and atomic failure when wider stock exceeds the opposing page allowance", async () => {
  const seed = 918283;
  // Seven addresses fit on the transposed street without the new demand,
  // but choosing only compact alternatives does not satisfy its broad band.
  const light = await recover(await publish(seed, survey(true, false, true)));
  expect(light.plots).toHaveLength(7);
  expect(
    light.plots
      .filter((lot) => lot.zone === "green")
      .every((lot) => measure(light.field, lot, "near")[0] < broad[0]),
  ).toBe(true);
  const { journal, before, result } = await publish(seed, survey(true));
  expect(result, canonicalJson(result)).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);
}, 28_000);

it("does not change or broaden the original editable Turned district", async () => {
  const { capability, request } = await rebindPlayerPreset(previous);
  const root = await capability.genesis(request);
  const world = new WorldJournal(root);
  const result = await (await installedWorldGeneration()).handle(world, request.command, stop);
  assert(result.kind === "Committed", canonicalJson(result));
  const { journal } = await continueSaved(world.captureRootCheckpoint());
  const { plan } = await restoreSite(journal, undefined, await siteForLock(root.catalog));
  expect(await canonicalHash(plan)).toBe(
    "8bbb3c45d91f31a1fed32fba2742b02a62ed01ae84bf39e41a366b4fce9f5b28",
  );
  expect((await bundledSite()).metadata.lock).toBe(standard);
  const revised = JSON.parse(previous) as { intent: { constraints: unknown[] } };
  revised.intent.constraints.push({
    id: "native-rooms",
    op: "urbanrims:footprint",
    args: ["eastresidents", ...broad],
    strength: "hard",
  });
  await expect(rebindPlayerPreset(canonicalJson(revised))).rejects.toThrow(
    "Unknown catalog symbol",
  );
}, 30_000);
