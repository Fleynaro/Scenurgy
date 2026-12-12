import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { roadSurface } from "@scenurgy/settlement-pack/frontier";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { type SiteBatch, type SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { expect, it, vi } from "vitest";
import { materializeSite } from "../../../apps/client/compute/site";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import type { FlightRange } from "../../../apps/client/rendering/flight";
import { transport } from "./site-transport";

const signal = new AbortController().signal;
const sketch: SiteSketch = {
  size: 15,
  cellSize: 4.3,
  relief: 1.2,
  vegetation: 0.4,
  rivers: 0,
  lakes: 0,
  style: { period: 0.2, richness: 0.58, hue: 28 },
  links: [],
  items: [],
  samples: [0, 1, 2].map((x) => ({ at: [x, 7], layer: "road", value: 1 })),
  frontages: [
    {
      id: "orchard",
      type: "built:Housing",
      min: [-14, 0],
      end: [0, 15],
      count: [1, 1],
      floors: [1, 1],
    },
  ],
};

// Rotate every request, including the district bounds, not a published
// mesh. The north run uses another pitch, seed and carrier station.
async function source(north: boolean) {
  const demand: SiteSketch = north
    ? {
        ...sketch,
        cellSize: 3.8,
        samples: [0, 1, 2].map((z) => ({ at: [9, z], layer: "road", value: 1 })),
        frontages: [
          {
            id: "orchard",
            type: "built:Housing",
            min: [0, -14],
            end: [15, 0],
            count: [1, 1],
            floors: [1, 1],
          },
        ],
      }
    : sketch;
  const kit = await bundledSite();
  const root = {
    world: parseDurableId("turn:one", ""),
    timeline: parseDurableId("test:lease", ""),
    seed: parseWorldSeed(north ? 128 : 127),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root),
    host = await siteGeneration(journal, undefined, { installation: kit });
  const result = await host.handle(canonicalJson(siteDraft(root, demand)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(cold, undefined, kit);
  return { request, plan, kit, catalog: root.catalog, stock: kit.stock, seed: String(root.seed) };
}

it.each([false, true])(
  "reuses the same measured signed pages, not their retired bodies (north: %s)",
  async (north) => {
    const a = await source(north);
    const telemetry = new Telemetry("test.region.turn", false),
      span = telemetry.start("test.region.turn.frame"),
      trace = telemetry.inject(span),
      stream = transport(telemetry);
    const engine = new NullEngine(),
      scene = new Scene(engine),
      material = new PBRMaterial("test", scene),
      batches = new Map<AbstractMesh, SiteBatch>();
    let ok = false;
    const physics = vi.spyOn(Scene.prototype, "enablePhysics");
    let active: FlightRange | undefined;
    try {
      const wasm = await readFile(
        join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
      );
      vi.stubGlobal("fetch", (url: unknown) => {
        if (!String(url).endsWith("/HavokPhysics.wasm")) throw Error(String(url));
        return Promise.resolve(
          new Response(new Uint8Array(wasm), {
            headers: { "Content-Type": "application/wasm" },
          }),
        );
      });
      vi.stubGlobal("window", { setTimeout });
      vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
        queueMicrotask(() => {
          cb(performance.now());
        });
      });
      const original = await materializeSite(
        stream.pool,
        a.request,
        a.plan,
        telemetry,
        trace,
        signal,
        "near",
        a.catalog,
      );
      const status = { dataset: {} } as HTMLElement;
      let uploads = 0;
      const extension = await openFrontier({
        ...a,
        telemetry,
        trace,
        scene,
        batches,
        original,
        status,
        pool: stream.pool,
        current: () => true,
        material: () => material,
        upload(mesh, batch, mat) {
          const data = new VertexData();
          data.positions = batch.positions;
          data.normals = batch.normals;
          data.colors = batch.colors;
          data.indices = batch.indices;
          data.applyToMesh(mesh, false);
          mesh.material = mat;
          mesh.freezeWorldMatrix();
          uploads++;
        },
        present() {},
      });
      const eye = { position: [0, 18, 0] as const, yaw: north ? Math.PI : -Math.PI / 2, pitch: 0 };
      const project = (direction: 1 | -1) => {
        const d = direction === 1 ? 16 : 0;
        if (!active) throw Error("No active flight");
        active.project(north ? [0, 18, d] : [d, 18, 0], north ? [0, direction] : [direction, 0]);
      };
      const checkCut = () => {
        const scope = physics.mock.contexts.at(-1);
        if (!(scope instanceof Scene)) throw Error("No native scene");
        const native = scope.getPhysicsEngine();
        if (!(native instanceof PhysicsEngine)) throw Error("No native engine");
        const { size, cellSize: pitch } = a.plan;
        const bearing = a.plan.tiles[north ? 9 : 7 * size];
        if (!bearing?.road) throw Error("No road at the cut");
        const top = roadSurface(bearing.y, false);
        // Soil is 45 mm lower. A short through-cut cannot accidentally accept it.
        for (const d of [-0.005, 0, 0.005]) {
          const x = (north ? 2 * pitch : (-size * pitch) / 2 + d) - extension.origin[0];
          const z = (north ? (-size * pitch) / 2 + d : 0) - extension.origin[1];
          const ray = native.raycast(new Vector3(x, top + 0.03, z), new Vector3(x, top - 0.03, z));
          expect(ray.hasHit).toBe(true);
          expect(ray.hitPointWorld.y).toBeCloseTo(top, 2);
        }
        const station = (north ? 9 : 7) + 0.5 - size / 2;
        const x = (north ? station * pitch : (-(size + 1) * pitch) / 2) - extension.origin[0],
          z = (north ? (-(size + 1) * pitch) / 2 : station * pitch) - extension.origin[1];
        const body = native.raycast(
          new Vector3(x, top + 0.03, z),
          new Vector3(x, top - 0.03, z),
        ).body;
        if (!body?.shape) throw Error("No signed station");
        return { body, shape: body.shape };
      };
      let handoffs = 0;
      const turn = async (direction: 0 | 1 | -1) => {
        const start = performance.now(),
          calls = stream.sent.length,
          pages = uploads;
        if (direction === 0) active = extension.expand(eye);
        if (!active) throw Error("Closed flight");
        if (direction !== 0) project(direction);
        for (;;) {
          if (active.status() === "blocked") throw Error(active.reason?.() ?? "Blocked");
          if (active.status() === "streaming" && status.dataset.frontierSignature) break;
          if (performance.now() - start > 20000) throw Error("No handoff");
          await new Promise((resolve) => setTimeout(resolve, 1));
        }
        const d = status.dataset;
        expect(d.collisionReady).toBe("true");
        expect(d.frontierBlocks).toBe("25");
        expect(Number(d.frontierUnits)).toBe(25);
        expect(Number(d.frontierChargedUnits)).toBe(handoffs ? 40 : 25);
        expect(Number(d.frontierParked)).toBe(handoffs ? 15 : 0);
        expect(Number(d.frontierParkedBytes)).toBeLessThan(8 * 1024 * 1024);
        expect(Number(d.frontierTurns)).toBe(Math.max(0, handoffs - 1));
        expect(stream.sent.length - calls).toBe(handoffs === 0 ? 25 : handoffs === 1 ? 15 : 0);
        if (handoffs < 2) expect(uploads - pages).toBeGreaterThan(0);
        else expect(uploads).toBe(pages);
        for (const mesh of scene.meshes) expect(batches.has(mesh)).toBe(mesh.isEnabled());
        handoffs++;
        return [
          d.frontierSignature,
          d.frontierBodies,
          d.frontierDistricts,
          d.frontierSource,
          d.frontierX,
          d.frontierZ,
        ];
      };
      const before = await turn(0);
      const signed = [...batches].find(([, b]) =>
        b.parts.some((p) => p.owner === a.plan.districts?.[0]?.item.id),
      );
      if (!signed) throw Error("Missing displayed resident");
      const [resident, batch] = signed;
      const prior = checkCut();
      const away = await turn(1);
      expect(away).not.toEqual(before);
      expect(prior.body.isDisposed).toBe(true);
      for (let i = 0; i < 3; i++) {
        expect(resident.isDisposed()).toBe(false);
        expect(resident.isEnabled()).toBe(false);
        expect(batches.has(resident)).toBe(false);
        expect(await turn(-1)).toEqual(before);
        const next = checkCut();
        expect(next.body).not.toBe(prior.body);
        expect(next.shape).toBe(prior.shape);
        expect(batches.get(resident)).toBe(batch);
        expect(await turn(1)).toEqual(away);
        expect(next.body.isDisposed).toBe(true);
      }
      if (north) prior.shape.dispose();
      else batch.positions[0] = Number(batch.positions[0]) + 0.001;
      project(-1);
      await expect.poll(() => active?.status(), { timeout: 8000 }).toBe("blocked");
      expect(status.dataset.frontierSignature).toBe(away[0]);
      expect(status.dataset.frontierDistricts).toBe("[]");
      expect(status.dataset.collisionReady).toBe("true");
      expect(resident.isDisposed()).toBe(true);
      expect(batches.has(resident)).toBe(false);
      ok = true;
    } finally {
      active?.close();
      stream.pool.dispose();
      await new Promise((resolve) => setTimeout(resolve, 1));
      vi.unstubAllGlobals();
      physics.mockRestore();
      scene.dispose();
      engine.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
    }
  },
  30000,
);
