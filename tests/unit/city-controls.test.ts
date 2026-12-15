import { readFile } from "node:fs/promises";
import { expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { DriveCamera } from "../../apps/client/games/drive/camera";
import type { DriveGround } from "../../apps/client/games/drive/contact";
import { bindControls, Pedals } from "../../apps/client/games/drive/controls";
import { mountDriveVehicle } from "../../apps/client/games/drive/mount";
import { DrivePhysics } from "../../apps/client/games/drive/physics";
import { buildDriveVehicle } from "../../apps/client/games/drive/vehicle";
import { streetPlay } from "../../apps/client/games/city/runtime";
import { importedTurn, prepareCityMotion } from "../../apps/client/games/city/imported";
import { citySpawn, parkedBlock, stepWalk, walkingDecks } from "../../apps/client/games/city/walk";

const road: DriveGround = {
  sample: (x, z) => ({ x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "terrain" }),
  nearby() {},
};

it("latches a short tap, not repeats, and clears pending jumps on reset or lost keyboard focus", () => {
  const pedals = new Pedals();
  pedals.key("Space", true);
  pedals.key("Space", false);
  expect(pedals.consumeJump()).toBe(true);
  expect(pedals.consumeJump()).toBe(false);
  pedals.key("Space", true);
  expect(pedals.consumeJump()).toBe(true);
  pedals.key("Space", true);
  expect(pedals.consumeJump()).toBe(false);
  expect(pedals.read().handbrake).toBe(true);
  pedals.key("Space", false);
  pedals.key("Space", true);
  pedals.clearKeys();
  expect(pedals.consumeJump()).toBe(false);
  pedals.press("jump", true);
  pedals.press("jump", false);
  expect(pedals.consumeJump()).toBe(true);
  expect(pedals.read().handbrake).toBe(false);
  pedals.press("jump", true);
  pedals.clear();
  expect(pedals.consumeJump()).toBe(false);
});

it("detects admitted 45° W/A intent before the collision yaw smooths away that difference", () => {
  const input = { yaw: 0.11, forward: 1, right: 1, running: true };
  expect(importedTurn(input, 0.11, 0.045)).toEqual({ left: true, at: 0 });
  expect(importedTurn(input, 0.11, 0)).toBeUndefined();
  expect(importedTurn({ ...input, right: -1 }, 0.11, 0.045)).toEqual({ left: false, at: 0 });
  expect(importedTurn({ ...input, right: 0 }, 0.11, 0.045)).toBeUndefined();
});

it("uses physical F on the installed sedan, jumps onto its real roof and hands off to Havok", async () => {
  const sedan = gallery.find((c) => c.id === "modern-car")?.presets[0];
  if (!sedan) throw Error("Missing city car");
  const vehicle = await buildDriveVehicle(
    { ...sedan.values, lod: "mid" },
    "standard",
    0,
    "vehicles/modern-car",
    true,
  );
  const { rig } = vehicle;
  const group = citySpawn(road, { x: -313, y: 0, z: 480, yaw: 0.72 }, [rig]);
  const spawn = group?.cars[0];
  if (!group || !spawn) throw Error("Missing city spawn");
  const decks = walkingDecks(parkedBlock("test", spawn, rig), rig);
  expect(decks.length).toBeGreaterThan(1);
  // Jump along the vehicle axis to a point over the bonnet, not the cabin.
  const nose = rig.halfLength + 1.75;
  const front = stepWalk(
    road,
    { ...spawn, x: spawn.x + nose * Math.sin(spawn.yaw), z: spawn.z + nose * Math.cos(spawn.yaw) },
    { yaw: spawn.yaw, right: 0, forward: -1, running: false, jump: true },
    1,
    decks,
  );
  expect(front.y).toBeGreaterThan(0.5);
  expect(front.y).toBeLessThan(rig.height - 0.25);

  const bytes = await readFile("node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm");
  const physics = await DrivePhysics.create(
    rig,
    spawn,
    undefined,
    {},
    new Uint8Array(bytes).buffer,
  );
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new TargetCamera("city", Vector3.Zero(), scene);
  const body = new TransformNode("car", scene);
  const car = mountDriveVehicle(scene, body, vehicle);
  const eyes = new DriveCamera(camera, rig, car.eye);
  const pedals = new Pedals();
  const actor = vehicle.crew[0]?.actor;
  if (!actor) throw Error("Missing real City walking actor");
  const imported = await prepareCityMotion(actor, new AbortController().signal);
  expect(imported.sample({ phase: 0, speed: 0, time: 0 }).id).toBe("relaxed-idle");
  expect(imported.sample({ phase: 0.2, speed: 1.65, time: 1 }).id).toBe("walk");
  expect(imported.sample({ phase: 0.55, speed: 3.3, time: 2 }).id).toBe("walk-run-blend");
  expect(imported.sample({ phase: 0.76, speed: 5.4, time: 3 }).id).toBe("run");
  expect(
    imported.sample({ phase: 0.76, speed: 5.4, time: 3, turn: { left: true, at: 0.2 } }).id,
  ).toBe("run-left");
  const launch = imported.sample({
    phase: 0.76,
    speed: 5.4,
    time: 3,
    air: { vy: 3.9, clearance: 1.3 },
    jump: { stage: "flight", time: 0, forward: 1 },
  });
  expect(launch.id).toBe("running-leap");
  expect(launch.pose.translations.every((p) => p[0] === 0 && p[1] === 0 && p[2] === 0)).toBe(true);
  let city = streetPlay(
    scene,
    camera,
    road,
    [{ physics, spawn, vehicle, body, car, eyes }],
    group.walker,
    pedals,
    () => {},
    imported,
  );
  // Use the real focus boundary and listener, not a call straight into the
  // transition. KeyboardEvent.code stays KeyF on non-Latin layouts too.
  const canvas = Object.assign(new EventTarget(), { focus() {} }) as unknown as HTMLCanvasElement;
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), { activeElement: canvas, hidden: false }),
  );
  const detach = bindControls(canvas, pedals, {
    pause() {},
    paused: () => false,
    cycleCamera() {},
    reset() {
      city.reset();
    },
    interact() {
      city.interact();
    },
  });
  const key = (code: string, down = true, repeat = false) =>
    canvas.dispatchEvent(
      Object.assign(new Event(down ? "keydown" : "keyup", { cancelable: true }), { code, repeat }),
    );
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) {
      if (!city.step(1 / 120)) throw Error("Unexpected lease hold");
      city.advanceAnimation(1 / 120);
      if (i % 4 === 0) {
        car.sample(physics.sample());
        city.draw([0, 0]);
      }
    }
  };
  try {
    expect(city.prompt()).toBe("F · Enter car");
    key("KeyW");
    key("Space");
    advance(45);
    expect(city.footing).toBe("air");
    expect(city.prompt()).toBeUndefined();
    key("KeyF");
    expect(city.mode).toBe("walking");
    advance(62);
    key("KeyW", false);
    expect(city.footing).toBe("raised");
    expect(city.position().y).toBeCloseTo(rig.height);
    key("Space", true, true);
    advance(60);
    expect(city.footing).toBe("raised");
    key("KeyF");
    expect(city.mode).toBe("walking");
    key("Space", false);
    key("KeyR");
    expect(city.position()).toMatchObject(group.walker);
    // Actual native solver drives the yaw and the short capture keeps playing
    // after the initial permitted diagonal step. S+D here turns left in world
    // space because the pedestrian already faces the reverse command.
    key("KeyS");
    key("ShiftLeft");
    advance(112);
    expect(city.motion).toBe("run");
    key("KeyD");
    advance(5);
    expect(city.motion).toBe("run-left");
    advance(32);
    expect(city.motion).toBe("run-left");
    key("KeyD", false);
    key("ShiftLeft", false);
    key("KeyS", false);
    key("KeyR");
    // Walk into the actual door and board without any repositioning.
    key("KeyW");
    advance(75);
    key("KeyW", false);
    expect(city.prompt()).toBe("F · Enter car");
    expect(key("KeyF")).toBe(false);
    expect(city.mode).toBe("entering");
    advance(126);
    expect(city.door).toBeGreaterThan(0.5);
    advance(340);
    expect(city.mode).toBe("driving");
    expect(city.occupancy).toBe(1);
    expect(city.prompt()).toBe("F · Exit car");
    key("Space");
    advance(15);
    expect(pedals.read().handbrake).toBe(true);
    key("Space", false);
    key("KeyF");
    expect(city.mode).toBe("exiting");
    advance(480);
    expect(city.footing).toBe("ground");
    expect(city.prompt()).toBe("F · Enter car");
    expect(city.occupancy).toBe(0);
    expect(city.door).toBe(0);

    // Repeat from the opposite mirror, against a pavement lip, without
    // changing the installed wheel or pretending a passenger door is a seat.
    city.reset();
    city.dispose();
    const hinge = vehicle.model.mechanisms?.controls
      .find((c) => c.id === vehicle.boardingDoor)
      ?.outputs.find((o) => o.kind === "hinge");
    if (!hinge) throw Error("Missing door");
    const sign = Math.sign(hinge.pivot[0]);
    const c = Math.cos(spawn.yaw),
      s = Math.sin(spawn.yaw);
    const cross = (x: number, z: number) => sign * ((x - spawn.x) * c - (z - spawn.z) * s);
    const xSide = -sign * (rig.halfWidth + 0.36),
      zSide = hinge.pivot[2] - 0.08;
    const pavement: DriveGround = {
      sample(x, z) {
        const raised = cross(x, z) < -rig.halfWidth - 0.34;
        return { x, z, y: raised ? 0.16 : 0, nx: 0, ny: 1, nz: 0, kind: raised ? "walk" : "road" };
      },
      nearby() {},
    };
    const mirror = {
      x: spawn.x + xSide * c + zSide * s,
      z: spawn.z + zSide * c - xSide * s,
      y: 0.16,
      yaw: spawn.yaw + sign * 1.38,
    };
    city = streetPlay(
      scene,
      camera,
      pavement,
      [{ physics, spawn, vehicle, body, car, eyes }],
      mirror,
      pedals,
      () => {},
      imported,
    );
    const cameraObstacles = () => {
      const ids: string[] = [];
      city.presentation().nearby(spawn.x, spawn.z, 3, (block) => {
        ids.push(block.id);
      });
      return ids;
    };
    expect(cameraObstacles()).toEqual(["city-parked-0"]);
    expect(city.prompt()).toBe("F · Walk around and enter");
    key("KeyF");
    key("KeyF", false);
    expect(city.prompt()).toBe("F · Cancel approach");
    advance(5);
    key("KeyF");
    key("KeyF", false);
    const stopped = city.position();
    advance(12);
    expect(city.position().x).toBeCloseTo(stopped.x);
    expect(city.position().z).toBeCloseTo(stopped.z);
    expect(city.mode).toBe("walking");
    key("KeyF");
    key("KeyF", false);
    for (let i = 0; i < 450 && city.mode === "walking"; i++) {
      const before = city.position();
      advance(1);
      const p = city.position();
      // No straight line through the body; no instantaneous jump to the driver's side.
      expect(Math.hypot(p.x - before.x, p.z - before.z)).toBeLessThan(0.046);
      const z = (p.x - spawn.x) * s + (p.z - spawn.z) * c;
      expect(
        Math.max(Math.abs(cross(p.x, p.z)) - rig.halfWidth, Math.abs(z) - rig.halfLength),
      ).toBeGreaterThan(0.3);
    }
    expect(city.mode).toBe("entering");
    const atDoor = city.position();
    expect(cross(atDoor.x, atDoor.z)).toBeGreaterThan(rig.halfWidth);
    advance(440);
    expect(city.mode).toBe("driving");
    expect(cameraObstacles()).toEqual([]);
    expect(city.occupancy).toBe(1);
  } finally {
    detach();
    vi.unstubAllGlobals();
    city.dispose();
    car.dispose();
    scene.dispose();
    engine.dispose();
    physics.dispose();
  }
}, 20000);
