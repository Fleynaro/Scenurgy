import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { Camera } from "@babylonjs/core/Cameras/camera";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import { NullEngine, NullEngineOptions } from "@babylonjs/core/Engines/nullEngine";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, expect, it, vi } from "vitest";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import { createFlightView } from "../../apps/client/rendering/flight";
import { markFlightPick } from "../../apps/client/rendering/flight/selection";

/** Small DOM input surface for CPU-side lifecycle tests. Babylon owns the real camera and rays. */
class InputCanvas extends EventTarget {
  readonly ownerDocument = Object.assign(new EventTarget(), { defaultView: new EventTarget() });
  readonly style = { touchAction: "pan-x" };
  readonly rect = { left: 35, top: 62, width: 430, height: 260 };
  readonly captures = new Set<number>();
  readonly focus = vi.fn();
  private tab: string | null = null;
  set tabIndex(n: number) {
    this.tab = String(n);
  }
  getAttribute() {
    return this.tab;
  }
  setAttribute(_name: string, value: string) {
    this.tab = value;
  }
  removeAttribute() {
    this.tab = null;
  }
  getBoundingClientRect() {
    return this.rect;
  }
  setPointerCapture(id: number) {
    this.captures.add(id);
  }
  hasPointerCapture(id: number) {
    return this.captures.has(id);
  }
  releasePointerCapture(id: number) {
    this.captures.delete(id);
  }
  /** @param type - Event name. @param x - Viewport CSS x. @param y - Viewport CSS y. */
  pointer(type: string, x: number, y: number) {
    this.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), {
        button: 0,
        pointerId: 1,
        clientX: x,
        clientY: y,
      }),
    );
  }
  /** @param type - Event name. @param code - Physical key. @param ctrl - Modified shortcut.
   * @param alt - Alt is down when dispatching this event. */
  key(type: string, code: string, ctrl = false, alt = false) {
    return this.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), {
        code,
        ctrlKey: ctrl,
        altKey: alt,
        getModifierState: () => false,
      }),
    );
  }
}

const engines: NullEngine[] = [];
afterEach(() => {
  for (const engine of engines.splice(0)) engine.dispose();
  vi.restoreAllMocks();
});

/** @param rightHanded - Babylon scene convention. @returns A translated native camera with deterministic frame time. */
function viewport(rightHanded = true) {
  const options = new NullEngineOptions();
  options.renderWidth = 1080;
  options.renderHeight = 658;
  const engine = new NullEngine(options);
  engines.push(engine);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = rightHanded;
  const original = new TargetCamera("previous", new Vector3(1, 0, 10), scene);
  original.setTarget(new Vector3(1, 0, 0));
  const element = new InputCanvas();
  const canvas = element as unknown as HTMLCanvasElement;
  const time = vi.spyOn(engine, "getDeltaTime").mockReturnValue(20);
  const frame = () => scene.onBeforeRenderObservable.notifyObservers(scene);
  return { canvas, element, scene, original, frame, time, engine };
}

it.each([true, false])(
  "flies along the actual projection axes for 60 headings and slopes (RH=%s)",
  (rightHanded) => {
    const { scene, canvas, original, frame } = viewport(rightHanded);
    const flight = createFlightView({
      scene,
      canvas,
      span: 20,
      accepts: () => false,
      resolve: () => null,
    });
    const origin = original.position.clone();
    for (let heading = 0; heading < 12; heading++) {
      const yaw = ((heading + 0.2) * Math.PI) / 6;
      for (const pitch of [-1.49, -0.3, 0, 0.65, 1.51]) {
        const forward = new Vector3(
          Math.cos(yaw) * Math.cos(pitch),
          Math.sin(pitch),
          Math.sin(yaw) * Math.cos(pitch),
        );
        original.setTarget(origin.add(forward));
        original.getViewMatrix(true);
        const right = original.getDirection(Vector3.Right()).normalize();
        const session = flight.enter(() => {});
        expect(
          scene.activeCamera?.getForwardRay().direction.subtract(forward).length(),
        ).toBeLessThan(1e-6);
        for (const [action, axis] of [
          ["forward", forward],
          ["right", right],
          ["up", Vector3.Up()],
        ] as const) {
          session.reset();
          session.hold(action, true);
          frame();
          const delta = Vector3.FromArray(session.position()).subtract(origin);
          expect(delta.subtract(axis.scale(0.14)).length()).toBeLessThan(1e-6);
        }
        session.reset();
        session.hold("forward", true);
        session.hold("right", true);
        session.hold("boost", true);
        frame();
        expect(Vector3.Distance(origin, Vector3.FromArray(session.position()))).toBeCloseTo(
          0.56,
          7,
        );
        session.exit();
        expect(scene.activeCamera).toBe(original);
      }
    }
    expect(scene.cameras).toEqual([original]);
  },
);

it("returns an orthographic orbit, its original input settings and the canvas after repeated handoffs", () => {
  const { scene, canvas, element } = viewport();
  element.setAttribute("tabindex", "-1");
  const target = new Vector3(3, -2, 4);
  const orbit = new ArcRotateCamera("existing orbit", -0.68, 1.14, 13, target, scene);
  orbit.mode = Camera.ORTHOGRAPHIC_CAMERA;
  orbit.orthoLeft = -12;
  orbit.orthoRight = 12;
  orbit.inertialAlphaOffset = 0.22;
  // An attached native manager with no browser drivers still exercises the actual lease/reattachment.
  orbit.inputs.clear();
  orbit.inputs.attachElement(true);
  scene.activeCamera = orbit;
  const flight = createFlightView({
    scene,
    canvas,
    span: 13,
    accepts: () => false,
    resolve: () => null,
  });
  const old = flight.enter(() => {}),
    current = flight.enter(() => {});
  old.exit();
  old.reset();
  old.hold("up", true);
  expect(flight.active).toBe(true);
  expect(orbit.inputs.attachedToElement).toBe(false);
  expect(scene.activeCamera.mode).toBe(Camera.PERSPECTIVE_CAMERA);
  current.exit();
  current.exit();
  expect(scene.activeCamera).toBe(orbit);
  expect(orbit.inputs.attachedToElement).toBe(true);
  expect(orbit.inputs.noPreventDefault).toBe(true);
  expect([orbit.alpha, orbit.beta, orbit.radius, orbit.inertialAlphaOffset]).toEqual([
    -0.68, 1.14, 13, 0.22,
  ]);
  expect([orbit.mode, orbit.orthoLeft, orbit.orthoRight, orbit.target.asArray()]).toEqual([
    Camera.ORTHOGRAPHIC_CAMERA,
    -12,
    12,
    [3, -2, 4],
  ]);
  expect(element.getAttribute()).toBe("-1");
  expect(element.style.touchAction).toBe("pan-x");
  flight.enter(() => {});
  scene.dispose();
  expect(flight.active).toBe(false);
  expect(() => flight.enter(() => {})).toThrow("released");
});

it("flies one quarter as fast with either Alt and restores normal or Shift speed on release", () => {
  const { scene, canvas, element, frame } = viewport();
  const flight = createFlightView({
    scene,
    canvas,
    span: 20,
    accepts: () => false,
    resolve: () => null,
  });
  const session = flight.enter(() => {});
  const step = () => {
    const before = Vector3.FromArray(session.position());
    frame();
    return Vector3.Distance(before, Vector3.FromArray(session.position()));
  };
  // Alt held outside this canvas (and unrelated Alt shortcuts) are not consumed.
  expect(element.key("keydown", "KeyW", false, true)).toBe(true);
  expect(step()).toBe(0);
  expect(element.key("keydown", "AltLeft", false, true)).toBe(false);
  element.key("keydown", "AltRight", false, true);
  element.key("keydown", "KeyW", false, true);
  expect(step()).toBeCloseTo(0.035);
  expect(element.key("keydown", "Tab", false, true)).toBe(true);
  element.key("keyup", "AltLeft", false, true);
  element.key("keydown", "ShiftRight", false, true);
  expect(step()).toBeCloseTo(0.035);
  element.key("keyup", "AltRight");
  expect(step()).toBeCloseTo(0.56);
  element.key("keyup", "ShiftRight");
  expect(step()).toBeCloseTo(0.14);
  element.key("keydown", "AltLeft", false, true);
  element.key("keyup", "AltLeft");
  expect(step()).toBeCloseTo(0.14);
  element.ownerDocument.defaultView.dispatchEvent(new Event("blur"));
  expect(step()).toBe(0);
});

it("isolates physical keys, preserves alias holds and bounds elapsed time after a long frame", () => {
  const { scene, canvas, element, original, frame, time } = viewport();
  const flight = createFlightView({
    scene,
    canvas,
    span: 40,
    accepts: () => false,
    resolve: () => null,
  });
  const session = flight.enter(() => {}),
    origin = original.position.asArray();
  expect(flight.hasInput).toBe(false);
  expect(element.key("keydown", "KeyW", true)).toBe(true);
  frame();
  expect(session.position()).toEqual(origin);
  expect(element.key("keydown", "Space")).toBe(false);
  element.key("keydown", "KeyE");
  element.key("keyup", "Space");
  frame();
  frame();
  expect(session.position()[1]).toBeCloseTo(0.56);
  element.ownerDocument.defaultView.dispatchEvent(new Event("blur"));
  frame();
  expect(session.position()[1]).toBeCloseTo(0.56);
  session.reset();
  element.key("keydown", "KeyQ");
  element.key("keyup", "KeyQ");
  expect(flight.hasInput).toBe(true);
  time.mockReturnValue(10000);
  frame();
  expect(flight.hasInput).toBe(false);
  frame();
  expect(session.position()[1]).toBeCloseTo(-0.7);
  element.key("keydown", "KeyC");
  element.key("keydown", "ShiftRight");
  element.ownerDocument.dispatchEvent(new Event("visibilitychange"));
  frame();
  expect(session.position()[1]).toBeCloseTo(-0.7);
  session.hold("up", true);
  expect(flight.hasInput).toBe(true);
  element.dispatchEvent(new Event("blur"));
  frame();
  expect(session.position()[1]).toBeCloseTo(-0.7);
  session.exit();
  expect(flight.hasInput).toBe(false);
  expect(element.key("keydown", "Space")).toBe(true);
});

it("records only explicit actions and preserves camera ownership even when diagnostics fail", () => {
  const { scene, canvas, element, frame } = viewport();
  const phases: string[] = [];
  const flight = createFlightView({
    scene,
    canvas,
    span: 5,
    accepts: () => false,
    resolve: () => null,
    observe: (phase) => {
      phases.push(phase);
      if (phase === "renderer.flight.enter") throw new Error("Unavailable exporter");
      return {
        finish(outcome, reason) {
          phases.push([outcome, reason].join("/"));
          throw new Error("Diagnostic flush failed");
        },
      };
    },
  });
  const session = flight.enter(() => {});
  session.hold("left", true);
  frame();
  frame();
  element.pointer("pointerdown", 100, 100);
  element.pointer("pointerup", 100, 100);
  const replacement = new TargetCamera("new owner", Vector3.One(), scene);
  scene.activeCamera = replacement;
  session.exit();
  session.exit();
  expect(scene.activeCamera).toBe(replacement);
  expect(phases).toEqual([
    "renderer.flight.enter",
    "renderer.flight.pick",
    "ok/Miss",
    "renderer.flight.exit",
    "ok/Released",
  ]);
});

it("does not resurrect a released viewport or a previous camera retired during flight", () => {
  const { scene, canvas } = viewport();
  const orbit = new ArcRotateCamera("revocable orbit", 1, 1, 8, Vector3.Zero(), scene);
  orbit.inputs.clear();
  orbit.inputs.attachElement(true);
  scene.activeCamera = orbit;
  const flight = createFlightView({
    scene,
    canvas,
    span: 8,
    accepts: () => false,
    resolve: () => null,
  });
  const first = flight.enter(() => {});
  const reattach = vi.spyOn(orbit.inputs, "attachElement");
  flight.dispose();
  first.exit();
  expect(scene.activeCamera).toBeNull();
  expect(reattach).not.toHaveBeenCalled();
  scene.activeCamera = orbit;
  const next = createFlightView({
    scene,
    canvas,
    span: 8,
    accepts: () => false,
    resolve: () => null,
  });
  const second = next.enter(() => {});
  orbit.dispose();
  second.exit();
  expect(scene.activeCamera).toBeNull();
  expect(scene.cameras.map((c) => c.name)).toEqual(["previous"]);
});

it("resolves a native tap to just its displayed face run on a resized canvas and drops stale selections", () => {
  const { scene, canvas, element, engine } = viewport();
  const pair = new Mesh("shared finish", scene);
  const data = new VertexData();
  data.positions = [-3, -1, 0, -1, -1, 0, -2, 1, 0, 1, -1, 0, 3, -1, 0, 2, 1, 0];
  data.indices = [0, 1, 2, 3, 4, 5];
  data.applyToMesh(pair);
  pair.position.x = 0.6;
  pair.computeWorldMatrix(true);
  const blocker = CreateBox("unbound helper", { size: 5 }, scene);
  blocker.position.z = 3;
  blocker.computeWorldMatrix(true);
  const pick = vi.fn<(detail: number | null) => void>();
  const flight = createFlightView({
    scene,
    canvas,
    span: 6,
    accepts: (mesh) => mesh === pair,
    resolve: (hit) => ({ value: hit.faceId, range: { firstIndex: hit.faceId * 3, indexCount: 3 } }),
  });
  const session = flight.enter(pick);
  const camera = scene.activeCamera;
  if (!camera) throw Error("Missing rendered flight camera");
  const screen = Vector3.Project(
    new Vector3(2.6, -0.25, 0),
    Matrix.IdentityReadOnly,
    camera.getViewMatrix().multiply(camera.getProjectionMatrix()),
    camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()),
  );
  const x = element.rect.left + (screen.x / engine.getRenderWidth()) * element.rect.width;
  const y = element.rect.top + (screen.y / engine.getRenderHeight()) * element.rect.height;
  const tap = (clientX: number, clientY: number) => {
    element.pointer("pointerdown", clientX, clientY);
    element.pointer("pointerup", clientX, clientY);
  };
  element.pointer("pointerdown", x, y);
  element.pointer("pointermove", x + 15, y);
  expect(camera.getForwardRay().direction.x).toBeGreaterThan(0);
  element.pointer("pointermove", x, y);
  element.pointer("pointerup", x, y);
  element.pointer("pointerdown", x, y);
  element.pointer("pointercancel", x, y);
  element.pointer("pointerup", x, y);
  expect(pick).not.toHaveBeenCalled();
  tap(x, y);
  expect(pick).toHaveBeenLastCalledWith(1);
  const marked = scene.meshes.find((mesh) => mesh.parent === pair);
  if (!(marked instanceof Mesh)) throw new Error("Missing selected face geometry");
  expect(marked.geometry).toBe(pair.geometry);
  expect(marked.isPickable).toBe(false);
  expect(marked.subMeshes.map((s) => [s.indexStart, s.indexCount])).toEqual([[3, 3]]);
  tap(element.rect.left + 2, element.rect.top + 2);
  expect(pick).toHaveBeenLastCalledWith(null);
  expect(marked.isDisposed()).toBe(true);
  tap(x, y);
  expect(pick).toHaveBeenLastCalledWith(1);
  pair.dispose();
  expect(pick).toHaveBeenLastCalledWith(null);
  expect(scene.meshes).toEqual([blocker]);
  expect(scene.getMaterialByName("flight selection tint")).toBeNull();
  session.exit();
});

it("places one highlight at the selected thin instance and rejects stale or unrelated face ranges", () => {
  const { scene } = viewport();
  const mesh = CreateBox("prototype", {}, scene);
  mesh.position.set(-7, 3, 2);
  const matrices = new Float32Array(32);
  Matrix.Translation(1, 0, -5).copyToArray(matrices, 0);
  Matrix.Translation(-1, 2, 9).copyToArray(matrices, 16);
  mesh.thinInstanceSetBuffer("matrix", matrices);
  const hit = new PickingInfo();
  hit.hit = true;
  hit.pickedMesh = mesh;
  hit.thinInstanceIndex = 1;
  hit.faceId = 1;
  const overlay = markFlightPick(hit, { value: 1 });
  expect(overlay?.computeWorldMatrix(true).getTranslation().asArray()).toEqual([-8, 5, 11]);
  overlay?.dispose();
  for (const [firstIndex, indexCount] of [
    [0, 3],
    [3, 4],
    [3, 300],
    [0, 0],
  ] as const) {
    expect(markFlightPick(hit, { value: 1, range: { firstIndex, indexCount } })).toBeUndefined();
  }
  hit.thinInstanceIndex = 2;
  expect(markFlightPick(hit, { value: 2 })).toBeUndefined();
  const wire = markFlightPick(hit, {
    value: "both parts",
    bounds: { min: [2, 3, 4], max: [4, 8, 10] },
  });
  expect(wire?.getBoundingInfo().boundingBox.maximumWorld.asArray()).toEqual([4, 8, 10]);
  wire?.dispose();
  expect(scene.meshes).toEqual([mesh]);
});

it("applies travel-aware bounds in logical coordinates and restores the previous camera", () => {
  const { scene, original, canvas, frame } = viewport();
  let offset = 1_000_000;
  const close = vi.fn();
  const motion: number[][] = [];
  const view = createFlightView({
    scene,
    canvas,
    span: 100,
    accepts: () => false,
    resolve: () => null,
    expand: () => ({
      resume: { position: [1_000_001, 8, 23], yaw: Math.PI, pitch: 0 },
      status: () => "streaming",
      guard: ([x, z]) => [Math.min(1_000_002, x), z],
      project: (proposed, travel) => {
        motion.push([...travel]);
        return {
          position: proposed,
          origin: [offset, 0],
        };
      },
      close,
    }),
  });
  const session = view.enter(() => {});
  const expansion = session.expansion;
  if (!expansion) throw Error("Missing range control");
  expect(expansion.status()).toBe("off");
  expansion.toggle();
  expect(session.position()).toEqual([1_000_001, 8, 23]);
  expect(scene.activeCamera?.position.asArray()).toEqual([1, 8, 23]);
  offset += 64;
  frame();
  expect(scene.activeCamera?.position.x).toBe(-63);
  session.hold("right", true);
  frame();
  frame();
  expect(motion.at(-1)?.[0]).toBeGreaterThan(0);
  expect(session.position()[0]).toBe(1_000_002);
  expansion.toggle();
  expect(close).toHaveBeenLastCalledWith({ position: [1_000_002, 8, 23], yaw: Math.PI, pitch: 0 });
  expect(session.position()).toEqual(original.position.asArray());
  expansion.toggle();
  session.reset();
  expect(close).toHaveBeenLastCalledWith(undefined);
  expect(expansion.status()).toBe("off");
  expansion.toggle();
  session.exit();
  expect(close).toHaveBeenCalledTimes(3);
  expect(scene.activeCamera).toBe(original);
  expansion.toggle();
  expect(expansion.status()).toBe("off");
});

it.each([-1, 1])(
  "holds a pitched diagonal at a signed edge until the pending strip arrives (sign=%s)",
  async (sign) => {
    const { scene, canvas, frame } = viewport(sign > 0);
    const first = { x: -300_011, z: 42_305 };
    const second = { x: first.x + sign, z: first.z };
    let visible = first;
    let release = () => {};
    const paused = new Promise<void>((resolve) => {
      release = resolve;
    });
    // Keep the injected range unchanged until a whole neighboring window
    // is available. Signed load ordering is tested at Vector's real gateway;
    // this camera fixture exercises its reusable pitched travel equations.
    const shift = paused.then(() => {
      visible = second;
    });
    const x = (first.x + 0.5) * 64 + sign * 144,
      y = 2.5,
      z = (first.z + 0.5) * 64;
    const pitch = -sign * 0.65,
      yaw = (sign * Math.PI) / 3;
    const speed = 200 * 0.35 * 0.02,
      dx = Math.sin(yaw) * Math.cos(pitch) * speed,
      dy = Math.sin(pitch) * speed,
      dz = Math.cos(yaw) * Math.cos(pitch) * speed;
    const fraction = 0.125 / Math.abs(dx);
    const eye: Vec3 = [x - sign * 0.125, y, z];
    const guard = ([x, z]: Vec2): Vec2 => {
      const cx = (visible.x + 0.5) * 64;
      return [Math.min(cx + 144, Math.max(cx - 144, x)), z];
    };
    let heading: Vec2 = [0, 0];
    const view = createFlightView({
      scene,
      canvas,
      span: 200,
      accepts: () => false,
      resolve: () => null,
      expand: () => ({
        resume: { position: eye, pitch, yaw },
        status: () => (visible.x === first.x ? "loading" : "streaming"),
        guard,
        project: (proposed, travel) => {
          heading = travel;
          return { position: proposed, origin: [visible.x * 64, visible.z * 64] };
        },
        close() {},
      }),
    });
    const session = view.enter(() => {});
    try {
      const expansion = session.expansion;
      if (!expansion) throw Error("Missing range control");
      expansion.toggle();
      session.hold("forward", true);
      frame();
      const stop = session.position();
      expect(stop[0]).toBe(x);
      expect(stop[1]).toBeCloseTo(y + dy * fraction, 7);
      expect(stop[2]).toBeCloseTo(z + dz * fraction, 7);
      for (let i = 0; i < 500; i++) frame();
      expect(session.position()).toEqual(stop);
      expect(heading[0]).toBeCloseTo(dx, 14);
      expect(heading[1]).toBeCloseTo(dz, 14);
      session.hold("right", true);
      session.hold("boost", true);
      for (let i = 0; i < 500; i++) frame();
      expect(session.position()).toEqual(stop);
      session.hold("right", false);
      session.hold("boost", false);

      // Separate lift remains freely controllable, including deliberately
      // going below the local ground. Only the pitched ray was obstructed.
      session.hold("down", true);
      frame();
      const lift = speed / Math.max(1, Math.hypot(Math.cos(pitch), Math.sin(pitch) - 1));
      expect(session.position()[1]).toBeCloseTo(stop[1] - lift, 8);
      session.hold("forward", false);
      for (let i = 0; i < 10; i++) frame();
      const low = session.position();
      expect(low[1]).toBeCloseTo(stop[1] - lift - 10 * speed, 8);
      expect(low[1]).toBeLessThan(0);
      expect([low[0], low[2]]).toEqual([stop[0], stop[2]]);
      session.hold("down", false);
      session.hold("up", true);
      frame();
      session.hold("up", false);
      const bookmark = session.position();
      expect(bookmark[1]).toBeCloseTo(low[1] + speed, 8);
      release();
      await shift;
      frame();
      expect(session.position()).toEqual(bookmark);
      expect(scene.activeCamera?.position.x).toBeCloseTo(bookmark[0] - second.x * 64, 7);
      session.hold("forward", true);
      frame();
      expect(session.position()[0]).toBeCloseTo(bookmark[0] + dx, 7);
      expect(session.position()[1]).toBeCloseTo(bookmark[1] + dy, 7);
      expect(session.position()[2]).toBeCloseTo(bookmark[2] + dz, 7);
    } finally {
      release();
      session.exit();
      await shift;
    }
  },
);

it("clips both directions at the nearer Z edge, preserving cardinal travel along the rim", () => {
  const { scene, canvas, frame } = viewport();
  const yaw = Math.PI / 4,
    pitch = Math.PI / 6;
  let entry = { position: [-0.5, 0, 0] as Vec3, yaw, pitch };
  const view = createFlightView({
    scene,
    canvas,
    span: 200,
    accepts: () => false,
    resolve: () => null,
    expand: () => ({
      resume: entry,
      status: () => "loading",
      guard: ([x, z]) => [Math.min(0, x), Math.min(0.25, z)],
      project: (position) => ({ position, origin: [0, 0] }),
      close() {},
    }),
  });
  const session = view.enter(() => {});
  if (!session.expansion) throw Error("Missing range control");
  session.expansion.toggle();
  session.hold("forward", true);
  frame();
  const stop = session.position();
  expect(stop[0]).toBeCloseTo(-0.25, 8);
  expect(stop[1]).toBeCloseTo((0.25 * Math.tan(pitch)) / Math.cos(yaw), 8);
  expect(stop[2]).toBe(0.25);
  frame();
  expect(session.position()).toEqual(stop);
  session.reset();
  // sin(π) is not exactly zero. A pure move towards -Z along a
  // boundary at X=0 must not be stopped by the roundoff residue.
  entry = { position: [0, -2, 0], yaw: Math.PI, pitch: 0 };
  session.expansion.toggle();
  session.hold("forward", true);
  frame();
  expect(session.position()[0]).toBe(0);
  expect(session.position()[1]).toBe(-2);
  expect(session.position()[2]).toBeCloseTo(-1.4, 8);
  session.exit();
});

it("keeps input and guarded travel live without drawing past a busy presentation fence", () => {
  const { scene, canvas, element, frame, time } = viewport();
  const flight = createFlightView({
    scene,
    canvas,
    span: 40,
    manual: true,
    accepts: () => false,
    resolve: () => null,
    expand: () => ({
      status: () => "streaming",
      guard: ([x, z]) => [x, Math.max(8, z)],
      project: (position) => ({ position, origin: [0, 0] }),
      close() {},
    }),
  });
  const session = flight.enter(() => {});
  session.expansion?.toggle();
  const entry = session.position();
  element.key("keydown", "KeyW");
  time.mockReturnValue(1000);
  for (let n = 0; n < 3; n++) flight.advance(false);
  // Preserve the 50ms clamp, then discard the fraction beyond a real edge.
  expect(session.position()[2]).toBeCloseTo(8);
  expect(scene.activeCamera?.position.asArray()).toEqual(entry);
  element.key("keyup", "KeyW");
  flight.advance(true);
  expect(scene.activeCamera?.position.z).toBeCloseTo(8);
  session.hold("up", true);
  flight.advance(true);
  frame();
  expect(session.position()[1]).toBeCloseTo(0.7);
  session.hold("up", false);
  const heading = scene.activeCamera?.getForwardRay().direction.clone();
  element.pointer("pointerdown", 115, 100);
  element.pointer("pointermove", 235, 100);
  expect(flight.advance(false)).toBe(true);
  expect(scene.activeCamera?.getForwardRay().direction).toEqual(heading);
  expect(flight.advance(true)).toBe(true);
  expect(scene.activeCamera?.getForwardRay().direction).not.toEqual(heading);
  element.pointer("pointerup", 235, 100);
  element.pointer("pointerdown", 115, 100);
  flight.advance(true);
  element.pointer("pointerup", 115, 100);
  expect(flight.advance(true)).toBe(true);
  expect(flight.advance(true)).toBe(false);
  session.exit();
  expect(flight.advance(true)).toBe(false);
});
