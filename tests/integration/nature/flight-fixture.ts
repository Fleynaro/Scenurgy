import { expect } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Ray } from "@babylonjs/core/Culling/ray";
import { parseWorldSeed } from "@scenurgy/contracts";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type { ComputeJob } from "../../../apps/client/compute/compute-pool";
import {
  createTerrainRegion,
  readTerrainRegion,
  terrainCurrent,
} from "../../../apps/client/terrain/terrain-region";
import {
  prepareFlightLandscape,
  runLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-work";
import { isLandscapeWork } from "../../../apps/client/terrain/generation/landscape-wire";
import { runCanopyWork, runCoverWork } from "../../../apps/client/terrain/generation/stock-work";
import { isCanopyWork, isCoverWork } from "../../../apps/client/terrain/generation/stock-wire";
import {
  terrainRange,
  type TerrainFlightCompute,
} from "../../../apps/client/terrain/rendering/flight-range";
import type { CanopyQuality } from "../../../apps/client/terrain/rendering/flight-grove";

import type { FlightEye, FlightRange } from "../../../apps/client/rendering/flight";

/** NullEngine stores raw bytes but has no GPU upload completion event.
 * Simulate that event ONLY for CPU lease/ownership checks. Shader and
 * coverage acceptance still require the independent real WebGL fixture. */
class FlightNullEngine extends NullEngine {
  override createRawTexture(...args: Parameters<NullEngine["createRawTexture"]>) {
    const raw = super.createRawTexture(...args);
    raw.isReady = true;
    return raw;
  }
}

export const start: FlightEye = { position: [224, 30, -32], yaw: 0, pitch: -0.34 };
/** @param flight - One live projection. @returns Quiescent state after an
 * actual staged handoff or refusal. Yield for real hash and worker promises. */
export async function settle(flight: FlightRange) {
  await expect.poll(() => flight.status(), { timeout: 20000, interval: 20 }).not.toBe("loading");
  return flight.status();
}

/** @param canopy - Quality request for a new flight.
 * @param saved - Optional recovered camera, scoped by the real parent.
 * @param error - Optionally corrupt one real worker result.
 * @param cover - Fresh opt-in only, never override a recovered flight.
 * @param receive - Optional transport barrier after actual transfer, before decode.
 * May inject a receipt-local fault even after the consumer aborts the request.
 * @param compute - Optionally send the actual production flight work through a shared pool.
 * @param archived - Independently admitted or cold recovered World; defaults to the standard fixture.
 * @param branching - Request the new opt-in branch/atlas profile on a fresh visit.
 * @returns An admitted flight through the real worker functions, transfer
 * list, host decoder, residency and Babylon. Only transport timing is local. */
export async function range(
  canopy?: CanopyQuality,
  saved?: GroundViewpoint,
  error?: string,
  cover = false,
  receive?: (cell: SurfaceCell, signal: AbortSignal) => Promise<string | undefined>,
  compute?: TerrainFlightCompute,
  archived?: WorldJournal,
  branching = false,
) {
  const journal = archived ?? (await createTerrainRegion(parseWorldSeed(41017))).journal;
  const source = await readTerrainRegion(journal),
    landscape = await prepareFlightLandscape(source);
  const telemetry = new Telemetry("test.grove", false),
    span = telemetry.start("test.canopy");
  const engine =
    branching ||
    saved?.witness === landscape.woodlandRecipe ||
    saved?.witness === landscape.woodlandCoverRecipe
      ? new FlightNullEngine()
      : new NullEngine();
  engine.getCaps().instancedArrays = true;
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.activeCamera = new TargetCamera("probe", new Vector3(0, 18, -10), scene);
  const dataset: DOMStringMap = {},
    stock: string[] = [],
    groundStock: string[] = [],
    terrainJobs: SurfaceCell[] = [],
    counts = new Map<string, number>();
  let displayed: readonly Mesh[] = [];
  let fault = error,
    terrainRunning = 0,
    terrainPeak = 0;
  const host = terrainRange({
    scene,
    source,
    landscape,
    telemetry,
    trace: telemetry.inject(span),
    ...(saved && { saved }),
    ...(canopy && { canopy }),
    branching,
    cover,
    ground: new PBRMaterial("soil", scene),
    water: new PBRMaterial("pool", scene),
    status: { dataset, textContent: "" },
    pause() {},
    hide() {},
    restore() {},
    clearSelection() {},
    presentTrees(trees) {
      displayed = trees.flatMap((lease) => lease.activeMeshes());
    },
    current: () => terrainCurrent(journal, source),
    paint: async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    compute: compute ?? {
      async submit<R>(job: ComputeJob<R>) {
        const { input, signal } = job;
        if (!signal) throw Error("Unscoped flight job");
        if (isLandscapeWork(input)) {
          terrainJobs.push(input.cell);
          terrainPeak = Math.max(terrainPeak, ++terrainRunning);
          try {
            const { output, transfer } = await runLandscapeWork(input, telemetry, signal);
            const reply = structuredClone(output, { transfer });
            const receiptFault = (receive && (await receive(input.cell, signal))) ?? fault;
            if (receiptFault === "soil" && reply.soil) reply.soil[1] = Number(reply.soil[1]) ^ 1;
            if (reply.cover) {
              counts.set(
                [input.cell.x, input.cell.z].join("/"),
                reply.cover.filter((n, i) => i >= 4 && i % 3 === 1 && n !== 0).length,
              );
              if (receiptFault === "tamper") reply.cover[0] = 0;
            }
            if (receiptFault === "ledger") Reflect.deleteProperty(reply, "cover");
            if (receiptFault === "missing") Reflect.deleteProperty(reply, "growth");
            if (receiptFault === "owner" && reply.forest)
              Reflect.set(reply.forest.owner, "x", reply.forest.owner.x + 1);
            if (receiptFault?.startsWith("scope:") && reply.forest)
              // Keep the correct signed owner, ordinals and all geometry/growth.
              // Only change the coherent feature namespace to another real one.
              reply.forest = {
                ...reply.forest,
                candidates: reply.forest.candidates.map((tree) => ({
                  ...tree,
                  key: receiptFault.slice(6) + tree.key.slice(64),
                })),
              };
            return job.decode(reply);
          } finally {
            --terrainRunning;
          }
        }
        if (isCoverWork(input)) {
          groundStock.push([input.form, input.finest].join("/"));
          const { output, transfer } = await runCoverWork(input, telemetry, signal);
          const reply = structuredClone(output, { transfer });
          if (fault === "ground") reply.batches.pop();
          return job.decode(reply);
        }
        if (!isCanopyWork(input)) throw Error("Unexpected flight operation");
        stock.push([input.species, input.finest].join("/"));
        const { output, transfer } = await runCanopyWork(input, telemetry, signal);
        const reply = structuredClone(output, { transfer });
        if (fault === "stock") reply.batches.pop();
        return job.decode(reply);
      },
    },
  });
  const active = () =>
    scene.meshes.filter(
      (m): m is Mesh => m instanceof Mesh && m.name.startsWith("flight-tree:") && m.isEnabled(),
    );
  const understorey = () =>
    scene.meshes.filter(
      (m): m is Mesh => m instanceof Mesh && m.name.startsWith("flight-cover:") && m.isEnabled(),
    );
  const flight = host.expand(start);
  const hit = (at: Vec3, origin: SurfaceCell, above = 17) => {
    const ray = new Ray(
      new Vector3(at[0] - origin.x * 64, at[1] + above, at[2] - origin.z * 64),
      Vector3.Down(),
      19,
    );
    const contact = scene.pickWithRay(ray, (m) => host.inspection.accepts(m));
    if (!contact?.pickedMesh || !contact.hit) throw Error("Missing tree ray");
    const view = host.inspection.resolve(contact)?.value;
    if (!view) throw Error("Missing tree inspection");
    return Object.fromEntries(view.fields.map((f) => [f.label, f.value]));
  };
  return {
    dataset,
    host,
    scene,
    stock,
    flight,
    active,
    understorey,
    groundStock,
    /** Real landscape worker dispatches and unsettled transfer high-water mark. */
    terrainJobs,
    terrainPeak: () => terrainPeak,
    counts,
    landscape,
    allDisplayed: () => displayed,
    displayed: () => displayed.filter((mesh) => mesh.name.startsWith("flight-tree:")),
    hit,
    setFault: (value: string) => {
      fault = value;
    },
    /** @param bookmark - Actual last logical pose, defaults to the standard fixture entry. */
    async close(bookmark: FlightEye = start) {
      flight.close(bookmark);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(active()).toHaveLength(0);
      expect(scene.meshes.filter((m) => m.name.startsWith("flight-cover:"))).toHaveLength(0);
      expect(scene.meshes.filter((m) => m.name.startsWith("flight-tree:"))).toHaveLength(0);
      expect(scene.materials.some((m) => m.name === "upland-soil")).toBe(false);
      expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
      scene.dispose();
      engine.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
      return host.viewpoint();
    },
  };
}
