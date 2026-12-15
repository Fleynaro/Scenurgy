import { jumpTiming } from "../../apps/client/games/city/locomotion";
import { beforeAll, expect, it } from "vitest";
import { compileSeatedContact, euler } from "@scenurgy/animations-pack/kinematics";
import {
  composePoses,
  type LocalPose,
  type AssetRig,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/vehicles-pack/gallery";
import { compileBoarding, compilePedestrian } from "../../apps/client/games/city/boarding";
import { buildDriveVehicle } from "../../apps/client/games/drive/vehicle";

/** @param body - Production car preset requested in Test Drive. @returns
 * The performer and the door markers produced at runtime by its own provider. */
async function fixture(body: string) {
  const values = gallery
    .find((c) => c.id === "modern-car")
    ?.presets.find((g) => g.values.body === body)?.values;
  if (!values) throw Error("No car fixture");
  const car = await buildDriveVehicle(values, "standard", 0);
  const door = car.rig.deformation?.closures?.find((c) => c.parts.includes("leftFrontDoor"));
  const driver = car.crew.find((c) => c.seat.steering);
  if (!door || !driver) throw Error("Missing car boarding data");
  const { seat, actor } = driver;
  return {
    actor,
    seat,
    leaf: { pivot: door.pivot, latch: door.latch, radians: 1.1 },
  };
}

type Sample = ReturnType<ReturnType<typeof compileBoarding>["sample"]>;

/** @param rig - Parent-first character palette. @param frame - One sampled transition.
 * @returns Actual composed joint points in vehicle space, independent of solver goals. */
function markers(rig: AssetRig, frame: Sample) {
  const positions = new Map<string, V>();
  const poses: LocalPose[] = [];
  const root = { rotation: euler([0, frame.yaw, 0]), position: frame.origin };
  for (const [i, { id, parent, at }] of rig.joints.entries()) {
    const p = rig.joints[parent]?.at ?? [0, 0, 0],
      move = frame.pose.translations[i],
      rotation = frame.pose.rotations[i];
    if (!move || !rotation) throw Error("Incomplete frame");
    const v = (k: 0 | 1 | 2) => (at[k] - p[k] + move[k]) * frame.size;
    const world = composePoses(poses[parent] ?? root, {
      rotation,
      position: [v(0), v(1), v(2)],
    });
    poses.push(world);
    positions.set(id, world.position);
  }
  return (id: string) => {
    const p = positions.get(id);
    if (!p) throw Error("Absent marker " + id);
    return p;
  };
}

let sedan: Awaited<ReturnType<typeof fixture>>;
beforeAll(async () => {
  sedan = await fixture("sedan");
});

it("uses absolute travel, not time or input, for in-place gait with planted stance", () => {
  const { rig } = sedan.actor;
  const walk = compilePedestrian(rig);
  expect(walk(0, 0, 0)).not.toEqual(walk(0, 0, 1));
  expect(walk(0.22, 1.65, 0)).toEqual(walk(0.22, 1.65, 1));
  expect(walk(0.22, 1.65, 0)).not.toEqual(walk(0.22, 5.4, 0));
  const plant = (distance: number) =>
    markers(rig, {
      origin: [0, 0, distance],
      yaw: 0,
      door: 0,
      size: 1,
      pose: walk(distance, 1.65, 0),
    })("leftFoot");
  expect(plant(0.12)[2]).toBeCloseTo(plant(0)[2], 2);
  expect(plant(0.12)[1]).toBeCloseTo(plant(0)[1], 2);
  expect(() => walk(NaN, 0, 0)).toThrow();
});

it.each(["sedan", "supercar", "van"])(
  "opens, ducks and hands off to the actual %s driver skin, reversible at every sample",
  async (body) => {
    const { actor, seat, leaf } = body === "sedan" ? sedan : await fixture(body);
    const { rig, crown } = actor;
    const start: V = [leaf.latch[0] - 0.54, 0, leaf.latch[2] - 0.13];
    const seated = compileSeatedContact(rig, crown, seat);
    const clip = compileBoarding(rig, crown, seat, start, 0.8, leaf.pivot[0], 0.24, leaf);
    const end = clip.sample(1);
    expect(end.pose.rotations).toEqual(seated.sample(0.24).rotations);
    expect(end.pose.translations).toEqual(seated.sample(0.24).translations);
    expect(end.origin[0]).toBeCloseTo(seated.origin[0], 8);
    expect(end.origin[1]).toBeCloseTo(seated.origin[1], 8);
    expect(end.origin[2]).toBeCloseTo(seated.origin[2], 8);
    expect(end.yaw).toBe(0);
    expect(end.size).toBe(seated.size);
    expect(end.door).toBe(0);
    expect(clip.sample(0).origin).toEqual(start);
    expect(clip.sample(0).pose).toEqual(compilePedestrian(rig)(0, 0, 0));
    expect(clip.sample(0).door).toBe(0);
    expect(clip.sample(0.47).door).toBe(1);
    expect(() => clip.sample(NaN)).toThrow();
    const mid = clip.sample(1 - 0.8 / clip.duration);
    const fixed = markers(rig, mid);
    expect(fixed("leftFoot")[1]).toBeGreaterThan(fixed("rightFoot")[1] + 0.09);
    expect(fixed("head")[1]).toBeLessThan(seat.ceiling);
    let previous = markers(rig, clip.sample(0));
    let peak = 0,
      worst = "",
      minSole = 1;
    const count = Math.ceil(clip.duration * 100);
    for (let i = 1; i <= count; i++) {
      const frame = clip.sample(i / count);
      const body = markers(rig, frame);
      for (const id of [
        "hips",
        "head",
        "rightHand",
        "leftHand",
        "leftFoot",
        "rightFoot",
        "leftShin",
        "rightShin",
        "rightForearm",
        "leftForearm",
      ]) {
        const last = previous(id);
        const jump = Math.hypot(...body(id).map((v, k) => v - (last[k] ?? 0)));
        if (jump > peak) {
          peak = jump;
          worst = id + "@" + String(i);
        }
      }
      minSole = Math.min(minSole, body("rightFoot")[1], body("leftFoot")[1]);
      previous = body;
    }

    expect(peak, worst).toBeLessThan(0.12);
    expect(minSole).toBeGreaterThan(0.042);
    expect(clip.sample(1 - 0.8 / clip.duration)).toEqual(mid);
  },
);

it("approaches from a running pose and mirrors the leading leg for a right-hand door", () => {
  const { actor, seat } = sedan;
  const { rig, crown } = actor;
  const step = compilePedestrian(rig)(0.61, 5.4, 4);
  const support: V = [-seat.support[0], seat.support[1], seat.support[2]];
  const guest = {
    support,
    floor: seat.floor,
    ceiling: seat.ceiling,
    toeStop: seat.toeStop,
  };
  const clip = compileBoarding(rig, crown, guest, [1.65, 0, 1.13], -1, 0.94, 0, undefined, step);
  expect(clip.sample(0).pose).toEqual(step);
  const start = markers(rig, clip.sample(0)),
    early = markers(rig, clip.sample(0.0001));
  expect(early("leftFoot")[2]).toBeCloseTo(start("leftFoot")[2], 3);
  expect(clip.sample(0.1).door).toBe(0);
  const crossing = clip.sample(1 - 0.8 / clip.duration);
  expect(crossing.door).toBe(1);
  const at = markers(rig, crossing);
  expect(at("rightFoot")[1]).toBeGreaterThan(at("leftFoot")[1] + 0.09);
  expect(clip.sample(1).origin[0]).toBeCloseTo(support[0]);
});

it("folds the knees in flight and blends back to the same gait on a high landing", () => {
  const { rig } = sedan.actor;
  const animate = compilePedestrian(rig);
  const air = animate(0.3, 2.35, 0.4, { vy: 0, clearance: 1.9 });
  const hover = markers(rig, {
    origin: [0, 0, 0],
    yaw: 0,
    size: 1,
    door: 0,
    pose: air,
  });
  const stand = markers(rig, {
    origin: [0, 0, 0],
    yaw: 0,
    size: 1,
    door: 0,
    pose: animate(0, 0, 0),
  });
  expect(hover("leftFoot")[1]).toBeGreaterThan(stand("leftFoot")[1] + 0.1);
  expect(hover("rightFoot")[1]).toBeGreaterThan(stand("rightFoot")[1] + 0.07);
  const phase = 1.4 / animate.stride(2.35);
  const contact = animate.atPhase(
    phase,
    2.35,
    0.72,
    { vy: -3.5, clearance: 0 },
    { stage: "flight", forward: 1, time: 0 },
  );
  expect(contact).toEqual(
    animate.atPhase(phase, 2.35, 0.72, undefined, {
      stage: "recover",
      forward: 1,
      time: 0,
    }),
  );
  expect(
    animate.atPhase(phase, 2.35, 0.72, undefined, {
      stage: "recover",
      forward: 1,
      time: jumpTiming.absorb + jumpTiming.recover,
    }),
  ).toEqual(animate(1.4, 2.35, 0.72));
});
