import { afterEach, assert, expect, it, vi } from "vitest";
import { author, canonicalJson, type GenerationDraft } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { type PlayerControls } from "@scenurgy/player-sdk";
import { siteAuthority, siteContext, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { buildFrontierBlock } from "@scenurgy/settlement-pack/frontier";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { Telemetry } from "@scenurgy/telemetry";
import {
  sidewalkFenceCatalog,
  sidewalkVergeGroupCatalog,
} from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import * as compute from "../../../apps/client/compute/compute-browser";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import preset from "../../../apps/client/player/examples/roadside-survey.json?raw";
import { openSiteView, type SiteView } from "../../../apps/client/rendering/site";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { transport } from "../assets/site-transport";
import { continueSaved } from "../spatial/signed-companion-continue";

// The normal Player rebuilds and transfers real indexed Site geometry and
// proof before this draw boundary. No fake archive, planner or review port.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));
vi.mock("../../../apps/client/player/site-navigation", () => ({
  siteNavigation: () => ({ pick: vi.fn(), dispose: vi.fn() }),
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("opens exact imported survey, explicitly reviews the typed population, and reopens without another writer", async () => {
  const editor = await rebindPlayerPreset(preset);
  expect(playerCapabilities).not.toContain(editor.capability);
  expect(authoringTools(editor.capability)).toBeUndefined();
  const kit = await siteForLock(sidewalkFenceCatalog);
  expect((await editor.capability.genesis(editor.request)).catalog).toBe(kit.metadata.lock);
  const log = new Telemetry("test.roadside.authoring", false);
  const workers: ReturnType<typeof transport>[] = [];
  const native = vi.spyOn(compute, "acquireBrowserCompute").mockImplementation(() => {
    const lane = transport(log, kit);
    workers.push(lane);
    return {
      port: lane.pool,
      release: () => {
        lane.pool.dispose();
      },
    };
  });
  const writes = vi.spyOn(InstalledLayoutRegistry.prototype, "handle");
  const drawing = vi.mocked(openSiteView).mockImplementation(() => {
    const flight: SiteView["flight"] = {
      active: true,
      enter: vi.fn(),
      dispose: vi.fn(),
      clearSelection: vi.fn(),
    };
    return Promise.resolve({
      flight,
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
  });
  const controls: PlayerControls = {
    status: { dataset: {}, textContent: "" } as HTMLElement,
    step: { parentElement: null } as unknown as HTMLButtonElement,
    canvas: vi.fn<() => HTMLCanvasElement>()(),
  };
  const live = new AbortController();
  try {
    // This exact old file can still be admitted under its original digest,
    // but never receives the newly available live public-space author.
    const older = await rebindPlayerPreset(
      preset.replace(sidewalkFenceCatalog, sidewalkVergeGroupCatalog),
    );
    await expect(
      older.capability.open({ kind: "fresh", request: older.request }, controls, log, live.signal),
    ).rejects.toThrow("does not own the requested continuation");
    expect(native).not.toHaveBeenCalled();

    const first = await editor.capability.open(
      { kind: "fresh", request: editor.request },
      controls,
      log,
      live.signal,
    );
    const { journal, amendment } = first;
    assert(amendment);
    expect(amendment.title).toBe("Populate a signed public interval");
    const head = journal.head();
    const before = journal.captureRootCheckpoint();
    expect(head.revision).toBe(1);
    expect(writes).toHaveBeenCalledTimes(1);
    expect(drawing.mock.calls[0]?.[1].batches.length).toBeGreaterThan(0);
    expect(workers[0]?.packets.length).toBeGreaterThan(0);

    const elsewhere = new AbortController();
    await expect(
      editor.capability.open(
        { kind: "restored", journal, continueLiveEdits: true },
        controls,
        log,
        elsewhere.signal,
      ),
    ).rejects.toThrow("does not own the requested continuation");

    const draft: GenerationDraft = {
      schemaVersion: 1,
      op: "World.Generate",
      commandId: "roadside:application-review",
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      seed: head.seed,
      expectedRevision: 1,
      context: siteContext,
      scope: {
        frame: siteFrame,
        unit: "m",
        min: [-436.5, -5, -213.75],
        max: [-354.75, 13, -167.25],
      },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities: [
        { id: "rest-banks", type: "street-fixtures:WaitingPlace", reuse: "new" },
        { id: "planted-edge", type: "street-fixtures:PlantingBed", reuse: "new" },
        { id: "orientation", type: "street-fixtures:DirectionPost", reuse: "new" },
        { id: "entry-gap", type: "fence-access:PedestrianOpening", reuse: "new" },
      ],
      constraints: [author.require("seats", "site:count", author.ref("rest-banks"), 1, 1)],
    };
    const source = "\n" + JSON.stringify(draft, null, 2) + "\n";
    const physical = {
      sides: ["positive"],
      headroomMm: 2200,
      edgeInsetMm: 20,
      verge: { widthMm: 1740, gapMm: 20 },
    };
    const fields = (text: string, p: unknown = physical) =>
      new Map([
        ["director", text],
        ["verge", JSON.stringify(p)],
      ]);
    // Normal portable presets describe new worlds. The later precondition
    // cannot be cleaned away in order to make an apparently transferable file.
    await expect(
      exportGenerationPreset(source, kit.metadata, siteAuthority(head, kit)),
    ).rejects.toMatchObject({ path: "/expectedRevision" });
    const invalid = (attempt: Parameters<typeof amendment.review>[0]) =>
      expect(amendment.review(attempt, live.signal)).rejects.toThrow("No changes made.");
    await invalid(fields(canonicalJson({ ...draft, catalog: sidewalkVergeGroupCatalog })));
    await invalid(fields(canonicalJson({ ...draft, world: "portable:foreign-survey" })));
    await invalid(
      fields(
        source.replace('"expectedRevision": 1', '"expectedRevision": 1, "expectedRevision": 1'),
      ),
    );
    await invalid(
      fields(
        canonicalJson({
          ...draft,
          entities: draft.entities.map((d) =>
            d.id === "orientation" ? { ...d, design: "built:NoSuchDesign" } : d,
          ),
        }),
      ),
    );
    await invalid(fields(source, { ...physical, zone: "invented" }));
    await invalid(
      fields(canonicalJson({ ...draft, scope: { ...draft.scope, max: [-428.5, 13, -167.25] } })),
    );
    expect(writes).toHaveBeenCalledTimes(1);
    expect(journal.captureRootCheckpoint()).toStrictEqual(before);

    const approved = await amendment.review(fields(source), live.signal);
    expect(amendment.describeReview?.(approved)).toContain("Nothing changed.");
    const preview = amendment.reviewPreview?.(approved);
    expect(preview).toContain(source);
    expect(preview).toContain(approved.command);
    expect(approved.command).not.toEqual(source);
    expect(approved.ir?.scope).toStrictEqual({
      frame: draft.scope.frame,
      min: draft.scope.min,
      max: draft.scope.max,
    });
    expect(approved.ir?.entities.find(({ id }) => id === "orientation")?.type).toBe(
      "street-fixtures:DirectionPost",
    );
    expect(
      approved.ir?.constraints.every(
        ({ expression }) =>
          expression.kind === "call" && expression.op === "sidewalkfixtures:occupyVerge",
      ),
    ).toBe(true);
    expect(journal.captureRootCheckpoint()).toStrictEqual(before);

    // A serialized approval, a second apply or merely reopening the shell
    // cannot insert another writer or skip the independently measured result.
    expect(await amendment.submit(structuredClone(approved), live.signal)).toEqual({
      kind: "Stale",
    });
    const delivery = await amendment.submit(approved, live.signal);
    assert(delivery.kind === "Committed");
    expect(writes).toHaveBeenCalledTimes(2);
    expect(writes.mock.calls[1]?.[1]).toBe(approved.command);
    expect(journal.head().revision).toBe(2);
    const saved = journal.captureRootCheckpoint();
    expect(saved.batches[0]).toStrictEqual(before.batches[0]);
    expect(saved.batches[1]?.outcome.hash).toBe(approved.hash);
    expect(saved.batches[1]?.events.map(({ kind }) => kind)).toEqual(
      Array.from({ length: 4 }).flatMap(() => ["Entity.Genesis", "Asset.Bind"]),
    );
    expect(await amendment.submit(approved, live.signal)).toEqual({ kind: "Stale" });
    first.dispose();
    const reopened = await delivery.display(() =>
      editor.capability.open(
        { kind: "restored", journal, continueLiveEdits: true },
        controls,
        log,
        live.signal,
      ),
    );
    expect(reopened.amendment).toBeUndefined();
    expect(reopened.journal).toBe(journal);
    expect(controls.status.dataset["companionOwners"]).toBe("4");
    expect(reopened.journal.captureRootCheckpoint()).toStrictEqual(saved);
    reopened.dispose();

    const loaded = await continueSaved(saved);
    const cold = await loaded.capability.open(
      { kind: "restored", journal: loaded.journal },
      controls,
      log,
      live.signal,
    );
    expect(cold.amendment).toBeUndefined();
    expect(controls.status.dataset["companionOwners"]).toBe("4");
    const companion = drawing.mock.calls.at(-1)?.[2]?.frontier?.companions;
    assert(companion && companion.members.length === 4);
    const field = planCompanionField(companion, kit);
    assert(field.kind === "Planned");
    const fence = companion.members.find(
      ({ asset }) => asset.recipe.outputType === "fence-access:GatedFence",
    );
    assert(fence);
    for (const tier of ["near", "far"] as const) {
      const mesh = buildFrontierBlock(field, fence.cell, tier).geometry;
      assert(mesh);
      const page = await prepareCompanionPage(field, fence.cell, mesh, 1024 * 1024, live.signal);
      assert(page && (await page.verify()));
      expect(page.contacts.some(({ owner }) => owner === fence.asset.owner)).toBe(true);
      expect(
        page.display.some(({ parts }) => parts.some(({ owner }) => owner === fence.asset.owner)),
      ).toBe(true);
    }
    expect(writes).toHaveBeenCalledTimes(2);
    expect(workers.every((p) => p.detached())).toBe(true);
    cold.dispose();
  } finally {
    live.abort();
    for (const lane of workers) lane.pool.dispose();
    await log.shutdown();
  }
}, 95_000);
