import { assert, expect, it } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import type { PlayerCapability, PlayerDraftContext } from "@scenurgy/player-sdk";
import {
  sitePathLiftM,
  siteRangeBehavior,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteContext } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { fittedHomeCatalog } from "../../../apps/client/composition/site/fitted-home.edition";
import { nativeLoungeCatalog } from "../../../apps/client/composition/site/native-lounge.edition";
import { materializeSite, siteOutputBytes } from "../../../apps/client/compute/site";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import {
  authoringTools,
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import input from "../../../apps/client/player/examples/native-lounge.json?raw";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import { nativeLoungePreview } from "./native-lounge-preview";
import { emitWorldPreview, wantsWorldPreview } from "./world-preview-artifact";

const signal = new AbortController().signal;
const host = installedWorldGeneration();
const form = "furnish-lounge:Sofa";
// Captured from the shipping roster before this optional link; the file
// cannot force the active/default deployment to absorb these providers.
const unchangedStandard = "2a0a9be7a65192904d6b8eaeeb7a7ccf7be2ca7c10e219dba84d69182d9b1110";

async function execute(
  capability: PlayerCapability,
  request: PlayerDraftContext & { command: string },
) {
  const reviewed = await capability.review(request, request.command);
  const world = new WorldJournal(await capability.genesis(reviewed));
  const before = world.snapshot();
  const result = await (await host).handle(world, reviewed.command, signal);
  return { world, before, reviewed, result };
}

/** Measure real emitted heights and attribution, rather than the advertised
 * furniture rectangle. Both visible and solid semantics must agree. */
function heights(mesh: SiteGeometry, item: string, part: RegExp) {
  let low = Infinity,
    high = -Infinity;
  const names = new Set<string>();
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      if (range.owner !== item || !part.test(range.part)) continue;
      expect(siteRangeBehavior(batch, range)).toEqual({ opaque: true, solid: true });
      names.add(range.part);
      for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i++) {
        const y = Number(batch.positions[Number(batch.indices[i]) * 3 + 1]);
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
  assert(Number.isFinite(low) && Number.isFinite(high), item + " " + String(part));
  return { low, high, names };
}

it("imports the optional lounge, rebuilds both actual furnished homes through Save and ordinary Continue, and leaves Standard unchanged", async () => {
  const standard = await bundledSite();
  expect(standard.metadata.lock).toBe(unchangedStandard);
  expect(standard.stock.form(form)).toBeUndefined();
  expect(await siteForLock(unchangedStandard)).toBe(standard);
  const rest = [...standard.metadata.providerOutputsForType("site:Rest", siteContext)].flatMap(
    ({ provider, type }) => {
      const recipe = standard.stock.offer(provider.id, type);
      return recipe ? [recipe.form] : [];
    },
  );
  expect(rest).toEqual([
    "furnish:SpindleChair",
    "furnish:Stool",
    "bench",
    "seat",
    "street-fixtures:WaitingSeats",
  ]);

  const { capability, request } = await rebindPlayerPreset(input);
  expect(authoringTools(capability)).toBeUndefined();
  expect(playerCapabilities).not.toContain(capability);
  const older = await resolvePlayerCatalog(fittedHomeCatalog, request);
  for (const foreign of [site, older.capability])
    await expect(foreign.review(request, request.command)).rejects.toThrow();
  const original = await capability.review(request, request.command);
  const fields = await capability.editFields?.recover(original);
  assert(fields);
  const authored = await capability.author(
    original.seed,
    "82fa4a00-d7bd-457a-b8ec-30051e42d45a",
    fields,
  );
  const { metadata, authority } = await capability.admission(authored);
  expect(metadata.lock).toBe(nativeLoungeCatalog);
  expect(JSON.parse(await exportGenerationPreset(authored.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );

  const { world, reviewed, result } = await execute(capability, authored);
  assert(result.kind === "Committed", canonicalJson(result));
  expect(result.outcome.hash).toBe(reviewed.hash);
  const saved = world.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  expect(saved.receipts).toHaveLength(1);
  // Headless persistence seam: the real immutable Save checkpoint goes
  // through the ordinary Player catalogue and continuation logic. No
  // browser IndexedDB transaction or viewport is emulated here.
  const { journal: cold, capability: reader } = await continueSaved(saved);
  expect(reader).toBe(capability);
  expect(cold.head()).toMatchObject({ catalog: nativeLoungeCatalog, parent: { revision: 1 } });
  const kit = await siteForLock(nativeLoungeCatalog);
  await expect(restoreSite(cold, undefined, standard)).rejects.toThrow();
  const coldBefore = cold.snapshot();
  const telemetry = new Telemetry("test.native-lounge", false);
  const span = telemetry.start("lounge.continue");
  const worker = transport(telemetry);
  try {
    for (const detail of ["near", "far"] as const) {
      const {
        plan,
        request: admitted,
        readback,
        edges,
      } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        maxBytes: siteOutputBytes,
        signal,
      });
      assert(readback);
      const mesh = await materializeSite(
        worker.pool,
        admitted,
        plan,
        telemetry,
        telemetry.inject(span),
        signal,
        detail,
        cold.head().catalog,
        undefined,
        readback,
      );
      for (const [parent, item, period, richness, hue, count] of [
        ["hill-room", "honey-seat", 0.18, 0.77, 46, 2],
        ["rim-house", "violet-seat", 0.93, 0.52, 275, 4],
      ] as const) {
        const shell = plan.placed.find(({ id }) => id === parent);
        const furnishing = plan.placed.find(({ id }) => id === item);
        assert(shell && furnishing);
        expect(shell.form).toBe("built:OpenHouse");
        expect(furnishing).toMatchObject({
          form,
          style: { period, richness, hue },
          bay: { owner: parent, dependency: "site:Rest" },
        });
        expect(furnishing.y - shell.y).toBeCloseTo(sitePathLiftM, 5);
        const receiver = result.outcome.bindings[item];
        const bearing = result.outcome.bindings[parent];
        assert(receiver && bearing);
        expect(cold.read().asset(receiver)).toEqual(world.read().asset(receiver));
        expect(cold.read().asset(receiver)?.recipe).toMatchObject({
          provider: "furnish-lounge:build.Sofa",
          outputType: form,
        });
        expect(edges).toContainEqual({ from: bearing, to: receiver, relation: "site:servedBy" });
        const floor = heights(mesh, parent, /^cell[.]core[.]floor[.]deck$/u);
        const soles = heights(mesh, item, /^leg[.]body[.]/u);
        const cushions = heights(mesh, item, /^seat[.][0-9]+$/u);
        expect(soles.names.size).toBe(4);
        expect(soles.low).toBeCloseTo(floor.high, 5);
        expect(cushions.names.size).toBe(count);
        expect(cushions.low).toBeGreaterThan(floor.high + 0.25);
      }
      if (detail === "near" && wantsWorldPreview("native-lounge")) {
        await emitWorldPreview({
          id: "native-lounge",
          bytes: nativeLoungePreview(mesh, ["honey-seat", "violet-seat"]),
          input,
          lock: cold.head().catalog,
          seed: String(reviewed.seed),
        });
      }
    }
    expect(worker.packets.length).toBeGreaterThanOrEqual(2);
    expect(worker.detached()).toBe(true);
    expect(cold.snapshot()).toEqual(coldBefore);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    expect((await bundledSite()).metadata.lock).toBe(unchangedStandard);
  } finally {
    worker.pool.dispose();
    span.end();
    await telemetry.shutdown();
  }
}, 35_000);

it("round-trips a different tight fitted-room intent and refuses its exact sofa without changing the World", async () => {
  const seed = parseWorldSeed(194117);
  const root = "4cf2d15b-8f93-48ce-86d8-dbd593cf7f76";
  const context = allocatePlayerDraft(seed, root);
  const { capability } = await resolvePlayerCatalog(nativeLoungeCatalog, context);
  const parent = {
    id: "study",
    form: "built:Housing",
    uses: ["built:use.Habitable"],
    pin: [10, 10],
    floors: 1,
  } as const;
  const compact = {
    id: "seat",
    form: "furnish:Stool",
    style: { period: 0.95, richness: 0.59, hue: 206 },
  } as const;
  const link = { kind: "servedBy", from: parent.id, to: compact.id } as const;
  async function portable(item: SiteSketch["items"][number]) {
    const draft: SiteSketch = {
      size: 25,
      cellSize: 2.3,
      relief: 0.06,
      vegetation: 0,
      rivers: 0,
      lakes: 0,
      samples: [],
      items: [parent, item],
      links: [link],
      style: { period: 0.46, richness: 0.28, hue: 92 },
    };
    const original = await capability.author(
      seed,
      root,
      new Map([["sketch", JSON.stringify(draft)]]),
    );
    const { metadata, authority } = await capability.admission(original);
    const file = await exportGenerationPreset(original.command, metadata, authority);
    const incoming = await rebindPlayerPreset(file);
    return execute(incoming.capability, incoming.request);
  }
  const discovery = await portable(compact);
  assert(discovery.result.kind === "Committed", canonicalJson(discovery.result));
  const kit = await siteForLock(nativeLoungeCatalog);
  const fitted = await restoreSite(discovery.world, undefined, kit);
  const actual = fitted.plan.placed.find(({ id }) => id === compact.id);
  assert(actual?.bay?.owner === parent.id);
  const [x, z] = actual.at;
  const tight = { ...compact, pin: actual.at, region: [x, z, x, z] as const };
  const control = await portable({ ...tight, form: "rest" });
  assert(control.result.kind === "Committed", canonicalJson(control.result));
  const kept = (await restoreSite(control.world, undefined, kit)).plan.placed.find(
    ({ id }) => id === compact.id,
  );
  expect(kept).toMatchObject({ at: [x, z], bay: { owner: parent.id } });
  expect(kept?.form).not.toBe(form);

  const denied = await portable({ ...tight, form });
  expect(denied.result).toMatchObject({ kind: "Unresolved" });
  expect(denied.world.head()).toBe(denied.before.head);
  expect(denied.world.read()).toBe(denied.before.view);
  expect(denied.world.batches(undefined, 1)).toEqual([]);
  expect(denied.world.commandReceipts(undefined, 1)).toEqual([]);
}, 22_000);
