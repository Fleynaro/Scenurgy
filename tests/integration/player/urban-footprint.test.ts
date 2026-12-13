import { assert, expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { ReviewedPlayerRequest } from "@scenurgy/player-sdk";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteGeometry, SiteRequest, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  checkDistricts,
  frontierOrigin,
  planSiteFrontier,
  verifyFrontierStock,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { openRequirementEditor } from "@scenurgy/world-host/requirement-editor";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { urbanFootprintCatalog } from "../../../apps/client/composition/site/urban-footprint.edition";
import { openFrontierReader } from "../../../apps/client/compute/site";
import {
  authoringTools,
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import editable from "../../../apps/client/player/examples/native-footprints.json?raw";
import previous from "../../../apps/client/player/examples/linked-turned.json?raw";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { transport } from "../assets/site-transport";
import { occupiedPages } from "../settlement/street-seams";
import { continueSaved } from "../spatial/signed-companion-continue";

const stop = new AbortController().signal;
const standard = "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110";
type Group = NonNullable<SiteSketch["frontages"]>[number];
const slender: NonNullable<Group["footprint"]> = [9000, 11800, 9250, 11700];
const broad: NonNullable<Group["footprint"]> = [18000, 22700, 14000, 17100];
const publicHall: NonNullable<Group["footprint"]> = [21000, 25800, 19300, 22100];
/** New authored slopes, counts and finish. Both housing roles overlap in
 * storeys and share one public road, so neither type nor angle assigns size. */
function survey(swapped: boolean, unrestricted = false): SiteSketch {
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
        type: "built:Housing",
        count,
        floors: [2, 2],
        ...(unrestricted ? {} : { footprint: slender }),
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
  const context = allocatePlayerDraft(parseWorldSeed(seed), "324aca97-8262-4298-a1de-be2f468d1076");
  const { capability, genesis } = await resolvePlayerCatalog(urbanFootprintCatalog, context);
  const { metadata, authority } = await capability.admission(context);
  const command = canonicalJson({ ...siteDraft(genesis, sketch), expectedRevision: 0 });
  return openPortable(await exportGenerationPreset(command, metadata, authority));
}

/** No test deployment supplies the writer or the continued edition. The
 * imported file only selects the same exact compiled host as the Player. */
async function openPortable(bytes: string) {
  const { capability, request } = await rebindPlayerPreset(bytes);
  const reviewed = await capability.review(request, request.command);
  const root = await capability.genesis(reviewed);
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const result = await (await installedWorldGeneration()).handle(journal, reviewed.command, stop);
  return { capability, root, journal, before, result, hash: reviewed.hash };
}

/** Read every occupied near page through the normal transferable path.
 * The worker must independently find the lazy edition from the saved lock. */
async function receivedNear(
  request: SiteRequest,
  field: SiteFrontier,
  plots: readonly StreetPlot[],
) {
  const telemetry = new Telemetry("test.native-footprint-import", false);
  const span = telemetry.start("footprint.continue");
  const worker = transport(telemetry);
  try {
    const read = await openFrontierReader(
      worker.pool,
      request,
      field,
      telemetry,
      telemetry.inject(span),
      urbanFootprintCatalog,
    );
    const addresses = new Map(
      plots.flatMap((lot) =>
        occupiedPages(lot.item).map((cell) => [cell.join(":"), cell] as const),
      ),
    );
    const page = new Map<string, SiteGeometry>();
    for (const [name, cell] of [...addresses].reverse()) {
      const { geometry } = await read(cell, stop);
      assert(geometry, name);
      page.set(name, geometry);
    }
    expect(worker.detached()).toBe(true);
    expect(worker.packets.length).toBeGreaterThan(1);
    return page;
  } finally {
    worker.pool.dispose();
    span.end();
    await telemetry.shutdown();
  }
}

/** Independently recover the native dimensions from the indexed delivered
 * pages. Reassemble opposite split halves in one world frame, then invert
 * the real street bearing. A rotated AABB is not the builder's footprint. */
function measure(
  field: SiteFrontier,
  lot: StreetPlot,
  detail: "near" | "far",
  delivered?: ReadonlyMap<string, SiteGeometry>,
) {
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
    const geometry = delivered
      ? delivered.get(cell.join(":"))
      : buildFrontierBlock(field, cell, detail).geometry;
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
  // Only the browser's storage seam is substituted; this is the actual
  // bookmark Continue route and independently resolved exact cold provider.
  const { capability, journal: cold } = await continueSaved(saved);
  expect(capability).toBe(birth.capability);
  expect(cold.head()).toMatchObject({ catalog: urbanFootprintCatalog, parent: { revision: 1 } });
  const kit = await siteForLock(cold.head().catalog);
  const baseline = cold.snapshot();
  const { request, plan } = await restoreSite(cold, undefined, kit);
  expect(cold.snapshot()).toEqual(baseline);
  expect(birth.journal.captureRootCheckpoint()).toEqual(saved);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  assert(field.kind === "Planned" && plan.districts);
  return { request, plan, field, kit, cold, plots: plan.districts };
}

async function editorFor(bytes: string) {
  const { capability, request } = await rebindPlayerPreset(bytes);
  const reviewed = await capability.review(request, request.command);
  const { metadata, authority } = await capability.admission(reviewed);
  return { capability, reviewed, metadata, authority };
}

async function editFootprint(
  source: Awaited<ReturnType<typeof editorFor>>,
  draft: ReviewedPlayerRequest,
  id: string,
  args: readonly string[],
) {
  const editor = await openRequirementEditor(draft.command, source.metadata, source.authority);
  return editor.apply({
    replace: id,
    id,
    op: "urbanrims:footprint",
    args,
    priority: { strength: "hard" },
  });
}

it("imports and edits signed footprints, then independently cold-reads the same walking street and native widths", async () => {
  const seed = 486201;
  const authored = survey(false);
  const original = await recover(await publish(seed, survey(false, true)));
  expect(original.plots.filter((lot) => lot.zone === "terrace").map((p) => p.item.form)).toEqual([
    "built:Dwelling",
    "built:Dwelling",
  ]);
  const source = await editorFor(editable);
  expect(playerCapabilities).not.toContain(source.capability);
  expect(authoringTools(source.capability)).toBeUndefined();
  const linked = await source.capability.editFields?.link?.(source.reviewed);
  assert(linked);
  expect(await source.capability.editFields?.recover(source.reviewed)).toBeUndefined();
  expect(linked.descriptors.map(({ name }) => name)).toEqual([
    "court-footprint · urbanrims:footprint",
    "terrace-footprint · urbanrims:footprint",
    "trade-footprint · urbanrims:footprint",
  ]);
  const map = await linked.author(
    source.reviewed.seed,
    "76f84bf4-f71a-4a18-a5da-475b61c11dd5",
    linked.fields,
  );
  const { metadata, authority } = await source.capability.admission(map);
  expect(metadata.lock).toBe(urbanFootprintCatalog);
  const roundTrip = await exportGenerationPreset(map.command, metadata, authority);
  expect(JSON.parse(roundTrip)).toEqual(JSON.parse(editable));
  expect(JSON.parse(roundTrip)).toMatchObject({ intent: { expectedRevision: 0 } });
  const changed = [broad[0], 22_150, broad[2], broad[3]] as const;
  const edit = await editFootprint({ ...source, metadata, authority }, map, "terrace-footprint", [
    '"terrace"',
    ...changed.map(String),
  ]);
  const reexport = await exportGenerationPreset(edit.command, metadata, authority);
  const born = await openPortable(reexport);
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
  const reviewedGroups = authored.frontages.map((group) =>
    group.id === "terrace" ? { ...group, footprint: changed } : group,
  );
  expect(request.frontages).toEqual(reviewedGroups);
  expect(checkDistricts(request, plan, kit)).toBe(true);
  expect(plan.placed.find((item) => item.id === "guide")?.at).toEqual([17, 5]);
  expect(plan.blockStreets).toHaveLength(1);
  expect(plots.length).toBe(6);
  expect(new Set(plots.map((lot) => lot.item.turn)).size).toBeGreaterThan(1);
  const evidence: { form: string; widthMm: number; depthMm: number }[] = [];
  const beforeDelivery = cold.snapshot();
  const delivered = await receivedNear(request, field, plots);
  for (const [i, group] of reviewedGroups.entries()) {
    assert(group.footprint);
    const [minW, maxW, minD, maxD] = group.footprint;
    const same = plots.filter((lot) => lot.zone === group.id);
    expect(same).toHaveLength(group.count[0]);
    for (const lot of same) {
      expect(lot.item.form).toBe(["built:Dwelling", "built:Apartments", "built:Shop"][i]);
      expect(lot.item.floors).toBe(group.floors?.[0]);
      const near = measure(field, lot, "near", delivered);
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
  expect(cold.snapshot()).toEqual(beforeDelivery);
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
  const source = await editorFor(editable);
  const bound = await editFootprint(source, source.reviewed, "court-footprint", [
    '"court"',
    String(slender[0]),
    String(slender[1]),
    String(broad[2]),
    String(broad[3]),
  ]);
  const editor = await openRequirementEditor(bound.command, source.metadata, source.authority);
  const group = editor.rows.find(
    (row) => row.op === "regional:frontage" && row.args[0] === '"court"',
  );
  assert(group);
  const fixed = await editor.apply({
    replace: group.id,
    id: group.id,
    op: group.op,
    args: ['"court"', '"built:Dwelling"', ...group.args.slice(2)],
    priority: { strength: "hard" },
  });
  const { journal, before, result } = await openPortable(
    await exportGenerationPreset(fixed.command, source.metadata, source.authority),
  );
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
  const light = await recover(await publish(seed, survey(true, true)));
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
  await expect(
    rebindPlayerPreset(editable.replace(urbanFootprintCatalog, "f".repeat(64))),
  ).rejects.toThrow("Saved World catalog unavailable or ambiguous");
  const withoutFence = JSON.parse(editable) as { intent: { expectedRevision?: 0 } };
  delete withoutFence.intent.expectedRevision;
  const unfenced = await rebindPlayerPreset(canonicalJson(withoutFence));
  await expect(
    unfenced.capability.review(unfenced.request, unfenced.request.command),
  ).rejects.toThrow();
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
