import { assert, expect, it, vi } from "vitest";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { PlayerControls } from "@scenurgy/player-sdk";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { frontierOrigin, frontierSide } from "@scenurgy/settlement-pack/frontier";
import { discoverySide } from "@scenurgy/settlement-pack/regional-discovery";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { reopenCompanionRoot } from "../../../apps/client/composition/site/companion-read";
import {
  reviewSavedFlightRegion,
  supportsSavedFlightRegionReview,
} from "../../../apps/client/composition/site/flight-region-review";
import {
  regionalConnectedWindowLimits,
  scoutPortableRegionalWindows,
} from "../../../apps/client/composition/site/regional-window";
import { regionalReconnaissanceEdition } from "../../../apps/client/compute/site/regional-reconnaissance";
import * as compute from "../../../apps/client/compute/compute-browser";
import { record } from "../../../apps/client/compute/site/wire";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { flightRegionControl } from "../../../apps/client/player/flight-region-control";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import {
  retainedScoutControl,
  type RetainedScoutRequest,
} from "../../../apps/client/player/retained-scout-control";
import { scoutTerrainReport } from "../../../apps/client/player/scout-terrain-dialog";
import { emit, nativeScoutDialog } from "./scout-dialog-dom";
import { openSiteView, type SiteView } from "../../../apps/client/rendering/site";
import { regionalFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { continueSaved } from "../spatial/signed-companion-continue";

// Only WebGL/DOM and browser-owned worker transport are outside this headless
// check. Editable admission, F11, Continue receipt proof, registered ports,
// worker packets and signed region readback are their ordinary implementations.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));
vi.mock("../../../apps/client/player/site-navigation", () => ({
  siteNavigation: () => ({ pick: vi.fn(), dispose: vi.fn() }),
}));

it("opens only the explicit Scout of a selected Standard Continue, fencing canceled and repicked Worker reads", async () => {
  const kit = await bundledSite();
  const draft = allocatePlayerDraft(parseWorldSeed(475631), "4e299a5d-e3f9-462c-a350-3193cea26db5");
  const { capability, genesis } = await resolvePlayerCatalog(kit.metadata.lock, draft);
  const admitted = await capability.review(
    draft,
    canonicalJson(
      siteDraft(genesis, {
        size: 24,
        cellSize: 4.25,
        relief: 0.43,
        vegetation: 0.11,
        rivers: 0,
        lakes: 0,
        style: { hue: 64, period: 0.52, richness: 0.37 },
        samples: [],
        items: [],
        links: [],
      }),
    ),
  );
  const authority = await capability.admission(admitted);
  const bytes = await exportGenerationPreset(
    admitted.command,
    authority.metadata,
    authority.authority,
  );
  const editable = await rebindPlayerPreset(bytes);
  expect(editable.capability).toBe(site);
  expect(editable.request.identity.world).not.toBe(draft.identity.world);
  const payloads: number[] = [];
  const transfer = (out: unknown) => {
    if (record(out) && record(out.value) && out.value.packed instanceof ArrayBuffer)
      payloads.push(out.value.packed.byteLength);
  };
  const clean = companionWorkerTransport(1, transfer);
  const restored = companionWorkerTransport(1, transfer);
  let lane = clean;
  const loan = vi.spyOn(compute, "acquireBrowserCompute").mockImplementation(() => ({
    port: lane.pool,
    release() {},
  }));
  const fakeView = (): SiteView => ({
    flight: { active: true, enter: vi.fn(), dispose: vi.fn(), clearSelection: vi.fn() },
    stats: { draws: 1, triangles: 1 },
    enterWalk: vi.fn(),
    exitWalk: vi.fn(),
    inspectWalk: vi.fn(),
    reset: vi.fn(),
    frame: vi.fn(),
    setView: vi.fn(),
    pick: vi.fn(),
    dispose: vi.fn(),
  });
  vi.mocked(openSiteView).mockImplementation(() => Promise.resolve(fakeView()));
  const player: PlayerControls = {
    status: { dataset: {}, textContent: "" } as HTMLElement,
    step: { parentElement: null } as unknown as HTMLButtonElement,
    canvas: vi.fn<() => HTMLCanvasElement>()(),
  };
  const telemetry = new Telemetry("test.scout-continue-recipient", false),
    span = telemetry.start("scout.continue.audit"),
    trace = telemetry.inject(span),
    life = new AbortController(),
    signal = life.signal;
  const x = 74_019,
    z = -58_279;
  const a: Cell = [x, z],
    b: Cell = [x + 2, z + 1];
  const windows = [
    { min: a, end: [x + 3, z + 1] },
    { min: [x, z + 1], end: [x + 3, z + 2] },
  ] as const;
  const query = (flip: boolean, shift = 0): RetainedScoutRequest => {
    const offset = ([i, j]: Cell): Cell => [i + shift, j];
    return {
      windows: (flip ? [...windows].reverse() : windows).map(({ min, end }) => ({
        min: offset(min),
        end: offset(end),
      })),
      policy: {
        kind: regionalReconnaissanceEdition,
        transverseProbes: 3,
        gradePermille: 175,
        connection: {
          ends: flip ? [offset(b), offset(a)] : [offset(a), offset(b)],
          alternatives: 2,
          maxVisits: 16_384,
        },
      },
    };
  };
  const scout = (
    world: Parameters<typeof scoutPortableRegionalWindows>[0],
    worker: typeof clean,
    { windows: wanted, policy }: RetainedScoutRequest,
  ) =>
    scoutPortableRegionalWindows(
      world,
      kit,
      wanted,
      regionalConnectedWindowLimits,
      policy,
      { pool: { prepareAfterAdmission: worker.pool }, telemetry, trace },
      signal,
    );
  const op = "frontier.regional-window";
  const stale = { kind: "Refused", reason: "Stale" };
  let deliver = () => {};
  try {
    const live = await editable.capability.open(
      { kind: "fresh", request: editable.request },
      player,
      telemetry,
      signal,
    );
    assert(live.flight);
    expect(flightRegionControl(live.flight)).toBeUndefined();
    expect(retainedScoutControl(live)).toBeUndefined();
    expect(supportsSavedFlightRegionReview(kit)).toBe(false);
    const saved = live.journal.captureRootCheckpoint();
    expect(saved.head.revision).toBe(1);
    expect(clean.report().jobs).toEqual({ plan: 1, geometry: 1 });
    const renderer = vi.mocked(openSiteView).mock.calls[0]?.[2];
    assert(renderer?.frontier && renderer.plan);
    // Two 8-station detail addresses lie in each 16-station Scout cell.
    // This is an ordinary optional spectator preference, not a road request.
    const detail: Cell = [
      (discoverySide / frontierSide) * a[0],
      (discoverySide / frontierSide) * a[1],
    ];
    const bookmark = await regionalFlightBookmark(
      saved.head.catalog,
      saved.head.seed,
      renderer.frontier.request,
      renderer.plan,
      detail,
    );
    assert(bookmark);
    const nominal = frontierOrigin(renderer.plan, detail);
    expect(bookmark.centre).toEqual([nominal[0], 30, nominal[1]]);
    const preserved = await canonicalHash(saved);
    const direct = await scout(live.journal, clean, query(false));
    assert(
      direct.kind === "TerrainReconnaissance" && direct.connection?.kind === "ConnectedSamples",
      JSON.stringify(direct).slice(0, 350),
    );
    const owner = live.journal.read().byType(siteRoot, undefined, 2)[0];
    const binding = owner && live.journal.read().asset(owner.id);
    assert(binding);
    const { recipe, ...basis } = direct.source;
    expect(recipe).toBe(binding.recipe.digest);
    expect(basis).toMatchObject({
      world: saved.head.world,
      seed: saved.head.seed,
      catalog: saved.head.catalog,
      frame: binding.frame,
      chart: { pitchMm: 4250 },
    });
    for (const { digest, ...row } of direct.edges) {
      expect(row.id).toBe(await canonicalHash({ basis, edge: row.edge }));
      expect(digest).toBe(await canonicalHash(row));
    }
    live.dispose();
    clean.pool.dispose();

    lane = restored;
    const opened = await continueSaved(saved, bookmark);
    expect(opened.capability).toBe(editable.capability);
    expect(opened.journal.head().parent?.revision).toBe(saved.head.revision);
    expect(opened.journal.head().parent?.timeline).toBe(saved.head.timeline);
    expect(opened.viewpoint).toEqual(bookmark);
    assert(opened.viewpoint);
    const view = await opened.capability.open(
      { kind: "restored", journal: opened.journal, viewpoint: opened.viewpoint },
      player,
      telemetry,
      signal,
    );
    assert(view.flight);
    expect(view.journal).toBe(opened.journal);
    expect(view.amendment).toBeUndefined();
    expect(flightRegionControl(view.flight)).toBeUndefined();
    expect(vi.mocked(openSiteView).mock.calls[1]?.[2]?.frontier?.saved).toEqual(bookmark);
    const immutable = opened.journal.snapshot();
    const beforeRequests = restored.report().jobs;
    expect(beforeRequests).toEqual({ geometry: 1 });
    // Only the new read port is exposed; neither the charter review nor a
    // direct Scout on this fork gains work or authority from Continue.
    await expect(
      reviewSavedFlightRegion(
        opened.journal,
        kit,
        bookmark.centre,
        () => {
          throw Error("A charter was not admitted");
        },
        signal,
      ),
    ).resolves.toEqual({ kind: "NeedsInput" });
    await expect(scout(opened.journal, restored, query(true))).resolves.toEqual({
      kind: "Refused",
      reason: "IncompleteContext",
    });
    expect(restored.report().jobs).toEqual(beforeRequests);

    const parent = reopenCompanionRoot(opened.journal);
    assert(parent);
    expect(await canonicalHash(parent.captureRootCheckpoint())).toBe(preserved);
    const selected = retainedScoutControl(view);
    assert(selected);
    expect(retainedScoutControl({ ...view })).toBeUndefined();
    expect(loan).toHaveBeenCalledTimes(2);
    await expect(
      selected.read({ ...query(true), windows: [{ min: [x, z], end: [x + 9, z + 9] }] }, signal),
    ).resolves.toMatchObject({ kind: "Refused", reason: "BudgetExceeded" });
    expect(restored.report().jobs).toEqual(beforeRequests);
    expect(loan).toHaveBeenCalledTimes(2);

    const reversed = query(true);
    const mutable = {
      policy: reversed.policy,
      windows: reversed.windows.map(({ min, end }) => ({
        min: [...min] as [number, number],
        end,
      })),
    };
    const resolving = selected.read(mutable, signal);
    const edit = mutable.windows[0];
    assert(edit);
    edit.min[0] = 0;
    await expect(resolving).resolves.toEqual(direct);
    expect(loan).toHaveBeenCalledTimes(3);
    expect(restored.report().jobs).toEqual({ geometry: 1, "frontier.regional-window": 1 });
    expect(payloads[0]).toBe(payloads[1]);

    // An authentic terminal transfer must not leak evidence after a
    // caller abort. Reuse the same pool loan when making another selection.
    const cancel = new AbortController();
    const canceledReceipt = restored.holdNext(op);
    const canceled = selected.read(query(false, 23), cancel.signal);
    const terminal = await Promise.race([canceledReceipt, canceled.then(() => undefined)]);
    assert(terminal);
    deliver = () => {
      terminal.deliver();
    };
    cancel.abort();
    await expect(canceled).resolves.toEqual(stale);
    deliver();
    expect(loan).toHaveBeenCalledTimes(3);

    const supersededReceipt = restored.holdNext(op);
    const superseded = selected.read(query(false, 35), signal);
    const arriving = await Promise.race([supersededReceipt, superseded.then(() => undefined)]);
    assert(arriving);
    deliver = () => {
      arriving.deliver();
    };
    const wasDispatched = restored.dispatched.length;
    const repicked = selected.read(query(true), signal);
    await expect(superseded).resolves.toEqual(stale);
    expect(restored.dispatched).toHaveLength(wasDispatched);
    deliver();
    await expect(repicked).resolves.toEqual(direct);
    expect(loan).toHaveBeenCalledTimes(3);
    expect(restored.report().jobs).toEqual({ geometry: 1, "frontier.regional-window": 4 });
    expect(restored.report().workers).toBe(1);
    expect(opened.journal.head()).toBe(immutable.head);
    expect(opened.journal.read()).toBe(immutable.view);
    expect(await canonicalHash(live.journal.captureRootCheckpoint())).toBe(preserved);
    expect(direct.usage).toMatchObject({ cells: 6, detailPages: 0, samples: 1740 });

    // The ordinary toolbar submits this smaller rectangle through the
    // same verified recipient and pool, never the connected-path test API.
    const panel = nativeScoutDialog({
      x: String(x),
      z: String(z),
      width: "3",
      depth: "2",
      grade: "175",
    });
    let response: ReturnType<typeof selected.read> | undefined;
    const unmount = panel.bind({
      read(request, lifetime) {
        response = selected.read(request, lifetime);
        return response;
      },
      cancel() {
        throw Error("The panel must cancel only its own signal");
      },
    });
    try {
      emit(panel.opener, "click");
      emit(panel.form, "input");
      expect(response).toBeUndefined();
      expect(restored.report().jobs).toEqual({ geometry: 1, "frontier.regional-window": 4 });
      expect(emit(panel.form, "submit")).toBe(true);
      assert(response);
      const panelRead = await response;
      assert(panelRead.kind === "TerrainReconnaissance");
      expect(panelRead.connection).toBeUndefined();
      expect(panelRead.usage).toMatchObject({ cells: 6, edges: 17, detailPages: 0, samples: 68 });
      const firstRuns = (report: typeof direct) =>
        report.edges.map(({ id, runs }) => [id, runs[0]]);
      expect(firstRuns(panelRead)).toEqual(firstRuns(direct));
      const count = (status: string) =>
        direct.edges.filter(({ runs }) => runs[0]?.status === status).length;
      const summary = `Checked 6 coarse regions and 17 boundaries. Dry within limit: ${String(count("DrySample"))}; wet: ${String(count("Wet"))}; above grade limit: ${String(count("Grade"))}; retained: ${String(count("Preserve"))}; unknown: ${String(count("Unknown"))}.`;
      expect(panel.status.textContent).toBe(summary);
      const report = scoutTerrainReport(panelRead);
      expect(panel.samples.textContent).toBe(report.rows);
      const dry = direct.edges.find(({ runs }) => runs[0]?.status === "DrySample");
      assert(dry);
      expect(report.rows).toContain(
        `[${dry.edge.lower.join(", ")}] to [${dry.edge.upper.join(", ")}]`,
      );
      expect(report.rows.split("\n").length).toBeLessThanOrEqual(4);
    } finally {
      unmount();
    }
    expect(opened.journal.head()).toBe(immutable.head);
    expect(opened.journal.read()).toBe(immutable.view);
    expect(loan).toHaveBeenCalledTimes(3);

    // The same physical archive content, reconstructed without selection
    // by Continue, still resolves a normal terrain display but has no Scout.
    const unselected = live.journal.fork(parseDurableId("player:resume-unselected-scout", ""));
    const other = await opened.capability.open(
      { kind: "restored", journal: unselected, viewpoint: bookmark },
      player,
      telemetry,
      signal,
    );
    expect(retainedScoutControl(other)).toBeUndefined();
    other.dispose();

    const closingReceipt = restored.holdNext(op);
    const closing = selected.read(query(false, 47), signal);
    const late = await Promise.race([closingReceipt, closing.then(() => undefined)]);
    assert(late);
    deliver = () => {
      late.deliver();
    };
    view.dispose();
    await expect(closing).resolves.toEqual(stale);
    deliver();
    const rebound = await rebindPlayerPreset(bytes);
    expect(rebound.request.identity.world).not.toBe(view.journal.head().world);
    expect(retainedScoutControl(view)).toBeUndefined();
    await expect(selected.read(query(false), signal)).resolves.toEqual(stale);
    expect(loan).toHaveBeenCalledTimes(4);
    expect(restored.report().jobs).toEqual({ geometry: 2, "frontier.regional-window": 6 });
    console.info(
      "Scout Continue audit",
      JSON.stringify({
        bookmark: bookmark.centre,
        windows,
        visits: direct.connection.usage,
        paths: direct.connection.paths.map(({ stations, crossings, peakGradePermille }) => ({
          steps: stations.length - 1,
          crossings: crossings.length,
          peakGradePermille,
        })),
        payloads,
      }),
    );
  } finally {
    deliver();
    life.abort();
    clean.pool.dispose();
    restored.pool.dispose();
    loan.mockRestore();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 45_000);
