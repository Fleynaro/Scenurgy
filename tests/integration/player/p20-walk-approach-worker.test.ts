import { assert, expect, it, vi } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft, type PlayerControls } from "@scenurgy/player-sdk";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import {
  buildSiteGeometry,
  siteRoot,
  verifyBuiltDryLanding,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  restoreSite,
  siteDraft,
  type WalkApproachJob,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  bindImportedSitePorts,
  importedSiteSketch,
} from "../../../apps/client/composition/site/imported-sketches";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { walkApproachCatalog } from "../../../apps/client/composition/site/walk-approach.edition";
import { workerWalkApproach } from "../../../apps/client/compute/walk-approach";
import {
  walkContactBytes,
  walkCredit,
  walkGeometryBytes,
  walkInput,
  walkProfile,
  walkTransferLimit,
  type WalkWork,
} from "../../../apps/client/compute/walk-approach/wire";
import { walkBuffers } from "../../../apps/client/compute/walk-approach/reply";
import { geometryBytes, packetHash } from "../../../apps/client/compute/site/packet";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { excursion, front, route } from "../settlement/site-footpath";
import { continueSaved } from "../spatial/signed-companion-continue";
import * as compute from "../../../apps/client/compute/compute-browser";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { openSiteView } from "../../../apps/client/rendering/site";
import input from "../../../apps/client/player/examples/shaded-walk.json?raw";
import olderTerrain from "../../../apps/client/player/examples/highland-brook.json?raw";
import olderRooms from "../../../apps/client/player/examples/forest-wing.json?raw";

// Keep the actual Player author, installed registry, geometry, journal and
// worker bindings. Stop only at the WebGL handoff in this headless check.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));

const stop = new AbortController().signal;

it("imports, commits and reopens the same physical walk on one real Worker without adopting stale bytes", async () => {
  const editor = await rebindPlayerPreset(input);
  const kit = await siteForLock(walkApproachCatalog);
  const standard = await bundledSite();
  expect(kit.metadata.lock).toBe(walkApproachCatalog);
  expect(standard.metadata.lock).not.toBe(walkApproachCatalog);
  expect(standard.stock.hasWalkApproach).toBe(false);
  expect(playerCapabilities).not.toContain(editor.capability);
  expect(authoringTools(editor.capability)).toBeUndefined();
  await expect(
    rebindPlayerPreset(input.replace(walkApproachCatalog, "f".repeat(64))),
  ).rejects.toThrow();
  await expect(site.review(editor.request, editor.request.command)).rejects.toThrow();

  const reviewed = await editor.capability.review(editor.request, editor.request.command);
  const fields = await editor.capability.editFields?.recover(reviewed);
  assert(fields);
  const original = JSON.parse(fields.get("sketch") ?? "null") as SiteSketch;
  const suffix = "33a0abd1-4bf8-4d9e-9966-39f63a871334";
  const unaltered = await editor.capability.author(reviewed.seed, suffix, fields);
  const renewed = await editor.capability.admission(unaltered);
  expect(
    JSON.parse(
      await exportGenerationPreset(unaltered.command, renewed.metadata, renewed.authority),
    ),
  ).toEqual(JSON.parse(input));
  expect(unaltered.ir?.expectedRevision).toBe(0);
  const authored = await editor.capability.author(
    reviewed.seed,
    suffix,
    new Map([
      ["sketch", canonicalJson({ ...original, style: { ...original.style, hue: 177.25 } })],
    ]),
  );
  expect(authored.ir?.expectedRevision).toBe(0);
  const root = await editor.capability.genesis(authored);
  expect(root.world).not.toBe(editor.request.identity.world);
  const world = new WorldJournal(root);
  const staged: unknown[] = [];
  const real = companionWorkerTransport(1, (output) => staged.push(output));
  const acquire = vi.spyOn(compute, "acquireBrowserCompute").mockReturnValue({
    port: real.pool,
    release: vi.fn(),
  });
  const draws = vi.mocked(openSiteView);
  const drawBoundary = Error("Reached checked WebGL handoff");
  draws.mockRejectedValue(drawBoundary);
  const telemetry = new Telemetry("test.walk.worker", false);
  const span = telemetry.start("initial-and-cold");
  const trace = telemetry.inject(span);
  const credits = vi.spyOn(real.pool, "submitDeferred");
  const walkCredits = () =>
    credits.mock.calls
      .filter(([job]) => job.key === "site.walk-approach")
      .map(([job]) => job.reserveBytes);
  const controls: PlayerControls = {
    status: vi.fn<() => HTMLElement>()(),
    canvas: vi.fn<() => HTMLCanvasElement>()(),
    step: vi.fn<() => HTMLButtonElement>()(),
  };
  try {
    const host = await installedWorldGeneration();
    const incomplete = await rebindPlayerPreset(input.replace(/,\s*"expectedRevision":\s*0/u, ""));
    await expect(
      incomplete.capability.review(incomplete.request, incomplete.request.command),
    ).rejects.toThrow();
    const unopened = new WorldJournal(await incomplete.capability.genesis(incomplete.request));
    const empty = unopened.snapshot();
    const refused = await host.handle(unopened, incomplete.request.command, stop);
    expect(refused.kind).toBe("Unresolved");
    expect(unopened.read()).toBe(empty.view);
    expect(unopened.head().revision).toBe(0);
    expect(acquire).not.toHaveBeenCalled();

    const result = await host.handle(world, authored.command, stop);
    assert(result.kind === "Committed", canonicalJson(result));
    expect(result.outcome).toMatchObject({ hash: authored.hash, revision: 1 });
    expect(real.dispatched).toHaveLength(1);
    expect(real.dispatched[0]?.thread).toBeGreaterThan(0);
    expect(walkCredits()).toEqual([walkCredit]);
    expect(walkCredit).toBeLessThan(real.pool.byteLimit);
    expect(real.dispatched[0]?.input).toBeLessThanOrEqual(walkInput.maxBytes);

    // Save the ordinary paired command/event checkpoint; Continue runs the
    // same registry and creates a read-only fork. The harness supplies only
    // storage transport, not World authority or a prepared geometry source.
    const saved = world.captureRootCheckpoint();
    const savedPlayer = await continueSaved(saved);
    const { capability, journal: cold } = savedPlayer;
    expect(capability).toBe(editor.capability);
    const frozen = cold.snapshot();
    expect(frozen.head.parent?.revision).toBe(1);
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail: "near",
      maxBytes: 2 * 1024 * 1024,
      signal: stop,
    });
    const groundId = cold.read().byType(siteRoot, undefined, 2)[0]?.id;
    assert(groundId);
    const ground = cold.read().asset(groundId),
      subjectId = result.outcome.bindings["arbor"],
      approach = plan.placed.find((p) => p.id === "arbor");
    assert(ground && subjectId && approach);
    const subject = cold.read().asset(subjectId);
    const profile = kit.stock.form(approach.form)?.walkApproach;
    assert(subject && profile);
    const job: WalkApproachJob = {
      catalog: walkApproachCatalog,
      ground,
      subject,
      plan,
      request,
      local: approach.id,
      profile,
    };
    expect(staged[0]).toMatchObject({
      kind: "site.walk-approach.result",
      catalog: walkApproachCatalog,
      source: ground.recipe.digest,
      subject: subject.recipe.digest,
    });

    await expect(
      capability.open({ kind: "restored", journal: cold }, controls, telemetry, stop),
    ).rejects.toBe(drawBoundary);
    const displayed = draws.mock.calls[0];
    assert(displayed && displayed[2]?.plan);
    expect(displayed[2].plan).toEqual(plan);
    expect(displayed[2].frontier?.catalog).toBe(walkApproachCatalog);
    expect(real.dispatched[1]?.op).toBe("geometry");
    expect(cold.head()).toBe(frozen.head);
    expect(cold.read()).toBe(frozen.view);

    // The normal fresh Player entry selects the same locked optional port;
    // it reaches the verified draw boundary only after both actual jobs.
    await expect(
      editor.capability.open({ kind: "fresh", request: reviewed }, controls, telemetry, stop),
    ).rejects.toBe(drawBoundary);
    expect(real.dispatched.slice(2).map(({ op }) => op)).toContain("plan");
    expect(real.dispatched.slice(2).map(({ op }) => op)).toContain("other");
    expect(walkCredits()).toEqual([walkCredit, walkCredit]);

    const current = () => frozen.head === cold.head() && frozen.view === cold.read();
    const read = workerWalkApproach(real.pool, telemetry, trace, current);
    const count = real.dispatched.length;
    const collected = await read(job, stop);
    assert(collected && collected.job === job);
    expect(real.dispatched).toHaveLength(count + 1);
    expect(walkCredits()).toEqual([walkCredit, walkCredit, walkCredit]);
    expect(new Set(real.dispatched.map((row) => row.thread)).size).toBe(1);
    const data = collected.source;
    const buffers = walkBuffers(data);
    expect(buffers.length).toBeLessThanOrEqual(walkTransferLimit);
    expect(geometryBytes(data.near.batches)).toBeLessThanOrEqual(walkGeometryBytes.near);
    expect(geometryBytes(data.far.batches)).toBeLessThanOrEqual(walkGeometryBytes.far);
    expect(
      data.contacts.reduce((n, c) => n + c.positions.byteLength + c.indices.byteLength, 0),
    ).toBeLessThanOrEqual(walkContactBytes);
    expect(await read({ ...job, catalog: standard.metadata.lock }, stop)).toBeUndefined();
    expect(real.dispatched).toHaveLength(count + 1);
    expect(verifyBuiltDryLanding(plan, data, job.local, job.profile).kind).toBe("Measured");
    const lease = readback?.open(request, plan, kit.metadata.lock, "near", stop);
    assert(lease);
    lease.accept(0, data.near);
    expect(lease.finish(data.near)).toBeGreaterThan(0);
    // Use the actual geometry delivered through ordinary cold Player, not
    // the independent verification arrays, as the native traversal source.
    const physical = await readSiteSurfaces(displayed[1], plan, stop);
    assert(physical);
    expect(physical.contacts).toEqual(data.contacts);
    expect(data.near.batches).toEqual(
      buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock).batches,
    );
    expect(data.far.batches).toEqual(
      buildSiteGeometry(plan, "far", 0, plan.size, undefined, kit.stock).batches,
    );

    const from = plan.placed.find((p) => p.id === "offices"),
      to = plan.placed.find((p) => p.id === job.local);
    assert(from && to);
    const begin = front(from),
      end = front(to);
    await excursion(plan, physical, stop, begin, 0, ({ move, point }) => {
      for (const p of route(plan, begin, end)) move(point(p));
      move(point(to.at));
      move(point(end));
      for (const p of route(plan, end, begin)) move(point(p));
    });

    // Change the actual writer fence without a geometry edit or a new
    // receipt. This installed port must discard its genuine in-flight reply
    // even though the view, revision, catalog and two recipes still match.
    const retired = WorldJournal.recover(root, structuredClone(saved));
    const retiredSource = retired.snapshot();
    const exactImport = importedSiteSketch(walkApproachCatalog);
    const port = await bindImportedSitePorts(exactImport, retired, {
      pool: () => real.pool,
      telemetry,
      trace,
    });
    assert(port?.walkApproach);
    const staleGate = real.holdNext("other");
    const staleRead = port.walkApproach(job, stop);
    const staleReply = await Promise.race([staleGate, staleRead.then(() => undefined)]);
    assert(staleReply);
    expect(retired.acquireWriter()).toBe(retiredSource.head.writerEpoch + 1);
    expect(retired.head().revision).toBe(retiredSource.head.revision);
    expect(retired.read()).toBe(retiredSource.view);
    staleReply.deliver();
    expect(await staleRead).toBeUndefined();

    const abort = new AbortController();
    const cancelGate = real.holdNext("other");
    const cancelled = read(job, abort.signal);
    const cancelledReply = await Promise.race([cancelGate, cancelled.then(() => undefined)]);
    assert(cancelledReply);
    const rejected = expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    abort.abort();
    try {
      await rejected;
    } finally {
      cancelledReply.deliver();
    }

    // Re-hash new payloads so the production Worker cannot reject these
    // cases merely because a copied transport hash was stale.
    const raw = { catalog: walkApproachCatalog, ground, subject, nonce: [8, 14, 43, 92] };
    const transmit = async (packet: ArrayBuffer) => {
      const input: WalkWork = {
        kind: "site.walk-approach",
        version: 1,
        profile: walkProfile,
        trace,
        hash: await packetHash(packet),
        packet,
      };
      return real.pool.submit({
        key: "site.walk-approach.invalid",
        priority: 0,
        reserveBytes: walkCredit,
        signal: stop,
        input,
        transfer: [packet],
        decode: (output) => output,
      });
    };
    const encoded = (v: unknown) => new TextEncoder().encode(canonicalJson(v, walkInput)).buffer;
    await expect(transmit(encoded({ ...raw, catalog: standard.metadata.lock }))).rejects.toThrow();
    await expect(
      transmit(
        encoded({
          ...raw,
          subject: { ...subject, pose: { ...subject.pose, position: [1, 1, 1] } },
        }),
      ),
    ).rejects.toThrow();
    const oversized = new ArrayBuffer(walkInput.maxBytes + 1);
    await expect(transmit(oversized)).rejects.toThrow();
    expect(await read(job, stop)).toBeDefined();
    expect(cold.head()).toBe(frozen.head);
    expect(cold.read()).toBe(frozen.view);
    expect(world.captureRootCheckpoint()).toEqual(saved);
  } finally {
    acquire.mockRestore();
    draws.mockReset();
    real.pool.dispose();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 90_000);

it("keeps Standard and prior imported authoring canonical without injecting an initial-only header", async () => {
  const suffix = "67f9cb16-e85d-4614-a444-250059379759";
  const seed = parseWorldSeed(22036);
  const context = allocatePlayerDraft(seed, suffix);
  const sketch: SiteSketch = {
    size: 12,
    cellSize: 3,
    relief: 0,
    vegetation: 0,
    style: { period: 0.4, richness: 0.6, hue: 80 },
    rivers: 0,
    lakes: 0,
    items: [{ id: "dwelling", form: "shelter", pin: [6, 6] }],
    samples: [],
    links: [],
  };
  const source = await site.author(seed, suffix, new Map([["sketch", canonicalJson(sketch)]]));
  expect(source.command).toBe(canonicalJson(siteDraft(await site.genesis(context), sketch)));
  expect(source.ir?.expectedRevision).toBeUndefined();
  for (const old of [olderTerrain, olderRooms]) {
    const previous = await rebindPlayerPreset(old);
    const accepted = await previous.capability.review(previous.request, previous.request.command);
    const fields = await previous.capability.editFields?.recover(accepted);
    assert(fields);
    const unchanged = await previous.capability.author(accepted.seed, suffix, fields);
    const { metadata, authority } = await previous.capability.admission(unchanged);
    expect(unchanged.ir?.expectedRevision).toBeUndefined();
    expect(
      JSON.parse(await exportGenerationPreset(unchanged.command, metadata, authority)),
    ).toEqual(JSON.parse(old));
  }
});
