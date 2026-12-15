import { beforeAll, expect, it } from "vitest";
import {
  rotateVector,
  type AssetRig,
  type MotionQuat as Q,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, linkHuman, palette, parameters } from "@scenurgy/characters-pack";
import {
  compileSeatedContact,
  euler,
  multiply,
  type SeatedContact,
} from "@scenurgy/animations-pack/kinematics";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { buildDriveVehicle } from "../../../apps/client/games/drive/vehicle";
// eslint-disable-next-line no-restricted-imports -- Prove the internal two-link solution directly without making the solver public.
import { compileGrip } from "../../../asset-packs/animations/kinematics/grip";

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a: V, b: V): V => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const scale = (a: V, t: number): V => [a[0] * t, a[1] * t, a[2] * t];
const unit = (a: V) => scale(a, 1 / Math.hypot(...a));
const angle = (a: V, b: V) =>
  Math.acos(
    Math.min(
      1,
      Math.max(
        -1,
        (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)),
      ),
    ),
  );
type Actor = { rig: AssetRig; crown: number };
let cabin: SeatedContact, driver: Actor;
beforeAll(async () => {
  const values = gallery
    .find((c) => c.id === "modern-car")
    ?.presets.find((g) => g.values.body === "sedan")?.values;
  if (!values) throw Error("Missing showroom sedan");
  const car = await buildDriveVehicle(values, "standard", 0);
  const pilot = car.crew.find((c) => c.seat.steering);
  if (!pilot) throw Error("Missing wheel");
  cabin = pilot.seat;
  driver = pilot.actor;
});

/** Independently reconstruct arm bends from palette rotations, not solver diagnostics. */
function audit(actor: Actor, installed = cabin) {
  const joints = actor.rig.joints;
  const member = (id: string) => {
    const index = joints.findIndex((j) => j.id === id);
    const at = joints[index]?.at;
    if (!at) throw Error("Missing link " + id);
    return { index, at };
  };
  const wheel = installed.steering;
  if (!wheel) throw Error("Missing column");
  const plane: V = [0, -wheel.up[2], wheel.up[1]];
  const seated = compileSeatedContact(actor.rig, actor.crown, installed);
  for (const side of ["left", "right"]) {
    const clavicle = member(side + "Shoulder"),
      arm = member(side + "UpperArm"),
      forearm = member(side + "Forearm"),
      wrist = member(side + "Hand"),
      middle = member(side + "Middle1"),
      leaf = member(side + "ForearmRoll");
    const upper = sub(forearm.at, arm.at),
      lower = sub(wrist.at, forearm.at);
    // Transport the row to the shaft using Rodrigues' formula, independently
    // of the production quaternion construction. This catches swapped axes.
    const shaft = unit(lower),
      palm = unit(sub(middle.at, wrist.at));
    const row = sub(member(side + "Index1").at, member(side + "Little1").at);
    const v = cross(palm, shaft),
      vr = cross(v, row);
    const aligned = add(add(row, vr), scale(cross(v, vr), 1 / (1 + dot(palm, shaft))));
    const width = unit(sub(aligned, scale(shaft, dot(aligned, shaft))));
    const normal = cross(shaft, width);
    let flexion = 0,
      deviation = 0,
      registration = 0;
    let armPeak = 0,
      minimum = Infinity,
      maximum = 0,
      wristPeak = 0,
      axial = 0;
    let grips = 0,
      misses = 0,
      releases = 0,
      splitError = 0;
    for (let k = -80; k <= 80; k++) {
      const frame = seated.sample(k / 80);
      const rotation = (i: number): Q => {
        const q = frame.rotations[i];
        if (!q || !q.every(Number.isFinite)) throw Error("Invalid joint");
        return q;
      };
      const direction = rotateVector(
        upper,
        multiply(rotation(clavicle.index), rotation(arm.index)),
      );
      armPeak = Math.max(armPeak, angle([0, -1, 0], direction));
      const elbow = angle(upper, rotateVector(lower, rotation(forearm.index)));
      minimum = Math.min(minimum, elbow);
      maximum = Math.max(maximum, elbow);
      wristPeak = Math.max(
        wristPeak,
        angle(lower, rotateVector(sub(middle.at, wrist.at), rotation(wrist.index))),
      );
      const facing = rotateVector(palm, rotation(wrist.index));
      flexion = Math.max(flexion, Math.asin(Math.abs(dot(facing, normal))));
      deviation = Math.max(deviation, Math.abs(Math.atan2(dot(facing, width), dot(facing, shaft))));
      // Measure the ACTUAL elbow's axial component, then check that the
      // midpoint leaf cancels half of it. A solver can get the leaf right
      // while hiding a second twist in the virtual-link hinge.
      const [x, y, z, w] = rotation(forearm.index);
      const spin = (x * lower[0] + y * lower[1] + z * lower[2]) / Math.hypot(...lower);
      const turn = 2 * Math.atan2(Math.abs(spin), Math.abs(w));
      const half = 2 * Math.acos(Math.min(1, Math.abs(rotation(leaf.index)[3])));
      axial = Math.max(axial, turn);
      splitError = Math.max(splitError, Math.abs(turn - half * 2));
      const report = frame.contacts.find((c) => c.side === side);
      if (!report) throw Error("Absent hand contact");
      if (report.held) {
        grips++;
        // Independently reconstruct the held knuckle and distance to the
        // wheel plane/radius, including the actor's installed scale.
        let point = clavicle.at;
        let parent = clavicle;
        let orientation = rotation(clavicle.index);
        for (const child of [arm, forearm, wrist, middle]) {
          point = add(point, rotateVector(sub(child.at, parent.at), orientation));
          orientation = multiply(orientation, rotation(child.index));
          parent = child;
        }
        const radius = sub(add(seated.origin, scale(point, seated.size)), wheel.hub);
        registration = Math.max(
          registration,
          Math.abs(dot(radius, plane)),
          Math.abs(Math.hypot(...radius) - wheel.radius - 0.017 * seated.size),
        );
        if (report.residual > 0.001) misses++;
      }
      if (report.openness > 0.8) releases++;
    }
    expect(minimum).toBeGreaterThanOrEqual(0.085 - 1e-7);
    expect(maximum).toBeLessThanOrEqual(2.57 + 1e-7);
    expect(armPeak).toBeLessThanOrEqual(2.18 + 1e-7);
    expect(flexion).toBeLessThanOrEqual(0.65 + 1e-7);
    expect(deviation).toBeLessThanOrEqual(0.32 + 1e-7);
    expect(registration).toBeLessThanOrEqual(0.001 + 1e-7);
    expect(wristPeak).toBeLessThan(0.73);
    expect(axial).toBeGreaterThan(0.1);
    expect(splitError).toBeLessThan(1e-6);
    expect(axial).toBeLessThanOrEqual(1.4 + 1e-7);
    expect(grips).toBeGreaterThan(5);
    expect(misses).toBe(0);
    expect(releases).toBeGreaterThan(5);
  }
  const reference = seated.sample(0.44);
  seated.sample(-1);
  expect(seated.sample(0.44)).toEqual(reference);
}

it("bounds both steering arms against their installed bind frames", () => {
  audit(driver);
});

it.each([
  { height: 1.56, armLength: 0.22, shoulderWidth: 0.22, fat: 0.13, femininity: 0.91 },
  { height: 1.96, armLength: 0.92, shoulderWidth: 0.91, fat: 0.74, femininity: 0.13 },
])("refits the steering chains on a $height m native body", async (shape) => {
  const p = parameters(shape);
  const { meshes, rig } = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    p,
    2,
    1,
    palette(p, 2),
    undefined,
    "standard",
  );
  if (!rig) throw Error("Missing character rig");
  let crown = 0;
  for (const { positions } of meshes)
    for (let i = 1; i < positions.length; i += 3) crown = Math.max(crown, positions[i] ?? 0);
  audit({ rig, crown });
});

it("picks a lower elbow on the same reach circle without moving the knuckle", () => {
  // The upward pole would place the elbow well outside the elevation
  // cone. This target can be held by changing only the arm configuration.
  const upper: V = [0, -0.32, 0],
    lower: V = [0.005, -0.26, 0.012],
    palm: V = [0, -0.08, 0],
    collar: V = [0.145, 0, 0],
    target: V = [0.04, 0.18, 0.36];
  const fit = compileGrip({ upper, lower, flex: 2.64 }, collar, palm, [1, 0, 0]);
  const solved = fit(target, euler([-Math.PI / 2, 0, 0]), [0, 1, 0]);
  const shoulder = multiply(solved.collar, solved.upper);
  const elbow = multiply(shoulder, solved.elbow);
  const point = add(
    sub(rotateVector(collar, solved.collar), collar),
    add(
      rotateVector(upper, shoulder),
      add(rotateVector(lower, elbow), rotateVector(palm, multiply(elbow, solved.wrist))),
    ),
  );
  expect(Math.hypot(...sub(point, target))).toBeLessThan(1e-6);
  expect(angle([0, -1, 0], rotateVector(upper, shoulder))).toBeLessThanOrEqual(2.18 + 1e-7);
});

it("bounds the elbows and wrists in the shallow-roof supercar", async () => {
  const values = gallery
    .find((c) => c.id === "modern-car")
    ?.presets.find((g) => g.values.body === "supercar")?.values;
  if (!values) throw Error("Missing showroom supercar");
  const car = await buildDriveVehicle(values, "standard", 0);
  const pilot = car.crew.find((c) => c.seat.steering);
  if (!pilot) throw Error("Missing wheel");
  audit(pilot.actor, pilot.seat);
});

it("tucks both hands at an impossible installed wheel and reacquires a reachable spoke", () => {
  const wheel = cabin.steering;
  if (!wheel) throw Error("Missing wheel");
  const member = (id: string) => {
    const index = driver.rig.joints.findIndex((j) => j.id === id);
    const at = driver.rig.joints[index]?.at;
    if (!at) throw Error("Missing grip landmark");
    return { index, at };
  };
  const hip = member("hips").at;
  const distant = compileSeatedContact(driver.rig, driver.crown, {
    ...cabin,
    steering: { ...wheel, hub: add(wheel.hub, [0, 0, 1]) },
  });
  for (const command of [-1, -0.62, 0, 0.35, 1]) {
    const frame = distant.sample(command);
    expect(frame.contacts).toHaveLength(2);
    for (const hand of frame.contacts) {
      expect(hand).toMatchObject({ held: false, openness: 1, retreat: 1 });
      expect(hand.residual).toBeGreaterThan(0.2);
      // Verify the applied bone positions independently of want/held
      // state. Both hands settle at the known, nearby seated rest point.
      const prefix = hand.side;
      const path = ["Shoulder", "UpperArm", "Forearm", "Hand", "Middle1"].map((role) =>
        member(prefix + role),
      );
      const start = path[0];
      if (!start) throw Error("No clavicle");
      let point = start.at;
      let orientation = frame.rotations[start.index];
      if (!orientation) throw Error("No clavicle rotation");
      for (let i = 1; i < path.length; i++) {
        const child = path[i],
          parent = path[i - 1];
        const rotation = child && frame.rotations[child.index];
        if (!child || !parent || !rotation) throw Error("Incomplete native arm");
        point = add(point, rotateVector(sub(child.at, parent.at), orientation));
        orientation = multiply(orientation, rotation);
      }
      const expected = add(hip, [prefix === "left" ? 0.146 : -0.146, 0.14, 0.236]);
      expect(Math.hypot(...sub(point, expected))).toBeLessThan(0.012);
    }
  }
  // Use a measured anatomical span and an inclined, direct-drive rim.
  // At one extreme Z is greater than the entire arm span (even when the
  // clavicle advances); the opposite spoke stays well inside that bound.
  const shoulder = member("leftUpperArm").at,
    elbow = member("leftForearm").at,
    wrist = member("leftHand").at,
    knuckle = member("leftMiddle1").at;
  const length = (a: V, b: V) => Math.hypot(...sub(a, b));
  const span = length(shoulder, elbow) + length(elbow, wrist) + length(wrist, knuckle);
  const collar = length(shoulder, member("leftShoulder").at);
  const near = compileSeatedContact(driver.rig, driver.crown, {
    ...cabin,
    steering: {
      hub: add(distant.origin, scale(add(shoulder, [0, 0, span - 0.05]), distant.size)),
      up: [0, 0.8, 0.6],
      radius: 0.18,
      lock: 1.18,
    },
  });
  const release = near.sample(1).contacts[0];
  expect(release?.held).toBe(false);
  expect(release?.retreat).toBe(1);
  expect(0.6 * 0.18 * Math.sin(0.42 + 1.18) - 0.05 * near.size).toBeGreaterThan(
    2 * collar * Math.sin(0.25 / 2) * near.size,
  );
  const catchAgain = near.sample(-1).contacts[0];
  expect(catchAgain?.held).toBe(true);
  expect(catchAgain?.residual).toBeLessThan(1e-6);
  expect(near.sample(1).contacts[0]).toEqual(release);
});
