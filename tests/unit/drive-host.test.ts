import { RenderScale } from "../../apps/client/games/drive/render-scale";
import { describe, it, expect } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import { bindLook } from "../../apps/client/games/drive/look";
import { DriveCamera } from "../../apps/client/games/drive/camera";
import { Pedals } from "../../apps/client/games/drive/controls";
import { Knockdowns } from "../../apps/client/games/drive/impacts";
import { sliced } from "../../apps/client/games/drive/stream";
import { initialWindow, install } from "../../apps/client/generation/residency";
import type { FrameData } from "../../apps/client/generation/gateway";
import type { surfaces } from "../../apps/client/generation/materials";

const stock: ProjectedMesh = {
  part: "post",
  material: "iron",
  color: [1, 1, 1],
  positions: new Float32Array([-0.1, 0, 0, 0.1, 0, 0, 0, 4, 0]),
  indices: new Uint16Array([0, 1, 2]),
};
const item = (id: string, x: number): Instance => ({
  id,
  classId: "prop",
  providerId: "fixture",
  at: { x, y: 0, z: 64 },
  yaw: 0,
  meshes: [stock],
});
function frame(instances: Instance[]): FrameData {
  return {
    instances,
    center: { x: 0, z: 0 },
    radius: 1,
    lod: 2,
    hour: 12,
    map: { version: 1, mode: "exterior", seed: 12, features: [] },
    stats: {
      epoch: 1,
      revision: 0,
      pages: 9,
      owners: 0,
      bytes: 0,
      workers: 1,
      wallMs: 0,
      workerMs: 0,
      cacheHits: 0,
    },
  };
}
function setup() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const create: ReturnType<typeof surfaces> = Object.assign(
    (part: ProjectedMesh) => CreateBox(part.part, { height: 4, width: 0.2, depth: 0.2 }, scene),
    {
      setQuality: () => {},
      surfaceImage: () => undefined,
      periodFlame: (part: ProjectedMesh) => part,
      entryLens: (part: ProjectedMesh) => part,
      entryAtlasCount: () => 0,
      sweep: function* () {
        yield;
      },
    },
  );
  return { engine, scene, create };
}
describe("Drive foreground and chase", () => {
  it("places a cockpit eye in chassis space, including bank and page rebasing, and restores external views", () => {
    const { engine, scene } = setup();
    try {
      const eye = new TargetCamera("driver", Vector3.Zero(), scene),
        rotation = eye.rotationQuaternion,
        near = eye.minZ;
      const camera = new DriveCamera(
        eye,
        { height: 1.5, halfLength: 2, halfWidth: 1 },
        [-0.38, 1.2, 0.2],
      );
      const p = { x: 200, y: 3, z: 4, yaw: Math.PI / 2, pitch: 0, roll: Math.PI / 2, speed: 0 };
      const empty = { sample: () => undefined, nearby: () => undefined };
      camera.cycle();
      camera.frame(p, [192, 0], empty, 0.02);
      expect(camera.name).toBe("Cockpit");
      expect(eye.position.x).toBeCloseTo(8.2);
      expect(eye.position.y).toBeCloseTo(2.62);
      expect(eye.position.z).toBeCloseTo(5.2);
      const before = eye.position.clone();
      camera.turn(0.4, 0.1);
      camera.frame(p, [192, 0], empty, 0.02);
      expect(eye.position.equalsWithEpsilon(before)).toBe(true);
      camera.cycle();
      camera.frame(p, [192, 0], empty, 0.02);
      expect(eye.minZ).toBe(near);
      expect(eye.rotationQuaternion).toBe(rotation);
      expect(camera.name).toBe("Hood");
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  it("consumes held inputs independently, including same-direction keys", () => {
    const pedals = new Pedals();
    pedals.press("forward", true);
    pedals.key("KeyD", true);
    pedals.key("ArrowRight", true);
    pedals.key("KeyD", false);
    expect(pedals.read()).toMatchObject({ steering: -1, throttle: 1 });
    pedals.clearKeys();
    expect(pedals.read()).toMatchObject({ steering: 0, throttle: 1 });
    pedals.key("KeyS", true);
    expect(pedals.read()).toMatchObject({ brake: 1, throttle: 0 });
    pedals.clear();
    expect(pedals.read()).toMatchObject({ brake: 0, throttle: 0 });
  });
  it("matches display handedness, contracts near walls and survives a page shift", () => {
    const { engine, scene } = setup();
    try {
      const eye = new TargetCamera("driver", Vector3.Zero(), scene);
      const camera = new DriveCamera(eye, { height: 1.5, halfLength: 2, halfWidth: 1 });
      const p = { x: 64, y: 0, z: 64, yaw: 0, pitch: 0, speed: 0 };
      const empty = { sample: () => undefined, nearby: () => undefined };
      camera.frame(p, [64, 64], empty, 0.02);
      const far = eye.position.z;
      expect(far).toBeLessThan(-3);
      const right = Vector3.TransformCoordinates(new Vector3(-1, 0, 0), eye.getViewMatrix(true));
      expect(right.x).toBeGreaterThan(0);
      camera.frame(
        p,
        [192, 64],
        {
          ...empty,
          nearby: (_a, _b, _c, visit) => {
            visit({
              id: "wall",
              x: 64,
              z: 60.9,
              yMin: 0,
              yMax: 15,
              halfWidth: 3,
              halfLength: 0.5,
              yaw: 0.22,
            });
          },
        },
        0.02,
      );
      expect(eye.position.z).toBeGreaterThan(-2.7);
      expect(eye.position.x).toBe(-128);
      camera.cycle();
      camera.frame(p, [192, 64], empty, 0.02);
      expect(eye.position.z).toBeGreaterThan(0);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  it("holds a parked side view, shortens against a wall and recovers only after driving", () => {
    const { engine, scene } = setup();
    try {
      const eye = new TargetCamera("orbit", Vector3.Zero(), scene);
      const camera = new DriveCamera(eye, { height: 1.5, halfLength: 2, halfWidth: 1 });
      const p = { x: 64, y: 0, z: 64, yaw: 0, pitch: 0, speed: 0 };
      const empty = { sample: () => undefined, nearby: () => undefined };
      camera.hold(true);
      camera.turn(0.25, 0.03);
      camera.frame(p, [64, 64], empty, 0.02);
      const side = eye.position.x;
      expect(side).toBeGreaterThan(4);
      expect(eye.position.z).toBeCloseTo(0);
      camera.hold(false);
      camera.frame(p, [64, 64], empty, 20);
      expect(eye.position.x).toBeCloseTo(side);
      camera.frame(
        p,
        [192, 64],
        {
          ...empty,
          nearby: (_x, _z, _r, visit) => {
            visit({
              id: "column",
              x: 67,
              z: 64,
              halfWidth: 0.5,
              halfLength: 2,
              yMin: 0,
              yMax: 5,
              yaw: 0.2,
            });
          },
        },
        0.01,
      );
      expect(eye.position.x + 128).toBeLessThan(2.5);
      camera.hold(true);
      p.speed = 12;
      camera.frame(p, [64, 64], empty, 10);
      expect(eye.position.z).toBeCloseTo(0);
      camera.hold(false);
      camera.frame(p, [64, 64], empty, 1);
      expect(eye.position.z).toBeCloseTo(0);
      camera.frame(p, [64, 64], empty, 3);
      expect(eye.position.z).toBeLessThan(-5);
      expect(eye.position.x).toBeCloseTo(0, 2);
      expect(p.yaw).toBe(0);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  it("wraps a full turn, clamps elevation, and resets zoom when changing views", () => {
    const { engine, scene } = setup();
    try {
      const eye = new TargetCamera("orbit", Vector3.Zero(), scene);
      const camera = new DriveCamera(eye, { height: 1.5, halfLength: 2, halfWidth: 1 });
      const p = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0 };
      const frame = () => {
        camera.frame(p, [0, 0], { sample: () => undefined, nearby: () => undefined }, 0.016);
      };
      frame();
      const start = eye.position.clone();
      camera.turn(1, 0);
      frame();
      expect(eye.position.subtract(start).length()).toBeLessThan(0.001);
      camera.turn(0.5, 0);
      camera.zoom(-30);
      frame();
      expect(eye.position.z).toBeGreaterThan(2);
      expect(eye.position.z).toBeLessThan(-start.z);
      camera.turn(0.3, 20);
      frame();
      expect(eye.position.y).toBeGreaterThan(4);
      camera.cycle();
      camera.cycle();
      camera.cycle();
      frame();
      expect(eye.position.subtract(start).length()).toBeLessThan(0.001);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  it("shares a touchscreen with the pedals and revokes the captured finger", () => {
    const { engine, scene } = setup();
    const eye = new TargetCamera("touch", Vector3.Zero(), scene);
    const camera = new DriveCamera(eye, { height: 1.5, halfLength: 2, halfWidth: 1 });
    const captures = new Set<number>();
    const canvas = Object.assign(new EventTarget(), {
      ownerDocument: { pointerLockElement: null },
      clientWidth: 400,
      clientHeight: 600,
      setPointerCapture: (id: number) => captures.add(id),
      hasPointerCapture: (id: number) => captures.has(id),
      releasePointerCapture: (id: number) => captures.delete(id),
    }) as unknown as HTMLCanvasElement;
    const touch = (type: string, id: number, x: number) => {
      canvas.dispatchEvent(
        Object.assign(new Event(type), {
          button: 0,
          buttons: 1,
          pointerId: id,
          isPrimary: false,
          pointerType: "touch",
          clientX: x,
          clientY: 150,
        }),
      );
    };
    const input = bindLook(canvas, camera, () => true);
    const frame = () => {
      camera.frame(
        { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0 },
        [0, 0],
        { sample: () => undefined, nearby: () => undefined },
        0.016,
      );
    };
    try {
      touch("pointerdown", 2, 100);
      touch("pointermove", 2, 200);
      touch("pointerdown", 3, 200);
      touch("pointermove", 3, 350);
      expect([...captures]).toEqual([2]);
      frame();
      expect(eye.position.z).toBeCloseTo(0);
      expect(eye.position.x).toBeGreaterThan(4);
      touch("pointercancel", 2, 200);
      expect(captures.size).toBe(0);
      touch("pointermove", 2, 300);
      frame();
      expect(eye.position.z).toBeCloseTo(0);
      input.dispose();
      touch("pointerdown", 4, 10);
      expect(captures.size).toBe(0);
    } finally {
      input.dispose();
      scene.dispose();
      engine.dispose();
    }
  });
  it("keeps a knockdown local to one shared draw and restores it on a new lease", async () => {
    const { engine, scene, create } = setup();
    try {
      const first = item("left", 62),
        second = item("right", 68);
      const snapshot = frame([first, second]);
      const lease = await sliced(initialWindow(snapshot, create), new AbortController().signal);
      const mesh = lease.templates.get(stock);
      if (!mesh) throw Error("No shared template");
      const source = structuredClone(snapshot);
      const neighbour = mesh.thinInstanceGetWorldMatrices()[1]?.clone();
      const changes = new Knockdowns(lease, () => undefined);
      const collision = { id: first.id, speed: 14, nx: 0, nz: -1, x: 62, z: 64 };
      changes.hit({ ...collision, broken: false });
      expect(changes.count).toBe(0);
      changes.hit({ ...collision, broken: true });
      changes.tick(2);
      const [fallen, intact] = mesh.thinInstanceGetWorldMatrices();
      expect(intact?.asArray()).toEqual(neighbour?.asArray());
      expect(Vector3.TransformNormal(Vector3.Up(), fallen ?? Matrix.Identity()).z).toBeCloseTo(
        1,
        4,
      );
      const other = install(frame([first]), create);
      changes.commit(other);
      expect(other.templates.get(stock)?.rotationQuaternion?.x).toBeCloseTo(Math.SQRT1_2, 5);
      expect(snapshot).toEqual(source);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
  it("closes a revoked cooperative upload even between pages", async () => {
    const stop = new AbortController();
    let advanced = 0,
      closed = false;
    function* many() {
      try {
        for (let i = 0; i < 257; i++) {
          advanced++;
          yield 1;
        }
        return advanced;
      } finally {
        closed = true;
      }
    }
    const pending = sliced(many(), stop.signal);
    stop.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(advanced).toBeLessThanOrEqual(64);
    expect(closed).toBe(true);
  });
});

it("scales only after sustained pressure and recovers more slowly", () => {
  const scale = new RenderScale();
  expect(scale.observe(2, true)).toBe(false);
  for (let i = 0; i < 10; i++) scale.observe(22, false);
  expect(scale.value).toBe(1);
  for (let i = 0; i < 30; i++) scale.observe(20, true);
  expect(scale.value).toBe(0.56);
  for (let i = 0; i < 5; i++) scale.observe(60, false);
  expect(scale.value).toBe(0.56);
  expect(scale.observe(60, false)).toBe(true);
  expect(scale.value).toBe(0.7);
});
