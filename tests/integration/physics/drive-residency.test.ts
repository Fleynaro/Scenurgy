import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { Scene } from "@babylonjs/core/scene";
import { pageBounds, PAGE_SIZE } from "@scenurgy/generation-pack/authoring";
import type { ComputeWorkerPort } from "../../../apps/client/compute/compute-pool";
import type { PageWork } from "../../../apps/client/generation/generation.worker";
import type { Packet } from "../../../apps/client/generation/packet";
import { VectorGateway, type WindowRequest } from "../../../apps/client/generation/gateway";
import { pageKey } from "../../../apps/client/generation/window";
import { install, WindowStream } from "../../../apps/client/generation/residency";
import { sampling } from "../../../apps/client/gallery/rendering/quality";
import { surfaces } from "../../../apps/client/generation/materials";
import { rollingWindow } from "../../../apps/client/games/drive/stream";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { DrivePhysics } from "../../../apps/client/games/drive/physics";

// Only terrain production and the GPU are fixtures. Packet validation,
// caching, foreground indexing, wheel contact, V2 physics, native leases,
// floating origins and the real observer's handoff run exactly as in play.
function flat({ stamp, sky }: PageWork): Packet {
  const { page } = stamp,
    bounds = pageBounds(page),
    s = PAGE_SIZE;
  return {
    stamp,
    elapsedMs: 1,
    result: {
      version: 1,
      page,
      bounds,
      dependencies: [],
      issues: [],
      instances: sky?.only
        ? []
        : [
            {
              id: pageKey(page),
              classId: "terrain",
              providerId: "test.ground",
              at: { ...bounds.min, y: 0 },
              yaw: 0,
              meshes: [
                {
                  material: "soil",
                  part: "terrain",
                  color: [0.2, 0.4, 0.3],
                  positions: new Float32Array([0, 0, 0, 0, 0, s, s, 0, s, s, 0, 0]),
                  indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
                },
              ],
            },
          ],
    },
    ...(sky && { sky: { sun: { x: 0, y: 1, z: 0 }, intensity: 1, color: [1, 1, 1], stars: [] } }),
  };
}
function producer(): ComputeWorkerPort {
  let receive: (value: unknown) => void;
  return {
    listen(cb) {
      receive = cb;
    },
    dispose() {
      return;
    },
    send(command) {
      if (command.kind === "compute.cancel") return;
      const { id, input } = command;
      queueMicrotask(() => {
        receive({ kind: "compute.completed", version: 1, id, output: flat(input as PageWork) });
      });
    },
  };
}

it("holds a car at a delayed frontier, commits tyres and draw together, then drives past the old edge", async () => {
  const request: WindowRequest = {
    center: { x: -1188, z: 3900 },
    radius: 1,
    hour: 15,
    lod: 2,
    map: { version: 1, mode: "exterior", seed: 88, features: [] },
  };
  const x = (request.center.x + 0.5) * PAGE_SIZE,
    z = (request.center.z + 0.5) * PAGE_SIZE;
  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const car = await DrivePhysics.create(
    {
      halfWidth: 0.9,
      halfLength: 2.2,
      height: 1.5,
      maxSteer: 0.32,
      wheels: [-1, 1].flatMap((a) =>
        [-1, 1].map((b) => ({
          station: String(a) + ":" + String(b),
          x: b * 0.76,
          z: a * 1.25,
          radius: 0.32,
          stroke: 0.025,
        })),
      ),
    },
    { x, y: 0, z: z + 48, yaw: 0 },
    undefined,
    {},
    new Uint8Array(bytes).buffer,
  );
  const engine = new NullEngine(),
    scene = new Scene(engine),
    gateway = new VectorGateway(2, producer),
    ground = new ResidentGround();
  // NullEngine has no shader compilation queue. Preserve the actual
  // material factory, native transforms, leases and disposal.
  const readiness = vi.spyOn(Mesh.prototype, "isReady").mockReturnValue(true);
  const create = surfaces(scene, sampling("hd", engine.getCaps(), 600, 400, 1));
  const stream = new WindowStream(create);
  let end: (() => void) | undefined;
  try {
    const packet = await gateway.generate(request, () => undefined);
    ground.replace(packet);
    const initial = install(packet, create);
    const behind = z - PAGE_SIZE,
      ahead = z + 2 * PAGE_SIZE;
    const active = () => [ground.sample(x, behind)?.y, ground.sample(x, ahead)?.y];
    const spy = vi.spyOn(stream, "prepare");
    const publish = vi.fn(() => active());
    const region = rollingWindow(
      { ground, stream, gateway, request, notify: () => undefined, publish },
      initial,
    );
    end = () => {
      region.dispose();
    };
    const tick = () => car.step(1 / 120, { throttle: 1, steering: 0 }, ground);
    // No presentation opportunity until the spring footprint has almost run
    // out of terrain. A lack of contacts must never count as free fall.
    for (let n = 0; n < 2100; n++) {
      if (!tick()) break;
      region.follow(car.sample(), false);
    }
    const held = car.sample();
    expect(held.z - z).toBeGreaterThan(PAGE_SIZE);
    expect(held.z - z).toBeLessThan(1.5 * PAGE_SIZE);
    expect(tick()).toBe(false);
    expect(car.sample()).toEqual(held);
    expect(spy).toHaveBeenCalledTimes(1);
    const scheduled = spy.mock.results[0];
    if (scheduled?.type !== "return") throw Error("Expected a staged draw");
    const progress = { warmed: false };
    const candidate = scheduled.value.then(() => {
      progress.warmed = true;
    });
    for (let n = 0; n < 100 && !progress.warmed; n++) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      stream.pump(true, true);
    }
    expect(progress.warmed).toBe(true);
    await candidate;
    region.follow(held, false);
    expect(publish).not.toHaveBeenCalled();
    expect(region.origin).toEqual([x, z]);
    expect(active()).toEqual([0, undefined]);
    expect(tick()).toBe(false);
    region.follow(held, true);
    expect(publish).toHaveReturnedWith([undefined, 0]);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(region.origin).toEqual([x, z + PAGE_SIZE]);
    expect(car.sample()).toEqual(held);
    for (let n = 0; n < 160; n++) {
      if (!tick()) throw Error("Missing contact on the new lease");
      if (Math.abs(car.sample().y) > 0.06) throw Error("Ride jumped at the page boundary");
    }
    expect(car.sample().z - z).toBeGreaterThan(1.5 * PAGE_SIZE);
  } finally {
    readiness.mockRestore();
    end?.();
    car.dispose();
    ground.dispose();
    gateway.dispose();
    scene.dispose();
    engine.dispose();
  }
});
