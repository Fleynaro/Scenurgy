import { expect, it } from "vitest";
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
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type { ComputeJob } from "../../../apps/client/compute/compute-pool";
import {
  createTerrainRegion,
  readTerrainRegion,
} from "../../../apps/client/terrain/terrain-region";
import {
  prepareFlightLandscape,
  runLandscapeWork,
} from "../../../apps/client/terrain/generation/landscape-work";
import { isLandscapeWork } from "../../../apps/client/terrain/generation/landscape-wire";
import { runCanopyWork } from "../../../apps/client/terrain/generation/canopy-work";
import { isCanopyWork } from "../../../apps/client/terrain/generation/canopy-wire";
import { terrainRange } from "../../../apps/client/terrain/rendering/flight-range";
import type { CanopyQuality } from "../../../apps/client/terrain/rendering/flight-grove";
import {
  fullCanopyTriangles,
  compactCanopyTriangles,
} from "../../../apps/client/terrain/rendering/canopy-plan";
import type { FlightEye, FlightRange } from "../../../apps/client/rendering/flight";

const start: FlightEye = { position: [224, 30, -32], yaw: 0, pitch: -0.34 };
/** @param flight - One live projection. @returns Quiescent state after an
 * actual staged handoff or refusal. Yield for real hash and worker promises. */
async function settle(flight: FlightRange) {
  await expect.poll(() => flight.status(), { timeout: 20000, interval: 20 }).not.toBe("loading");
  return flight.status();
}

/** @param canopy - Quality request for a new flight.
 * @param saved - Optional recovered camera, scoped by the real parent.
 * @param error - Optionally corrupt one real worker result.
 * @returns An admitted flight through the real worker functions, transfer
 * list, host decoder, residency and Babylon. Only transport timing is local. */
async function range(canopy?: CanopyQuality, saved?: GroundViewpoint, error?: string) {
  const { journal } = await createTerrainRegion(parseWorldSeed(41017));
  const source = await readTerrainRegion(journal),
    landscape = await prepareFlightLandscape(source);
  const telemetry = new Telemetry("test.grove", false),
    span = telemetry.start("test.canopy");
  const engine = new NullEngine();
  engine.getCaps().instancedArrays = true;
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.activeCamera = new TargetCamera("probe", new Vector3(0, 18, -10), scene);
  const dataset: DOMStringMap = {},
    stock: string[] = [];
  let displayed: readonly Mesh[] = [];
  let fault = error;
  const host = terrainRange({
    scene,
    source,
    landscape,
    telemetry,
    trace: telemetry.inject(span),
    ...(saved && { saved }),
    ...(canopy && { canopy }),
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
    current: () => true,
    paint: async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
    compute: {
      async submit<R>(job: ComputeJob<R>) {
        const { input, signal } = job;
        if (!signal) throw Error("Unscoped flight job");
        if (isLandscapeWork(input)) {
          const { output, transfer } = await runLandscapeWork(input, telemetry, signal);
          const reply = structuredClone(output, { transfer });
          if (fault === "missing") Reflect.deleteProperty(reply, "growth");
          if (fault === "owner" && reply.forest)
            Reflect.set(reply.forest.owner, "x", reply.forest.owner.x + 1);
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
  const flight = host.expand(start);
  const hit = (at: Vec3, origin: SurfaceCell) => {
    const ray = new Ray(
      new Vector3(at[0] - origin.x * 64, at[1] + 17, at[2] - origin.z * 64),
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
    displayed: () => displayed.filter((mesh) => mesh.name.startsWith("flight-tree:")),
    hit,
    setFault: (value: string) => {
      fault = value;
    },
    async close() {
      flight.close(start);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(active()).toHaveLength(0);
      expect(scene.meshes.filter((m) => m.name.startsWith("flight-tree:"))).toHaveLength(0);
      expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1 });
      scene.dispose();
      engine.dispose();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
      return host.viewpoint();
    },
  };
}

it.each(["full", "compact"] as const)(
  "stages a bounded %s grove, picks an actual signed root over rebase, then refuses a damaged transfer",
  async (quality) => {
    const a = await range(quality);
    try {
      expect(await settle(a.flight)).toBe("streaming");
      const first = a.active(),
        origin = a.host.visibleOrigin;
      if (!origin) throw Error("Missing origin");
      const sum = () =>
        a.active().reduce((n, m) => n + (m.thinInstanceCount * m.getTotalIndices()) / 3, 0);
      expect(sum()).toBe(Number(a.dataset["canopyTriangles"]));
      expect(sum()).toBeGreaterThan(0);
      expect(sum()).toBeLessThanOrEqual(
        quality === "compact" ? compactCanopyTriangles : fullCanopyTriangles,
      );
      expect(first).toHaveLength(Number(a.dataset["canopyDraws"]));
      expect(new Set(a.displayed())).toEqual(new Set(first));
      expect(a.displayed()).toHaveLength(first.length);
      expect(first.length).toBeLessThanOrEqual(quality === "compact" ? 3 : 9);
      const all = a.scene.meshes.filter(
        (m): m is Mesh => m instanceof Mesh && m.name.startsWith("flight-tree:"),
      );
      expect(new Set(all.map((m) => m.geometry)).size).toBe(all.length);
      expect(new Set(all.map((m) => m.material)).size).toBe(1);
      expect(a.stock.every((k) => k.endsWith(quality === "compact" ? "/2" : "/0"))).toBe(true);
      const m = first.find((m) => m.name.split(":")[2] === (quality === "compact" ? "2" : "0"));
      const root = m?.thinInstanceGetWorldMatrices()[0]?.getTranslation();
      if (!m || !root) throw Error("Missing actual matrix");
      const place: Vec3 = [root.x + 64 * origin.x, root.y, root.z + 64 * origin.z];
      const before = a.hit(place, origin);
      expect(before["Feature"]).toBeTruthy();
      expect(before["Species"]).toBe(m.name.split(":")[1]);
      expect(before["Maturity"]).toMatch(/%$/u);
      // Move one owner while keeping the old stand inside both windows.
      const dx = place[0] < origin.x * 64 ? -1 : 1;
      a.flight.project([224, 30, 32], [dx, 0]);
      expect(await settle(a.flight)).toBe("streaming");
      const second = a.host.visibleOrigin;
      if (!second || second.x === origin.x) throw Error("Missed rebase");
      expect(first.every((mesh) => !a.host.inspection.accepts(mesh))).toBe(true);
      expect(a.hit(place, second)).toMatchObject({
        Feature: before["Feature"],
        Species: before["Species"],
        Maturity: before["Maturity"],
        Vigour: before["Vigour"],
      });
      expect(Number(a.dataset["flightBytes"])).toBeLessThan(25 * 512 * 1024);
      expect(new Set(a.stock).size).toBe(a.stock.length);
      const live = a.active(),
        old = sum();
      a.setFault("missing");
      a.flight.project([224 + dx * 64, 30, 32], [dx, 0]);
      expect(await settle(a.flight)).toBe("blocked");
      expect(a.host.visibleOrigin).toEqual(second);
      expect(a.active().every((mesh, i) => mesh === live[i])).toBe(true);
      expect(new Set(a.displayed())).toEqual(new Set(live));
      expect(sum()).toBe(old);
      expect(a.hit(place, second).Feature).toBe(before["Feature"]);
    } finally {
      await a.close();
    }
  },
  45000,
);

it.each([undefined, "full"] as const)(
  "cold-restores the actual historical edition (%s) on a fresh host",
  async (quality) => {
    const first = await range(quality);
    expect(await settle(first.flight)).toBe("streaming");
    const seen = first.dataset["flightRecipe"],
      stamp = await first.close();
    if (!stamp) throw Error("Missing checkpoint");
    const next = await range("compact", stamp);
    try {
      expect(next.flight.resume).toEqual(start);
      expect(await settle(next.flight)).toBe("streaming");
      expect(next.dataset["flightRecipe"]).toBe(seen);
      if (quality) expect(next.active().length).toBeGreaterThan(0);
      else {
        expect(next.active()).toHaveLength(0);
        expect(next.stock).toHaveLength(0);
      }
    } finally {
      await next.close();
    }
  },
  45000,
);

it.each(["stock", "owner"])(
  "does not expose a partial initial window with a stale %s",
  async (fault) => {
    const a = await range("full", undefined, fault);
    try {
      expect(await settle(a.flight)).toBe("blocked");
      expect(a.host.visibleOrigin).toBeUndefined();
      expect(a.active()).toHaveLength(0);
    } finally {
      await a.close();
    }
  },
  30000,
);
