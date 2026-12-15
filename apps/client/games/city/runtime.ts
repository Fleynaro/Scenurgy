import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { Scene } from "@babylonjs/core/scene";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { MotionVec } from "@scenurgy/asset-sdk";
import type { Vec2 } from "@scenurgy/contracts";
import { DriveCamera } from "../drive/camera";
import type { DriveGround, GroundBlock } from "../drive/contact";
import type { Pedals } from "../drive/controls";
import type { mountDriveVehicle } from "../drive/mount";
import type { DrivePhysics } from "../drive/physics";
import type { DrivePose, DriveSpawn } from "../drive/physics-contract";
import { isDriverSeat, type DriveVehicle } from "../drive/vehicle";
import { cityAvatar } from "./avatar";
import { compileBoarding, compilePedestrian } from "./boarding";
import { parkedBlock, walkingDecks, standAt, stepWalk, type WalkPose } from "./walk";

export type CityMode = "walking" | "entering" | "driving" | "exiting";

export interface FleetCar {
  readonly vehicle: DriveVehicle;
  readonly physics: DrivePhysics;
  readonly spawn: DriveSpawn;
}

export interface MountedDrive extends FleetCar {
  readonly body: TransformNode;
  readonly car: ReturnType<typeof mountDriveVehicle>;
  readonly eyes: DriveCamera;
}

const footBody = { height: 1.74, halfWidth: 0.28, halfLength: 0.28 };
const footPose = (position: WalkPose, speed: number): DrivePose => ({
  ...position,
  speed,
  pitch: 0,
  roll: 0,
  distanceMetres: 0,
  steering: 0,
  compressionMetres: {},
});

function local(point: WalkPose, car: DrivePose): MotionVec {
  const q = Quaternion.RotationYawPitchRoll(car.yaw, car.pitch, car.roll).conjugateInPlace();
  const v = new Vector3(point.x - car.x, point.y - car.y, point.z - car.z);
  v.applyRotationQuaternionToRef(q, v);
  return [v.x, v.y, v.z];
}
function global(point: MotionVec, car: DrivePose, yaw: number): WalkPose {
  const q = Quaternion.RotationYawPitchRoll(car.yaw, car.pitch, car.roll);
  const v = Vector3.FromArray(point);
  v.applyRotationQuaternionToRef(q, v);
  return { x: car.x + v.x, y: car.y + v.y, z: car.z + v.z, yaw };
}

type Transition = {
  readonly index: number;
  readonly entering: boolean;
  readonly finish: WalkPose;
  readonly clip: ReturnType<typeof compileBoarding>;
  elapsed: number;
};

/** Owns only player/seat state. The world lease, clock, damage implementation
 * and rendering loop are the same Test drive session. No world spawner. */
export function streetPlay(
  scene: Scene,
  camera: TargetCamera,
  ground: DriveGround,
  fleet: readonly MountedDrive[],
  start: WalkPose,
  pedals: Pedals,
  notify: (text: string) => void,
) {
  const seats = fleet.map(({ vehicle }) => {
    const entry = vehicle.crew.find(({ seat }) => isDriverSeat(seat));
    const door = vehicle.model.mechanisms?.controls.find(({ id }) => id === vehicle.boardingDoor);
    const hinge = door?.outputs.find((op) => op.kind === "hinge");
    if (!entry || !door || !hinge || hinge.kind !== "hinge") throw Error("Missing city entry port");
    const side = entry.seat.support[0] < 0 ? -1 : 1;
    const closure = vehicle.rig.deformation?.closures?.find(({ parts }) =>
      parts.some((part) => part === door.id || part.startsWith(door.id + ".")),
    );
    return {
      ...entry,
      hinge,
      side,
      sillX: hinge.pivot[0],
      doorZ: closure?.centre[2] ?? entry.seat.support[2],
      halfDoor: closure?.half[2] ?? 0,
      latch: closure?.latch,
    };
  });
  const pilot = seats[0]?.actor;
  if (!pilot) throw Error("No city driver");
  const pedestrian = compilePedestrian(pilot.rig);
  const avatar = cityAvatar(scene, pilot);
  const walkEye = new DriveCamera(camera, footBody);
  for (const { car } of fleet) car.driverVisible(false);
  let walker = start;
  let facing = start.yaw;
  let speed = 0;
  let stridePhase = 0;
  let seconds = 0;
  let active = 0;
  let mode: CityMode = "walking";
  let transition: Transition | undefined;
  // Derive immutable walking contacts only when a parked pose changes.
  // The unchanged outer collision box is still what another car hits.
  const blocks: GroundBlock[] = [];
  const steps: GroundBlock[][] = [];
  let solids: GroundBlock[] = [];
  function park(index: number, pose: WalkPose, rig: DriveVehicle["rig"]) {
    const block = parkedBlock(`city-parked-${String(index)}`, pose, rig);
    blocks[index] = block;
    steps[index] = walkingDecks(block, rig);
    solids = steps.flat();
  }
  for (const [i, { physics, vehicle }] of fleet.entries()) park(i, physics.sample(), vehicle.rig);

  const otherCars: DriveGround = {
    ...(ground.covers && { covers: ground.covers.bind(ground) }),
    sample: ground.sample.bind(ground),
    nearby(x, z, radius, visit) {
      ground.nearby(x, z, radius, visit);
      for (let i = 0; i < blocks.length; i++) {
        if (i === active) continue;
        const block = blocks[i]!;
        if (
          Math.hypot(x - block.x, z - block.z) <=
          radius + Math.hypot(block.halfWidth, block.halfLength)
        )
          visit(block);
      }
    },
  };

  function candidate(): number | undefined {
    if (walker.elevated) return;
    let nearest: number | undefined,
      best = Infinity;
    for (let i = 0; i < fleet.length; i++) {
      const installed = fleet[i]!;
      const here = installed.physics.sample();
      if (
        Math.hypot(walker.x - here.x, walker.z - here.z) >
        Math.hypot(installed.vehicle.rig.halfWidth, installed.vehicle.rig.halfLength) + 1.6
      )
        continue;
      const door = seats[i]!;
      const [x, y, z] = local(walker, here);
      // Use the whole installed driver's leaf, including the latch, not a
      // point in the middle of an arbitrarily long door.
      const reach = Math.hypot(
        x - door.sillX,
        Math.max(0, Math.abs(z - door.doorZ) - door.halfDoor),
      );
      // Never drag a person across the hood or through the other side.
      if (door.side * (x - door.sillX) < -0.1 || Math.abs(y) > 0.64 || reach > 1.48) continue;
      if (reach < best) {
        nearest = i;
        best = reach;
      }
    }
    return nearest;
  }

  function destination(i: number): WalkPose | undefined {
    const { physics, vehicle } = fleet[i]!;
    const car = physics.sample();
    const door = seats[i]!;
    const out = door.side * (vehicle.rig.halfWidth + 0.78);
    const yaw = car.yaw + (door.side * Math.PI) / 2;
    const remaining = blocks.filter((_, at) => at !== i);
    const z = Math.min(door.seat.support[2] - 0.16, (door.latch?.[2] ?? door.doorZ) - 0.13);
    const p = global([out, 0, z], car, yaw);
    return standAt(ground, p, remaining);
  }

  function interact(): boolean {
    if (transition || (mode === "walking" && walker.elevated)) return false;
    const entering = mode === "walking";
    const index = entering ? candidate() : active;
    if (index === undefined) {
      notify("Walk up to the driver-side door.");
      return false;
    }
    const chosen = fleet[index]!;
    const door = seats[index]!;
    const pose = chosen.physics.sample();
    if (
      !entering &&
      (Math.abs(pose.speed) > 0.5 || Math.abs(pose.roll) > 0.25 || Math.abs(pose.pitch) > 0.25)
    ) {
      notify("Stop on level ground before getting out.");
      return false;
    }
    const place = entering ? walker : destination(index);
    if (!place) {
      notify("The driver-side exit is blocked.");
      return false;
    }
    const clip = compileBoarding(
      door.actor.rig,
      door.actor.crown,
      door.seat,
      local(place, pose),
      place.yaw - pose.yaw,
      door.sillX,
      pose.steering,
      door.latch
        ? { pivot: door.hinge.pivot, latch: door.latch, radians: door.hinge.radians }
        : undefined,
      pedestrian.atPhase(stridePhase, entering ? speed : 0, seconds),
    );
    chosen.physics.park();
    park(index, pose, chosen.vehicle.rig);
    chosen.eyes.chase();
    chosen.car.cockpit(false);
    chosen.car.driverVisible(false);
    transition = { index, entering, finish: place, clip, elapsed: 0 };
    mode = entering ? "entering" : "exiting";
    if (!entering) {
      walker = place;
      facing = pose.yaw;
      walkEye.chase();
    }
    pedals.clear();
    notify("");
    return true;
  }

  /** The accepted boarding clip is kinematic: slow presentation must not
   * stretch its timing to the fixed solver's deliberately bounded catch-up. */
  function advanceAnimation(elapsed: number) {
    const movement = transition;
    if (!movement) return;
    movement.elapsed += Math.min(0.25, elapsed);
    if (movement.elapsed < movement.clip.duration) return;
    const choice = fleet[movement.index]!;
    choice.car.setDoor(0);
    if (movement.entering) {
      active = movement.index;
      mode = "driving";
      choice.eyes.chase();
      choice.car.driverVisible(true);
    } else {
      walker = movement.finish;
      facing = walker.yaw;
      speed = 0;
      mode = "walking";
      walkEye.chase();
    }
    transition = undefined;
    pedals.clear();
  }

  function step(dt: number) {
    if (transition) return true;
    if (mode === "driving") return fleet[active]!.physics.step(dt, pedals.read(), otherCars);
    const input = pedals.read();
    const next = stepWalk(
      ground,
      walker,
      {
        right: input.steering,
        forward: input.throttle,
        running: pedals.sprinting,
        jump: pedals.consumeJump(),
        yaw: walkEye.heading(facing),
      },
      dt,
      solids,
    );
    // Integrate only actual distance in this tick's gait. Retiming all past
    // metres at sprint cadence would teleport the supporting foot on Shift.
    const travel = Math.hypot(next.x - walker.x, next.z - walker.z);
    stridePhase = (stridePhase + travel / pedestrian.stride(next.speed)) % 1;
    seconds += dt;
    speed = next.speed;
    walker = next;
    // A wall can stop horizontal travel, not gravity. Reserve a clock hold
    // for missing world support, never the side of the car being jumped on.
    return !next.waiting;
  }

  function draw(origin: Vec2) {
    avatar.root.setEnabled(mode !== "driving");
    if (mode === "driving") return;
    if (transition) {
      const { index, clip, elapsed, entering } = transition;
      const u = Math.max(0, Math.min(1, elapsed / clip.duration));
      const frame = clip.sample(entering ? u : 1 - u);
      const car = fleet[index]!;
      car.car.setDoor(frame.door);
      avatar.root.parent = car.body;
      avatar.root.position.set(...frame.origin);
      avatar.root.rotation.y = frame.yaw;
      avatar.root.scaling.setAll(frame.size);
      avatar.solve(frame.pose);
      return;
    }
    avatar.root.parent = null;
    avatar.root.position.set(walker.x - origin[0], walker.y, walker.z - origin[1]);
    avatar.root.rotation.y = walker.yaw;
    avatar.root.scaling.setAll(1);
    avatar.solve(pedestrian.atPhase(stridePhase, speed, seconds, walker.elevated));
  }

  return {
    get active() {
      return active;
    },
    get mode() {
      return mode;
    },
    get footing() {
      if (mode !== "walking") return "vehicle";
      return !walker.elevated ? "ground" : walker.elevated.vy === undefined ? "raised" : "air";
    },
    get occupancy() {
      return mode === "driving" ? 1 : 0;
    },
    get nearDoor() {
      return mode === "walking" ? candidate() : undefined;
    },
    get door() {
      if (!transition) return 0;
      const u = Math.max(0, Math.min(1, transition.elapsed / transition.clip.duration));
      return transition.clip.sample(transition.entering ? u : 1 - u).door;
    },
    eye: () => (mode === "driving" ? fleet[active]!.eyes : walkEye),
    presentation: () => (mode === "driving" ? otherCars : ground),
    prompt() {
      if (transition) return undefined;
      if (mode === "driving") {
        const car = fleet[active];
        return car && Math.abs(car.physics.sample().speed) <= 0.5 ? "F · Exit car" : undefined;
      }
      return candidate() === undefined ? undefined : "F · Enter car";
    },
    position() {
      if (mode === "driving") return fleet[active]!.physics.sample();
      if (transition) return footPose(transition.finish, 0);
      return footPose(walker, speed);
    },
    viewPose(pose: DrivePose) {
      return mode === "driving" ? pose : { ...pose, yaw: facing, speed: 0 };
    },
    step,
    advanceAnimation,
    draw,
    interact,
    reset() {
      for (const [i, { physics, car, spawn, vehicle }] of fleet.entries()) {
        physics.reset(spawn);
        park(i, spawn, vehicle.rig);
        car.setDoor(0);
        car.cockpit(false);
        car.driverVisible(false);
        car.repair();
      }
      mode = "walking";
      transition = undefined;
      active = 0;
      walker = start;
      facing = start.yaw;
      speed = stridePhase = seconds = 0;
      walkEye.chase();
      pedals.clear();
    },
    dispose: () => avatar.dispose(),
  };
}
