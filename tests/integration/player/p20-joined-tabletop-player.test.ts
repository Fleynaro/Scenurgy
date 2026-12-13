import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Ray } from "@babylonjs/core/Culling/ray";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { parseDurableId } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";
import { Telemetry } from "@scenurgy/telemetry";
import { assert, expect, it, vi } from "vitest";
import {
  joinedFloorDisplayCurrent,
  restoreJoinedFloorRecipient,
  type JoinedFloorDisplayProof,
} from "../../../apps/client/composition/site/floor-recipient";
import {
  joinedTabletopCatalog,
  loadJoinedTabletop,
} from "../../../apps/client/composition/site/tabletop-recipient.edition";
import * as compute from "../../../apps/client/compute/compute-browser";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { siteNavigation } from "../../../apps/client/player/site-navigation";
import { openSiteView, type SiteView } from "../../../apps/client/rendering/site";
import { mountRetainedFloorActor } from "../../../apps/client/rendering/site/retained-floor-actor";
import poweredWorkshop from "../../../apps/client/player/examples/worktop-workshop-powered.json?raw";
import unpoweredWorkshop from "../../../apps/client/player/examples/worktop-workshop-unpowered.json?raw";
import workshopAddition from "../../../apps/client/player/examples/worktop-workshop.amendment.json?raw";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { continueSaved } from "../spatial/signed-companion-continue";

vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));
vi.mock("../../../apps/client/player/site-navigation", () => ({
  siteNavigation: vi.fn(() => ({ pick: vi.fn(), dispose: vi.fn() })),
}));

type NativeDisplay = {
  readonly proof: JoinedFloorDisplayProof;
  readonly geometry: SiteGeometry;
  readonly triangles: number;
  readonly benchTriangles: number;
  readonly pickedPart: string;
};

it("reviews two real portable power variants and cold-continues their different supported kettle surfaces without activating physics", async () => {
  // Both files share one authored scene. Only the one explicit local power
  // decision changes. The other district stays powered and cannot be borrowed.
  expect(poweredWorkshop.replace(/("cookware:ElectricalHeat",\s*)true/u, "$1false")).toBe(
    unpoweredWorkshop,
  );
  const [powered, unpowered] = await Promise.all([
    rebindPlayerPreset(poweredWorkshop),
    rebindPlayerPreset(unpoweredWorkshop),
  ]);
  expect(powered.capability).toBe(unpowered.capability);
  expect(playerCapabilities).not.toContain(powered.capability);
  expect(authoringTools(powered.capability)).toBeUndefined();

  const engine = new NullEngine();
  const pool = companionWorkerTransport(1, () => {});
  const acquire = vi
    .spyOn(compute, "acquireBrowserCompute")
    .mockReturnValue({ port: pool.pool, release: vi.fn() });
  const telemetry = new Telemetry("test.joined-tabletop-player", false);
  const mounted: NativeDisplay[] = [];
  const lifetimes: AbortController[] = [];
  const status = { dataset: {}, textContent: "" };
  const controls = {
    status: status as unknown as HTMLElement,
    canvas: vi.fn<() => HTMLCanvasElement>()(),
    step: { parentElement: null } as HTMLButtonElement,
  };
  const draws = vi.mocked(openSiteView);
  draws.mockImplementation((_canvas, geometry, options) => {
    const scene = new Scene(engine);
    scene.useRightHandedSystem = true;
    const proof = options?.floorActor;
    if (proof) {
      const plan = options.plan;
      assert(plan);
      const view = mountRetainedFloorActor(scene, plan, proof);
      const table = plan.placed.find(({ id }) => "site:" + id === proof.edge.from);
      assert(table);
      expect(table.form).toBe("furnish:Workbench");
      let benchTriangles = 0,
        benchTop = -Infinity;
      for (const { positions, indices, parts } of geometry.batches) {
        for (const { owner, part, firstFace, faceCount } of parts) {
          if (owner !== table.id) continue;
          benchTriangles += faceCount;
          if (part !== "top.block") continue;
          for (let i = firstFace * 3; i < (firstFace + faceCount) * 3; i++)
            benchTop = Math.max(benchTop, Number(positions[3 * Number(indices[i]) + 1]));
        }
      }
      expect(benchTriangles).toBeGreaterThan(16);
      expect(benchTop).toBeCloseTo(proof.asset.pose.position[1], 5);
      expect(scene.getPhysicsEngine()).toBeFalsy();
      const enamel = scene.getMaterialByName("homeware:enamel");
      const glass = scene.getMaterialByName("homeware:glass");
      assert(enamel instanceof PBRMaterial && glass instanceof PBRMaterial);
      expect(enamel.metallic).toBe(0.16);
      expect(enamel.roughness).toBeCloseTo(0.2776, 6);
      expect(enamel.albedoColor.r).toBeGreaterThan(enamel.albedoColor.g);
      expect(glass.alpha).toBe(0.48);
      expect(glass.transparencyMode).toBe(PBRMaterial.PBRMATERIAL_ALPHABLEND);
      expect(options.retainedCurrent?.()).toBe(true);
      const picked = scene.pickWithRay(
        new Ray(
          new Vector3(
            (view.bounds.min[0] + view.bounds.max[0]) / 2,
            view.bounds.max[1] + 0.12,
            (view.bounds.min[2] + view.bounds.max[2]) / 2,
          ),
          new Vector3(0, -1, 0),
          0.8,
        ),
        (mesh) => view.has(mesh),
      );
      assert(picked?.hit && picked.pickedMesh);
      const part = view.part(picked.pickedMesh, picked.faceId);
      expect(part?.owner).toBe(proof.asset.owner);
      assert(part);
      mounted.push({
        proof,
        geometry,
        triangles: view.triangles,
        benchTriangles,
        pickedPart: part.part,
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
  const nextLifetime = () => {
    const x = new AbortController();
    lifetimes.push(x);
    return x;
  };
  const retainedExamples: NativeDisplay[] = [];
  try {
    for (const [editable, electric] of [
      [powered, true],
      [unpowered, false],
    ] as const) {
      const { capability } = editable;
      const request = await capability.review(editable.request, editable.request.command);
      const live = nextLifetime(),
        archive = nextLifetime();
      const first = await capability.open(
        { kind: "fresh", request },
        controls,
        telemetry,
        live.signal,
      );
      const { journal, amendment: port } = first;
      assert(port);
      const boot = journal.captureRootCheckpoint();
      const { head, view } = journal.snapshot();
      expect(head.catalog).toBe(joinedTabletopCatalog);
      expect(head.revision).toBe(1);
      const bench = view.asset(parseDurableId("site:bench", ""));
      assert(bench);
      const raw = workshopAddition
        .replace('"player:replace-world-identifier"', JSON.stringify(head.world))
        .replace('"player:replace-timeline-identifier"', JSON.stringify(head.timeline));
      if (!electric) {
        const pinned = raw.replace('"cookware:Kettle"', '"cookware:ElectricKettle"');
        await expect(port.review(new Map([["command", pinned]]))).rejects.toThrow(
          /No changes made/u,
        );
      }
      const approval = await port.review(new Map([["command", raw]]));
      expect(approval.command).toBe(raw);
      expect(port.describeReview?.(approval)).toContain(
        electric ? "Kettle with electric dock" : "Kettle with flat hearth feet",
      );
      expect(journal.read()).toBe(view);
      expect(journal.captureRootCheckpoint()).toEqual(boot);
      const result = await port.submit(approval, live.signal);
      assert(result.kind === "Committed", result.kind);
      const completed = journal.captureRootCheckpoint();
      const batch = completed.batches[1];
      assert(batch);
      const owner = batch.outcome.bindings["boil-water"];
      assert(owner);
      expect(batch.events.map(({ kind }) => kind)).toEqual([
        "Entity.Genesis",
        "Asset.Bind",
        "Relation.Add",
      ]);
      expect(journal.read().asset(bench.owner)).toBe(bench);
      first.dispose();
      const joined = await result.display(() =>
        capability.open(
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
        joinedFloorOwner: owner,
        joinedFloorDonor: bench.owner,
        joinedFloorContacts: electric ? "1" : "3",
        collisionReady: "false",
      });
      expect(vi.mocked(siteNavigation).mock.calls.at(-1)?.[8]).toMatchObject({ actor: owner });
      const shown = mounted.at(-1);
      assert(shown);
      expect(shown.proof.asset.recipe.provider).toBe(
        electric ? "cookware:electric" : "cookware:hearth",
      );
      joined.dispose();
      expect(joinedFloorDisplayCurrent(shown.proof)).toBe(false);
      const continued = await continueSaved(completed);
      expect(continued.capability).toBe(capability);
      const before = continued.journal.snapshot();
      const reopened = await capability.open(
        { kind: "restored", journal: continued.journal },
        controls,
        telemetry,
        archive.signal,
      );
      expect(reopened.amendment).toBeUndefined();
      expect(reopened.flight).toBeUndefined();
      expect(continued.journal.snapshot()).toEqual(before);
      const cold = mounted.at(-1);
      assert(cold && cold !== shown);
      expect(cold.proof.geometry).toEqual(shown.proof.geometry);
      expect(cold.triangles).toBe(shown.triangles);
      expect(cold.benchTriangles).toBe(shown.benchTriangles);
      expect(cold.pickedPart).toBe(shown.pickedPart);
      expect(cold.proof.contacts).toHaveLength(electric ? 1 : 3);
      const parts = cold.proof.geometry.geometry.flatMap(({ surfaces }) =>
        surfaces.map(({ slot }) => slot),
      );
      expect(parts.some((part) => part === "electric.base")).toBe(electric);
      expect(parts.some((part) => part === "support.0")).toBe(!electric);
      if (electric) {
        const { kit, link } = await loadJoinedTabletop();
        // Even an otherwise authentic native history cannot display an
        // installed receiver with missing, foreign or malformed factors.
        for (const defect of ["missing", "foreign", "wrong-channels"] as const) {
          const receivers = link.receivers.map((r) => {
            const factors = r.surfaceProfiles;
            if (r.provider !== cold.proof.asset.recipe.provider || !factors) return r;
            return {
              ...r,
              surfaceProfiles(recipe: Parameters<typeof factors>[0]) {
                const [first, ...rest] = factors(recipe);
                assert(first);
                if (defect === "missing") return rest;
                if (defect === "foreign")
                  return [{ ...first, appearance: "homeware:foreign" }, ...rest];
                // A decoded factor can violate the TypeScript tuple at runtime.
                const albedo = { space: "linear", rgb: [0, 0, 0] } as const;
                Object.defineProperty(albedo, "rgb", { value: [0, 0] });
                return [{ ...first, albedo }, ...rest];
              },
            };
          });
          await expect(
            restoreJoinedFloorRecipient(
              continued.journal,
              kit,
              { ...link, receivers },
              owner,
              archive.signal,
            ),
          ).resolves.toBeUndefined();
        }
        expect(continued.journal.snapshot()).toEqual(before);
      }
      retainedExamples.push(cold);
      reopened.dispose();
      expect(joinedFloorDisplayCurrent(cold.proof)).toBe(false);
    }
    expect(mounted).toHaveLength(4);
    if (process.env["SCENURGY_WRITE_KETTLE_PLATE"] === "1") {
      const { writeTabletopPlate } = await import("./tabletop-plate");
      await writeTabletopPlate(mounted);
    }

    expect(pool.report().workers).toBe(1);
    expect(pool.dispatched.filter(({ op }) => op === "plan")).toHaveLength(2);
    expect(pool.dispatched.filter(({ op }) => op === "geometry")).toHaveLength(6);
    console.info(
      "Native retained tabletop optical proof",
      retainedExamples.map((example) => ({
        provider: example.proof.asset.recipe.provider,
        contacts: example.proof.contacts,
        kettleTriangles: example.triangles,
        workbenchTriangles: example.benchTriangles,
        picked: example.pickedPart,
        contactY: example.proof.asset.pose.position[1],
      })),
    );
  } finally {
    for (const controller of lifetimes) controller.abort();
    acquire.mockRestore();
    pool.pool.dispose();
    engine.dispose();
    await telemetry.shutdown();
  }
}, 60_000);
