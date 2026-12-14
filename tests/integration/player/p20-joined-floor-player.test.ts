import { assert, expect, it, vi } from "vitest";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Ray } from "@babylonjs/core/Culling/ray";
import { applyPose } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { supportRelation } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import { siteWorkroomType, siteWorkroomUse } from "@scenurgy/settlement-pack/specialists/workroom";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import {
  loadJoinedFloor,
  joinedFloorCatalog,
} from "../../../apps/client/composition/site/floor-recipient.edition";
import { workroomCatalog } from "../../../apps/client/composition/site/workroom.edition";
import {
  joinedFloorDisplayCurrent,
  type JoinedFloorDisplayProof,
} from "../../../apps/client/composition/site/floor-recipient";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  authoringTools,
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { siteNavigation } from "../../../apps/client/player/site-navigation";
import { openSiteView, type SiteView } from "../../../apps/client/rendering/site";
import { mountRetainedFloorActor } from "../../../apps/client/rendering/site/retained-floor-actor";
import * as compute from "../../../apps/client/compute/compute-browser";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { continueSaved } from "../spatial/signed-companion-continue";
import optionalPreset from "../../../apps/client/player/examples/joined-workroom.json?raw";
import workedAmendment from "../../../apps/client/player/examples/joined-workroom.amendment.json?raw";

// Stop only at the browser surfaces. Native planning and retained geometry
// still cross an actual Worker; the independently joined actor mounts actual
// provider positions, normals, indices and finishes in a Babylon NullEngine.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));
vi.mock("../../../apps/client/player/site-navigation", () => ({
  siteNavigation: vi.fn(() => ({ pick: vi.fn(), dispose: vi.fn() })),
}));

it("imports the exact joined Workroom, reviews raw JSON, and Continues its actual PBR chair without giving it physics", async () => {
  const { link } = await loadJoinedFloor();
  const context = allocatePlayerDraft(
    parseWorldSeed(732191),
    "a4d3c42c-6185-4372-9a94-92cc54a4c3ea",
  );
  const selected = await resolvePlayerCatalog(joinedFloorCatalog, context);
  const { metadata, authority } = await selected.capability.admission(context);
  const draft = siteDraft(selected.genesis, {
    size: 19,
    cellSize: 2.4,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0.09,
    style: { period: 0.74, richness: 0.27, hue: 138 },
    samples: [],
    links: [],
    items: [
      {
        id: "cabinetmakers",
        form: siteWorkroomType,
        uses: [siteWorkroomUse],
        pin: [9, 11],
        region: [6, 8, 12, 14],
      },
    ],
    limits: [
      { form: "site:Table", max: 0 },
      { form: "site:Seat", max: 0 },
      { form: "site:Bench", max: 0 },
    ],
  });
  const bytes = await exportGenerationPreset(canonicalJson(draft), metadata, authority);
  expect(JSON.parse(optionalPreset)).toEqual(JSON.parse(bytes));
  const imported = await rebindPlayerPreset(optionalPreset);
  expect(imported.capability).toBe(selected.capability);
  expect(playerCapabilities).not.toContain(imported.capability);
  expect(authoringTools(imported.capability)).toBeUndefined();
  await expect(
    rebindPlayerPreset(bytes.replace(joinedFloorCatalog, "f".repeat(64))),
  ).rejects.toThrow();
  const old = await siteForLock(workroomCatalog);
  expect(old.metadata.lock).toBe(
    "e37fe8290f7e1e4e9aead38107dc40e0de61d2af8a8edf21c1ee8d496a9b051a",
  );
  const stock = await bundledSite();
  expect(stock.metadata.lock).not.toBe(joinedFloorCatalog);
  expect(
    stock.metadata.hasActiveProviderOutput(link.provider, link.output, authority.context),
  ).toBe(false);

  const request = await imported.capability.review(imported.request, imported.request.command);
  const live = new AbortController(),
    coldLease = new AbortController();
  const status = { dataset: {}, textContent: "" };
  const controls = {
    status: status as unknown as HTMLElement,
    canvas: vi.fn<() => HTMLCanvasElement>()(),
    step: { parentElement: null } as HTMLButtonElement,
  };
  const engine = new NullEngine();
  const report: { proof: JoinedFloorDisplayProof; vertices: number; triangles: number }[] = [];
  const pool = companionWorkerTransport(1, () => {});
  const acquire = vi
    .spyOn(compute, "acquireBrowserCompute")
    .mockReturnValue({ port: pool.pool, release: vi.fn() });
  const telemetry = new Telemetry("test.joined-floor-player", false);
  const draws = vi.mocked(openSiteView);
  draws.mockImplementation((_canvas, geometry, options) => {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const proof = options?.floorActor;
    if (proof) {
      const { plan } = options;
      assert(plan);
      expect(options.retainedCurrent?.()).toBe(true);
      expect(options.frontier).toBeUndefined();
      expect(options.committedRoad).toBeUndefined();
      expect(geometry.owners.some(({ id }) => id === proof.asset.owner)).toBe(false);
      const mounted = mountRetainedFloorActor(scene, plan, proof);
      expect(() => mountRetainedFloorActor(scene, plan, { ...proof })).toThrow("Foreign");
      expect(scene.getPhysicsEngine()).toBeFalsy();
      const first = mounted.meshes[0];
      assert(first);
      const center = new Vector3(
        (mounted.bounds.min[0] + mounted.bounds.max[0]) / 2,
        mounted.bounds.max[1] + 0.2,
        (mounted.bounds.min[2] + mounted.bounds.max[2]) / 2,
      );
      const picked = scene.pickWithRay(new Ray(center, new Vector3(0, -1, 0), 2), (m) =>
        mounted.has(m),
      );
      assert(picked?.hit && picked.pickedMesh && picked.pickedPoint);
      expect(picked.pickedPoint.y).toBeGreaterThan(mounted.bounds.min[1]);
      expect(mounted.part(picked.pickedMesh, picked.faceId)?.owner).toBe(proof.asset.owner);
      expect(first.getVerticesData(VertexBuffer.NormalKind)?.length).toBe(
        first.getTotalVertices() * 3,
      );
      expect(
        scene.materials.some((m) => m instanceof PBRMaterial && m.name.startsWith("interior:")),
      ).toBe(true);
      expect(mounted.triangles).toBe(
        proof.geometry.geometry.reduce((n, g) => n + g.indices.length / 3, 0),
      );
      const measured = first.getWorldMatrix().getTranslation();
      const mid = (plan.size * plan.cellSize) / 2;
      expect(measured.x).toBeCloseTo(proof.asset.pose.position[0] - mid, 5);
      expect(measured.y).toBeCloseTo(proof.asset.pose.position[1], 5);
      expect(measured.z).toBeCloseTo(proof.asset.pose.position[2] - mid, 5);
      report.push({
        proof,
        vertices: mounted.meshes.reduce((n, m) => n + m.getTotalVertices(), 0),
        triangles: mounted.triangles,
      });
    }
    const display: SiteView = {
      flight: vi.fn<() => SiteView["flight"]>()(),
      stats: {
        draws: geometry.batches.length,
        triangles: geometry.batches.reduce((n, b) => n + b.indices.length / 3, 0),
      },
      enterWalk: () => Promise.resolve(false),
      exitWalk: vi.fn(),
      inspectWalk: () => null,
      reset: vi.fn(),
      frame: () => true,
      setView: vi.fn(),
      pick: () => null,
      dispose: () => {
        scene.dispose();
      },
    };
    return Promise.resolve(display);
  });

  try {
    const first = await imported.capability.open(
      { kind: "fresh", request },
      controls,
      telemetry,
      live.signal,
    );
    const { journal } = first,
      port = first.amendment;
    assert(port);
    const head = journal.head(),
      view = journal.read(),
      prior = journal.captureRootCheckpoint();
    const room = view.asset(parseDurableId("site:cabinetmakers", ""));
    assert(room);
    // Choose independent exact measured frame, not a side effect of the default
    // room camera. A different room owner and a differently scoped preset
    // than the composition tests exercise the normal Player handoff.
    const builtIn = view.relations(room.owner, supportRelation, "out", undefined, 12)[0];
    assert(builtIn);
    const table = view.asset(builtIn.to);
    assert(table);
    const [x, , z] = applyPose([0, 0, 0], room.pose);
    const floor = table.pose.position[1];
    const cm = (v: number) => Math.round(v * 100) / 100;
    const addition: GenerationDraft = {
      ...draft,
      commandId: "player:review-bentwood",
      world: head.world,
      timeline: head.timeline,
      expectedRevision: head.revision,
      scope: {
        frame: room.frame,
        unit: "m",
        min: [cm(x - 0.86), 0, cm(z - 0.76)],
        max: [cm(x + 0.91), floor + 1.97, cm(z + 0.76)],
      },
      entities: [
        { id: "sharedRoom", type: siteWorkroomType, reuse: "existing-only", worldRef: room.owner },
        { id: "replacementSeat", type: "interior:Seating", reuse: "new" },
      ],
      shapes: {
        body: {
          kind: "volume",
          min: [cm(x - 0.77), floor, cm(z - 0.39)],
          max: [cm(x - 0.09), floor + 1.4, cm(z + 0.41)],
        },
        aisle: {
          kind: "volume",
          min: [cm(x + 0.08), floor, cm(z - 0.64)],
          max: [cm(x + 0.82), floor + 1.7, cm(z + 0.64)],
        },
      },
      constraints: [
        author.require(
          "carry-floor",
          supportRelation,
          author.ref("sharedRoom"),
          author.ref("replacementSeat"),
        ),
        author.require(
          "bounded-chair",
          "site:inside",
          author.ref("replacementSeat"),
          author.shape("body"),
        ),
        author.require(
          "leave-bay",
          link.clearance,
          author.ref("replacementSeat"),
          author.shape("aisle"),
        ),
      ],
    };
    const tooThin = {
      ...addition,
      commandId: "player:review-too-thin",
      shapes: {
        ...addition.shapes,
        body: {
          kind: "volume",
          min: [cm(x - 0.78), floor, cm(z - 0.39)],
          max: [cm(x - 0.54), floor + 1.4, cm(z + 0.4)],
        },
      },
    };
    await expect(port.review(new Map([["command", canonicalJson(tooThin)]]))).rejects.toThrow(
      /No changes made/u,
    );
    expect(journal.read()).toBe(view);
    expect(journal.captureRootCheckpoint()).toEqual(prior);
    const renamedBytes = workedAmendment
      .replace('"player:replace-world-identifier"', JSON.stringify(head.world))
      .replace('"player:replace-timeline-identifier"', JSON.stringify(head.timeline));
    expect(JSON.parse(renamedBytes)).toEqual(JSON.parse(canonicalJson(addition)));
    const approved = await port.review(new Map([["command", renamedBytes]]));
    expect(approved.command).toBe(renamedBytes);
    expect(port.describeReview?.(approved)).toContain("4 measured contacts");
    expect(journal.read()).toBe(view);
    expect(journal.captureRootCheckpoint()).toEqual(prior);
    await expect(port.submit({ ...approved }, live.signal)).resolves.toEqual({ kind: "Stale" });

    // Merely loading the same root state never activates the exact companion
    // editor, even if a caller supplies the shell's continueLiveEdits bit.
    const copied = WorldJournal.recover(await imported.capability.genesis(request), prior);
    await expect(
      imported.capability.open(
        { kind: "restored", journal: copied, continueLiveEdits: true },
        controls,
        telemetry,
        live.signal,
      ),
    ).rejects.toThrow(/does not own/u);

    const delivered = await port.submit(approved, live.signal);
    assert(delivered.kind === "Committed", delivered.kind);
    const completed = journal.captureRootCheckpoint(),
      [initialBatch, graft] = completed.batches;
    assert(initialBatch && graft);
    const actor = graft.outcome.bindings.replacementSeat;
    assert(actor);
    const expectedEdge = { from: room.owner, to: actor, relation: supportRelation };
    expect(graft.events.map((e) => e.kind)).toEqual([
      "Entity.Genesis",
      "Asset.Bind",
      "Relation.Add",
    ]);
    expect(journal.read().asset(room.owner)).toBe(room);
    first.dispose();
    const joined = await delivered.display(() =>
      imported.capability.open(
        { kind: "restored", journal, continueLiveEdits: true },
        controls,
        telemetry,
        live.signal,
      ),
    );
    expect(joined.amendment).toBeUndefined();
    expect(joined.flight).toBeUndefined();
    expect(status.textContent).toContain("Collision is not active");
    expect(status.dataset).toMatchObject({
      joinedFloorOwner: actor,
      joinedFloorDonor: room.owner,
      joinedFloorContacts: "4",
      collisionReady: "false",
    });
    expect(vi.mocked(siteNavigation).mock.calls.at(-1)?.[8]).toMatchObject({
      actor,
      edge: expectedEdge,
    });
    joined.dispose();
    const retiredDisplay = report[0]?.proof;
    assert(retiredDisplay);
    expect(joinedFloorDisplayCurrent(retiredDisplay)).toBe(false);

    const cold = await continueSaved(completed);
    expect(cold.capability).toBe(imported.capability);
    expect(cold.journal.head().parent?.revision).toBe(2);
    const retained = cold.journal.snapshot();
    const reopened = await cold.capability.open(
      { kind: "restored", journal: cold.journal },
      controls,
      telemetry,
      coldLease.signal,
    );
    expect(reopened.amendment).toBeUndefined();
    expect(reopened.flight).toBeUndefined();
    expect(cold.journal.snapshot()).toEqual(retained);
    expect(report).toHaveLength(2);
    const [shown, restored] = report;
    assert(shown && restored);
    expect(restored.proof.asset).toEqual(shown.proof.asset);
    expect(restored.proof.edge).toEqual(expectedEdge);
    expect(restored.proof.contacts).toEqual(shown.proof.contacts);
    expect(restored.proof.contacts).toHaveLength(4);
    expect(Object.isFrozen(restored.proof.contacts)).toBe(true);
    expect(restored.proof.geometry).toEqual(shown.proof.geometry);
    expect(restored.vertices).toBe(shown.vertices);
    expect(restored.triangles).toBeGreaterThan(24);
    expect(restored.triangles).toBe(shown.triangles);
    expect(joinedFloorDisplayCurrent(restored.proof)).toBe(true);
    coldLease.abort();
    expect(joinedFloorDisplayCurrent(restored.proof)).toBe(false);

    const forged = await continueSaved({
      ...completed,
      batches: [
        initialBatch,
        {
          ...graft,
          events: graft.events.map((e) =>
            e.kind === "Relation.Add" ? { ...e, edge: { ...e.edge, from: table.owner } } : e,
          ),
        },
      ],
    });
    const beforeRender = draws.mock.calls.length;
    await expect(
      forged.capability.open(
        { kind: "restored", journal: forged.journal },
        controls,
        telemetry,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/support link or native floor/u);
    expect(draws).toHaveBeenCalledTimes(beforeRender);
    expect(pool.report().workers).toBe(1);
    expect(pool.dispatched.filter(({ op }) => op === "plan")).toHaveLength(1);
    expect(pool.dispatched.filter(({ op }) => op === "geometry")).toHaveLength(3);
  } finally {
    live.abort();
    coldLease.abort();
    acquire.mockRestore();
    pool.pool.dispose();
    engine.dispose();
    await telemetry.shutdown();
  }
}, 55_000);
