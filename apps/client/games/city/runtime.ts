import { easeUnit, JumpTrack, sprintBlend } from "./locomotion";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import type { Scene } from "@babylonjs/core/scene";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { MotionVec } from "@scenurgy/asset-sdk";
import type { Vec2 } from "@scenurgy/contracts";
import { DriveCamera, observedSight } from "../drive/camera";
import type { DriveGround, GroundBlock } from "../drive/contact";
import type { Pedals } from "../drive/controls";
import type { mountDriveVehicle } from "../drive/mount";
import type { DrivePhysics } from "../drive/physics";
import type { DrivePose, DriveSpawn } from "../drive/physics-contract";
import { isDriverSeat, type DriveVehicle } from "../drive/vehicle";
import { cityAvatar } from "./avatar";
import { compileBoarding } from "./boarding";
import { importedTurn, type CityImportedMotion } from "./imported";
import {
  offset,
  practiceSites,
  pulseContact,
  PulseTool,
  type PulseAction,
  type PulseSight,
  type ToolPhase,
} from "./pulse";
import { pulseView } from "./pulse-view";
import { distance, frontDoor, planApproach, type Approach } from "./door";
import { footSpeed, parkedBlock, walkingDecks, standAt, stepWalk, type WalkPose } from "./walk";

export type CityMode = "walking" | "entering" | "driving" | "exiting";
export interface CityArcadeHud {
  readonly phase: ToolPhase;
  readonly cells: number;
  readonly shots: number;
  readonly hits: number;
  readonly targets: number;
  readonly beacon?: "left" | "right" | "ahead" | "behind";
  readonly last: "ready" | "pulse" | "beacon" | "overloaded" | "blocked";
}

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
  imported: CityImportedMotion,
) {
  const seats = fleet.map(({ vehicle }) => {
    const entry = vehicle.crew.find(({ seat }) => isDriverSeat(seat));
    const door = vehicle.model.mechanisms?.controls.find(({ id }) => id === vehicle.boardingDoor);
    const hinge = door?.outputs.find((op) => op.kind === "hinge");
    if (!entry || !door || !hinge || hinge.kind !== "hinge") throw Error("Missing city entry port");
    const side = Math.sign(hinge.pivot[0]);
    if (!side || side * entry.seat.support[0] <= 0) throw Error("Door opposite driver seat");
    const closure = vehicle.rig.deformation?.closures?.find(({ parts }) =>
      parts.some((part) => part === door.id || part.startsWith(door.id + ".")),
    );
    const seatZ = entry.seat.support[2];
    const centre = closure?.centre[2] ?? seatZ;
    const half = closure?.half[2] ?? 0;
    const latchZ = closure?.latch[2] ?? seatZ - 0.25;
    return {
      ...entry,
      hinge,
      side,
      sillX: hinge.pivot[0],
      rear: Math.min(centre - half, hinge.pivot[2], latchZ),
      front: Math.max(centre + half, hinge.pivot[2], latchZ),
      readyZ: Math.min(seatZ - 0.16, latchZ - 0.13),
      latch: closure?.latch,
    };
  });
  const pilot = seats[0]?.actor;
  if (!pilot) throw Error("No city driver");

  const avatar = cityAvatar(scene, pilot);
  const walkEye = new DriveCamera(camera, footBody);
  for (const { car } of fleet) car.driverVisible(false);
  let walker = start;
  let facing = start.yaw;
  let presented = start.yaw;
  let turn: { left: boolean; at: number } | undefined;
  let speed = 0;
  let stridePhase = 0;
  let sprint = 0;
  const jumping = new JumpTrack();
  let seconds = 0;
  let active = 0;
  let mode: CityMode = "walking";
  let transition: Transition | undefined;
  let approach: Approach | undefined;
  let motion = imported.sample({ phase: 0, speed: 0, time: 0 });
  const motionFor = (pace: number) =>
    imported.sample({
      phase: stridePhase,
      speed: pace,
      time: seconds,
      ...(walker.elevated && { air: walker.elevated }),
      ...(jumping.cue && { jump: jumping.cue }),
      ...(turn && { turn }),
    });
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
  const sites = practiceSites(ground, start, blocks);
  const integrity = new Map(sites.map((site) => [site.id, 2]));
  const effects = pulseView(scene, sites);
  effects.reset();
  const gadget = new PulseTool();
  let visibleOrigin: Vec2 = [0, 0],
    shots = 0,
    hits = 0;
  let last: CityArcadeHud["last"] = "ready";
  let lastImpact:
    | {
        readonly sight: string;
        readonly contact: string;
        readonly intent: PulseSight;
        readonly from: MotionVec;
        readonly to: MotionVec;
      }
    | undefined;
  const alive = () => sites.filter(({ id }) => (integrity.get(id) ?? 0) > 0);
  const reframe = () => walkEye.arcadeSight(gadget.status().phase !== "away");

  function arcadeInput(action: PulseAction) {
    if (mode !== "walking" || approach || walker.elevated?.vy !== undefined || jumping.preparing)
      return false;
    const ok = gadget.input(
      action,
      action === "pulse" ? observedSight(camera, visibleOrigin) : undefined,
    );
    if (ok) reframe();
    return ok;
  }

  function emit(intent: PulseSight) {
    const cue = gadget.status();
    const extension = imported.arcade(motion.pose, cue.phase, cue.time);
    const tip = imported.tip(extension.pose);
    if (!tip) return;
    const sin = Math.sin(presented),
      cos = Math.cos(presented);
    const from: MotionVec = [
      walker.x + tip[0] * cos + tip[2] * sin,
      walker.y + tip[1],
      walker.z - tip[0] * sin + tip[2] * cos,
    ];
    const [x, y, z, dx, dy, dz] = intent;
    const eye: MotionVec = [x, y, z];
    const direction: MotionVec = [dx, dy, dz];
    const targets = alive();
    const sight = pulseContact(cityGround, eye, offset(eye, direction, 24), targets);
    const contact = pulseContact(cityGround, from, sight.at, targets);
    // A neon surface selected by the camera lies exactly on the endpoint
    // of the palm segment. A closer blocker still wins before that endpoint.
    const id =
      contact.id ??
      (Math.hypot(
        contact.at[0] - sight.at[0],
        contact.at[1] - sight.at[1],
        contact.at[2] - sight.at[2],
      ) < 0.007
        ? sight.id
        : undefined);
    const hp = id ? integrity.get(id) : undefined;
    lastImpact = {
      sight: sight.id ?? "",
      contact: contact.id ?? "",
      intent,
      from,
      to: contact.at,
    };
    shots++;
    last = contact.id || (sight.id && !hp) ? "blocked" : "pulse";
    if (id && hp && hp > 0) {
      const remaining = hp - 1;
      integrity.set(id, remaining);
      hits++;
      last = remaining ? "beacon" : "overloaded";
    }
    effects.emit(from, contact.at, seconds);
  }

  // Share traffic solids with the camera. On foot the last selected car is
  // just another obstacle; only the moving chassis excludes its own body.
  const cityGround: DriveGround = {
    ...(ground.covers && { covers: ground.covers.bind(ground) }),
    sample: ground.sample.bind(ground),
    nearby(x, z, radius, visit) {
      ground.nearby(x, z, radius, visit);
      for (let i = 0; i < blocks.length; i++) {
        if (mode === "driving" && i === active) continue;
        const block = blocks[i]!;
        if (
          Math.hypot(x - block.x, z - block.z) <=
          radius + Math.hypot(block.halfWidth, block.halfLength)
        )
          visit(block);
      }
    },
  };

  function candidate() {
    if (walker.elevated) return;
    let nearest: { index: number; passenger: boolean } | undefined,
      best = Infinity;
    for (let i = 0; i < fleet.length; i++) {
      const installed = fleet[i]!;
      const here = installed.physics.sample();
      if (
        Math.hypot(walker.x - here.x, walker.z - here.z) >
        Math.hypot(installed.vehicle.rig.halfWidth, installed.vehicle.rig.halfLength) + 1.6
      )
        continue;
      const door = seats[i];
      if (!door) continue;
      const hit = frontDoor(local(walker, here), door);
      if (hit && hit.reach < best) {
        nearest = { index: i, passenger: hit.passenger };
        best = hit.reach;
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
    const z = door.readyZ;
    const p = global([out, 0, z], car, yaw);
    return standAt(ground, p, remaining);
  }

  function interact(): boolean {
    if (transition || (mode === "walking" && (walker.elevated || jumping.preparing))) return false;
    if (approach) {
      approach = undefined;
      notify("");
      return true;
    }
    if (mode === "driving") return transfer(active, false);
    const nearby = candidate();
    if (!nearby) {
      notify("Stand next to either front door.");
      return false;
    }
    const { index, passenger } = nearby;
    const car = blocks[index],
      door = seats[index];
    if (!car || !door) return false;
    const points = planApproach(ground, walker, car, door, passenger, solids);
    if (!points) {
      notify(
        passenger
          ? "Passenger side. Both ways round are blocked. Try the opposite front door."
          : "The approach to the driver's door is blocked. Move closer to the handle.",
      );
      return false;
    }
    if (!points.length) return transfer(index, true);
    gadget.stow();
    reframe();
    approach = { index, points, at: 0 };
    pedals.clear();
    jumping.reset();
    sprint = 0;
    notify("");
    return true;
  }

  function transfer(index: number, entering: boolean) {
    const chosen = fleet[index];
    const door = seats[index];
    if (!chosen || !door) return false;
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
        ? {
            pivot: door.hinge.pivot,
            latch: door.latch,
            radians: door.hinge.radians,
          }
        : undefined,
      entering ? motion.pose : motionFor(0).pose,
    );
    chosen.physics.park();
    park(index, pose, chosen.vehicle.rig);
    chosen.eyes.chase();
    chosen.car.cockpit(false);
    chosen.car.driverVisible(false);
    transition = { index, entering, finish: place, clip, elapsed: 0 };
    mode = entering ? "entering" : "exiting";
    gadget.stow();
    reframe();
    if (!entering) {
      walker = place;
      facing = pose.yaw;
      walkEye.chase();
    }
    pedals.clear();
    jumping.reset();
    sprint = 0;
    turn = undefined;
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
      presented = walker.yaw;
      motion = motionFor(0);
      speed = 0;
      mode = "walking";
      walkEye.chase();
    }
    transition = undefined;
    pedals.clear();
  }

  function step(dt: number) {
    if (transition) return true;
    if (mode === "driving") {
      const car = fleet[active];
      if (!car) throw Error("Missing active vehicle");
      return car.physics.step(dt, pedals.read(), cityGround);
    }
    const input = pedals.read();
    const jumpButton = pedals.consumeJump();
    // Remain a normal pedestrian throughout the detour. Movement, a jump or
    // another F cancels it; the door animation begins only at the actual seat.
    if (input.throttle || input.steering || jumpButton || input.brake) approach = undefined;
    const target = approach?.points[approach.at];
    sprint = sprintBlend(sprint, !!target || pedals.sprinting, dt);
    const pace = footSpeed.walk + (footSpeed.run - footSpeed.walk) * easeUnit(sprint);
    const launch = jumping.step(
      jumpButton,
      walker.elevated?.vy !== undefined,
      Math.hypot(input.steering, input.throttle),
      dt,
    );
    const drive = target
      ? {
          yaw: Math.atan2(target.x - walker.x, target.z - walker.z),
          forward: Math.min(1, distance(walker, target) / (pace * dt)),
          right: 0,
          running: true,
          pace,
        }
      : {
          right: input.steering,
          forward: input.throttle,
          running: pedals.sprinting,
          jump: launch,
          pace,
          yaw: walkEye.heading(facing),
        };
    const next = stepWalk(ground, walker, drive, dt, solids);
    // Integrate only actual distance in this tick's gait. Retiming all past
    // metres at sprint cadence would teleport the supporting foot on Shift.
    const travel = Math.hypot(next.x - walker.x, next.z - walker.z);
    stridePhase = (stridePhase + travel / imported.stride(next.speed)) % 1;
    if (turn) {
      turn.at += dt;
      if (turn.at >= 0.56 || next.elevated?.vy !== undefined) turn = undefined;
    }
    const lookHeading =
      gadget.status().phase !== "away" && !approach ? walkEye.heading(facing) : next.yaw;
    const angle = lookHeading - presented;
    const turnAngle = Math.atan2(Math.sin(angle), Math.cos(angle));
    if (!turn && gadget.status().phase === "away" && next.elevated?.vy === undefined)
      turn = importedTurn(drive, walker.yaw, travel);
    presented += Math.max(-dt * 7, Math.min(dt * 7, turnAngle));
    seconds += dt;
    speed = next.speed;
    walker = next;
    jumping.landed(walker.elevated?.vy !== undefined);
    motion = motionFor(speed);
    if (walker.elevated?.vy !== undefined && gadget.status().phase === "pulse") gadget.cancel();
    else if (gadget.step(dt)) {
      const intent = gadget.takeSight();
      if (intent) emit(intent);
    }
    reframe();
    if (approach && target) {
      if (next.blocked || next.elevated) {
        approach = undefined;
        notify("The route to the driver's door is no longer clear.");
      } else if (distance(next, target) <= 0.001 && ++approach.at === approach.points.length) {
        const index = approach.index;
        approach = undefined;
        transfer(index, true);
      }
    }
    // A wall can stop horizontal travel, not gravity. Reserve a clock hold
    // for missing world support, never the side of the car being jumped on.
    return !next.waiting;
  }

  function draw(origin: Vec2) {
    visibleOrigin = origin;
    effects.draw(origin, seconds, integrity);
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
      avatar.prop(false);
      avatar.solve(frame.pose);
      return;
    }
    avatar.root.parent = null;
    avatar.root.position.set(walker.x - origin[0], walker.y, walker.z - origin[1]);
    avatar.root.rotation.y = presented;
    avatar.root.scaling.setAll(1);
    const tool = gadget.status();
    const extension = imported.arcade(motion.pose, tool.phase, tool.time);
    avatar.prop(extension.visible, extension.glow);
    avatar.solve(extension.pose);
  }

  return {
    arcadeInput,
    practiceSight() {
      const sight = observedSight(camera, visibleOrigin);
      const [x, y, z, dx, dy, dz] = sight,
        to: MotionVec = [dx, dy, dz];
      const from: MotionVec = [x, y, z];
      const focus = pulseContact(cityGround, from, offset(from, to, 24), alive());
      return { sight, focus: focus.id ?? "", lastImpact };
    },
    practiceTarget() {
      const b = alive()[0];
      return b ? ([b.x, b.yMin + 1.18, b.z] as const) : undefined;
    },
    cancelArcade() {
      gadget.cancel();
      reframe();
    },
    arcadeHud(sight?: ReturnType<typeof observedSight>): CityArcadeHud {
      const { phase, cells } = gadget.status();
      const target = alive()[0];
      let beacon: CityArcadeHud["beacon"];
      if (sight && target) {
        const [x, , z, dx, , dz] = sight;
        const bearing = Math.atan2(target.x - x, target.z - z) - Math.atan2(dx, dz);
        const angle = Math.atan2(Math.sin(bearing), Math.cos(bearing));
        beacon =
          Math.abs(angle) > 2.1
            ? "behind"
            : Math.abs(angle) < 0.2
              ? "ahead"
              : angle > 0
                ? "left"
                : "right";
      }
      return {
        phase,
        cells,
        shots,
        hits,
        targets: alive().length,
        last,
        ...(beacon && { beacon }),
      };
    },
    get active() {
      return active;
    },
    get motion() {
      return mode === "walking" ? motion.id : mode;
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
      return mode === "walking" ? (approach?.index ?? candidate()?.index) : undefined;
    },
    get door() {
      if (!transition) return 0;
      const u = Math.max(0, Math.min(1, transition.elapsed / transition.clip.duration));
      return transition.clip.sample(transition.entering ? u : 1 - u).door;
    },
    eye: () => (mode === "driving" ? fleet[active]!.eyes : walkEye),
    presentation: () => cityGround,
    prompt() {
      if (transition) return undefined;
      if (mode === "driving") {
        const car = fleet[active];
        return car && Math.abs(car.physics.sample().speed) <= 0.5 ? "F · Exit car" : undefined;
      }
      if (approach) return "F · Cancel approach";
      const nearby = candidate();
      if (nearby) return nearby.passenger ? "F · Walk around and enter" : "F · Enter car";
      return undefined;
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
      approach = undefined;
      active = 0;
      walker = start;
      facing = start.yaw;
      presented = start.yaw;
      turn = undefined;
      speed = stridePhase = seconds = sprint = 0;
      jumping.reset();
      gadget.reset();
      effects.reset();
      shots = hits = 0;
      last = "ready";
      lastImpact = undefined;
      for (const site of sites) integrity.set(site.id, 2);
      motion = motionFor(0);
      walkEye.chase();
      pedals.clear();
    },
    dispose() {
      effects.dispose();
      avatar.dispose();
    },
  };
}
