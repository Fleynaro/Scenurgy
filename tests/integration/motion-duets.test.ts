import { beforeAll, expect, it } from "vitest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import {
  applyPose,
  composePoses,
  rotateVector,
  type AssetRig,
  type LocalPose,
  type MotionFrame,
  type MotionProgram,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, defaults, linkHuman, palette } from "@scenurgy/characters-pack";

const duets = humanMotion.presets.filter((p) => p.category === "Stunt duets");
const provider = new HumanMotionBuilder();

/** @param height - Stature in metres.
 * @param femininity - Independent morphology parameter in [0,1].
 * @returns The parent-ordered palette produced by the actual character pack. */
async function build(height: number, femininity: number) {
  const appearance = { ...defaults, height, femininity };
  const { rig } = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    appearance,
    2,
    969,
    palette(appearance, 2),
  );
  if (!rig) throw Error("Missing duet rig");
  return rig;
}
let reference: AssetRig;
beforeAll(async () => {
  reference = await build(1.76, defaults.femininity);
});

/** @param rig - Palette shared by the two skinned meshes.
 * @param pose - Actual actor deltas in renderer order.
 * @param origin - Stage transform for a secondary actor, otherwise identity.
 * @returns World transforms independently reconstructed from the bind offsets.
 * Replaying only frame.positions would miss the second performance entirely. */
function reconstruct(
  rig: AssetRig,
  pose: Pick<MotionFrame, "rotations" | "translations">,
  origin?: LocalPose,
) {
  const world: LocalPose[] = [];
  for (const [i, j] of rig.joints.entries()) {
    const parent = rig.joints[j.parent]?.at ?? [0, 0, 0];
    const move = pose.translations[i],
      rotation = pose.rotations[i];
    if (!move || !rotation) throw Error("Missing joint " + j.id);
    const local: LocalPose = {
      rotation,
      position: [
        j.at[0] - parent[0] + move[0],
        j.at[1] - parent[1] + move[1],
        j.at[2] - parent[2] + move[2],
      ],
    };
    const base = world[j.parent] ?? origin;
    world.push(base ? composePoses(base, local) : local);
  }
  return world;
}

/** @param rig - Rest hierarchy.
 * @param frame - One exact SDK sample.
 * @returns Both actors in the lead performer's stage space. */
function pair(rig: AssetRig, frame: MotionFrame) {
  const other = frame.props.find((p) => p.actorPose);
  if (!other?.actorPose) throw Error("Missing other actor");
  return [
    reconstruct(rig, frame),
    reconstruct(rig, other.actorPose, { position: other.at, rotation: other.rotation }),
  ] as const;
}

/** @param a - One stage point. @param b - Another.
 * @returns Euclidean distance, metres. */
const distance = (a: MotionVec, b: MotionVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** @param program - Decoded performance bound to the reference rig.
 * @param duration - Seconds.
 * @returns Landmark readers in metres at normalized score phases. */
function inspect(program: MotionProgram, duration: number) {
  const sample = (t: number) => program.sample(t * duration);
  const at = (who: 0 | 1, t: number, id: string) => {
    const p = pair(reference, sample(t))[who][reference.joints.findIndex((j) => j.id === id)];
    if (!p) throw Error("Missing landmark " + id);
    return p;
  };
  const a = (t: number, id: string) => at(0, t, id).position;
  const b = (t: number, id: string) => at(1, t, id).position;
  const forward = (who: 0 | 1, t: number, id: string) =>
    rotateVector([0, 0, 1], at(who, t, id).rotation);
  // A point in the pad lies 2 cm inward from the hand's local centreline.
  const pad = (who: 0 | 1, t: number, side: "left" | "right", along = 0.04) =>
    applyPose([side === "left" ? -0.02 : 0.02, -along, 0], at(who, t, side + "Hand"));
  return { a, b, forward, pad, sample };
}

const observations: Record<string, (x: ReturnType<typeof inspect>) => void> = {
  "duet-sweep": ({ a, b }) => {
    expect(a(0.55, "rightHand")[0] - a(0.28, "rightHand")[0]).toBeGreaterThan(0.76);
    expect(a(0.45, "rightHand")[1] - b(0.45, "head")[1]).toBeGreaterThan(0.32);
    expect(b(0.9, "head")[1] - b(0.45, "head")[1]).toBeGreaterThan(0.38);
  },
  "duet-double-bluff": ({ a, b }) => {
    expect(a(0.2, "rightHand")[2]).toBeGreaterThan(a(0, "rightHand")[2] + 0.14);
    expect(b(0.46, "rightHand")[2]).toBeLessThan(b(0.29, "rightHand")[2] - 0.36);
    expect(a(0.7, "leftHand")[2]).toBeGreaterThan(a(0.2, "rightHand")[2] + 0.18);
    expect(b(0.73, "head")[1]).toBeLessThan(b(0.46, "head")[1] - 0.14);
  },
  "duet-palm-check": ({ pad }) => {
    for (const t of [0.34, 0.42, 0.5, 0.591, 0.65]) {
      expect(distance(pad(0, t, "left"), pad(1, t, "right"))).toBeLessThan(0.007);
      expect(distance(pad(0, t, "right"), pad(1, t, "left"))).toBeLessThan(0.007);
    }
    expect(pad(0, 0.5, "left")[2] - pad(0, 0.65, "left")[2]).toBeGreaterThan(0.09);
    expect(distance(pad(0, 1, "left"), pad(1, 1, "right"))).toBeGreaterThan(0.3);
  },
  "duet-lifeline": ({ b, pad }) => {
    const gap = (t: number) => distance(pad(0, t, "left", 0.06), pad(1, t, "left", 0.06));
    for (const t of [0.32, 0.46, 0.64, 0.74]) expect(gap(t)).toBeLessThan(0.009);
    expect(b(0.7, "hips")[1] - b(0.35, "hips")[1]).toBeGreaterThan(0.382);
    expect(gap(1)).toBeGreaterThan(0.26);
  },
  "duet-crossing": ({ a, b }) => {
    expect(b(0, "hips")[2] - a(0, "hips")[2]).toBeGreaterThan(3.75);
    expect(Math.abs(a(0.51, "hips")[2] - b(0.51, "hips")[2])).toBeLessThan(0.27);
    expect(b(0.51, "hips")[0] - a(0.51, "hips")[0]).toBeGreaterThan(0.6);
    expect(a(1, "hips")[2] - b(1, "hips")[2]).toBeGreaterThan(2.86);
  },
  "duet-ripple-fall": ({ a, b }) => {
    expect(a(0.51, "hips")[1]).toBeLessThan(0.2);
    expect(a(0.51, "head")[1] - a(0.7, "head")[1]).toBeGreaterThan(0.46);
    expect(b(0.38, "leftFoot")[2] - b(0.61, "leftFoot")[2]).toBeGreaterThan(0.45);
    expect(b(1, "head")[1] - a(1, "head")[1]).toBeGreaterThan(1.09);
  },
  "duet-leapfrog": ({ a, b, sample }) => {
    for (const id of ["leftFoot", "rightFoot"]) {
      expect(a(0.49, id)[1] - b(0.49, "head")[1]).toBeGreaterThan(0.42);
      expect(a(1, id)[2] - b(1, "hips")[2]).toBeGreaterThan(0.7);
      expect(distance(a(0.66, id), a(1, id))).toBeLessThan(0.001);
    }
    expect(sample(0.49).support).toHaveLength(0);
    expect(b(0.66, "head")[1]).toBeLessThan(0.58);
    expect(b(1, "head")[1]).toBeGreaterThan(1.33);
  },
  "duet-low-pass": ({ a, b }) => {
    const toe = b(0.5, "rightToes");
    expect(toe[0]).toBeLessThan(a(0.5, "leftFoot")[0]);
    expect(toe[0]).toBeGreaterThan(a(0.5, "rightFoot")[0]);
    expect(a(0.5, "leftToes")[1] - toe[1]).toBeGreaterThan(0.29);
    expect(a(0.65, "rightFoot")[1]).toBeLessThan(0.08);
    expect(b(1, "hips")[1] - b(0.65, "hips")[1]).toBeGreaterThan(0.24);
  },
  "duet-corkscrew": ({ a, b, forward }) => {
    expect(forward(0, 0.435, "hips")[0]).toBeGreaterThan(0.98);
    expect(forward(1, 0.565, "hips")[0]).toBeLessThan(-0.98);
    expect(a(0.435, "leftFoot")[1] - b(0.435, "leftFoot")[1]).toBeGreaterThan(0.59);
    for (const i of [0, 1] as const) expect(forward(i, 1, "hips")[2]).toBeLessThan(-0.98);
  },
  "duet-counterbalance": ({ a, b, pad }) => {
    for (const t of [0.27, 0.44, 0.55, 0.67, 0.74])
      expect(distance(pad(0, t, "left"), pad(1, t, "right"))).toBeLessThan(0.007);
    expect(a(0.44, "rightFoot")[1] - b(0.44, "leftFoot")[1]).toBeGreaterThan(0.22);
    expect(b(0.61, "leftFoot")[1] - a(0.61, "rightFoot")[1]).toBeGreaterThan(0.25);
    expect(distance(a(0, "leftFoot"), a(0.5, "leftFoot"))).toBeLessThan(0.001);
  },
  "duet-rock-back": ({ a, b }) => {
    expect(a(0.36, "rightFoot")[1] - a(0.36, "head")[1]).toBeGreaterThan(0.4);
    expect(b(0.59, "leftFoot")[1] - b(0.59, "head")[1]).toBeGreaterThan(0.4);
    expect(b(0.36, "head")[1] - a(0.36, "head")[1]).toBeGreaterThan(0.41);
    for (const point of [a, b]) expect(point(1, "leftFoot")[1]).toBeLessThan(0.11);
  },
  "duet-roll-relay": ({ a, b, forward }) => {
    expect(forward(0, 0.3, "hips")[1]).toBeGreaterThan(0.98);
    expect(forward(1, 0.3, "hips")[1]).toBeLessThan(-0.98);
    expect(forward(1, 0.7, "hips")[1]).toBeGreaterThan(0.98);
    expect(distance(a(0, "hips"), b(1, "hips"))).toBeLessThan(0.078);
    expect(a(1, "hips")[0] - a(0, "hips")[0]).toBeGreaterThan(1.07);
  },
};

it("covers each independent duet with measured stage landmarks", () => {
  expect(duets.map((p) => p.id).sort()).toEqual(Object.keys(observations).sort());
});
it.each(duets)("$id preserves both performances on the same clock", ({ id, request }) => {
  const check = observations[id];
  if (!check) throw Error("Missing duet observation " + id);
  const program = provider.compile(reference, provider.decode(JSON.parse(JSON.stringify(request))));
  const first = program.sample(0.17 * request.duration);
  check(inspect(program, request.duration));
  program.sample(request.duration);
  expect(program.sample(0.17 * request.duration)).toEqual(first);
});

// Conservative pivot spheres. The thin dimension at the wrist permits
// opposing palm pads to touch. Fingers and clothing require a skin probe.
const radii: Readonly<Record<string, number>> = {
  hips: 0.11,
  chest: 0.133,
  head: 0.116,
  leftHand: 0.019,
  rightHand: 0.019,
  leftForearm: 0.048,
  rightForearm: 0.048,
  leftUpperArm: 0.066,
  rightUpperArm: 0.066,
  leftFoot: 0.058,
  rightFoot: 0.058,
  leftShin: 0.062,
  rightShin: 0.062,
  leftToes: 0.043,
  rightToes: 0.043,
};

it.each([
  [1.55, 0.76],
  [1.96, 0.22],
] as const)(
  "keeps both actors separated, above the floor and continuous on a %s m rig",
  async (height, femininity) => {
    const rig = await build(height, femininity);
    const probes = rig.joints.flatMap(({ id }, i) => {
      const r = radii[id];
      return r === undefined ? [] : [{ i, r: (r * height) / 1.76 }];
    });
    expect(probes).toHaveLength(Object.keys(radii).length);
    for (const { id, request } of duets) {
      const program = provider.compile(rig, request);
      const steps = Math.ceil(request.duration * 30),
        dt = request.duration / steps;
      let previous: ReturnType<typeof pair> | undefined;
      let speed = 0,
        angular = 0,
        clearance = Infinity,
        lowest = Infinity;
      const warnings = new Set<string>();
      for (let step = 0; step <= steps; step++) {
        const frame = program.sample(step * dt);
        for (const note of frame.diagnostics)
          if (note.code !== "balance") warnings.add(note.code + " " + note.message);
        const actors = pair(rig, frame);
        for (const [who, poses] of actors.entries()) {
          for (const [i, bone] of poses.entries()) {
            lowest = Math.min(lowest, bone.position[1]);
            const old = previous?.[who]?.[i];
            if (!old) continue;
            speed = Math.max(speed, distance(old.position, bone.position) / dt);
            // Absolute dot treats q and -q as the same direction, including
            // the seam of a full turn. These are world angular speeds.
            const a = old.rotation,
              b = bone.rotation;
            const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
            angular = Math.max(angular, (2 * Math.acos(Math.min(1, Math.abs(dot)))) / dt);
          }
        }
        for (const first of probes)
          for (const second of probes) {
            const a = actors[0][first.i],
              b = actors[1][second.i];
            if (!a || !b) throw Error("Missing paired pivot");
            clearance = Math.min(clearance, distance(a.position, b.position) - first.r - second.r);
          }
        previous = actors;
      }
      expect([...warnings], id).toEqual([]);
      expect(lowest, id).toBeGreaterThan(0);
      expect(clearance, id).toBeGreaterThan(0);
      expect(speed, id).toBeLessThan(11);
      expect(angular, id).toBeLessThan(27);
    }
  },
);

it("moves only the partner with a new stage transform and loses the palm rendezvous", () => {
  const request = duets.find((p) => p.id === "duet-palm-check")?.request;
  const prop = request?.props?.find((p) => p.actor);
  if (!request || !prop?.actor) throw Error("Missing paired contact");
  const first = provider.compile(reference, request);
  const other = provider.compile(reference, {
    ...request,
    seed: 42611,
    props: [
      {
        ...prop,
        id: "guest",
        target: { space: "world", at: [-1.88, 0, 0.65] },
        turn: [0, Math.PI / 2, 0],
      },
    ],
  });
  const t = request.duration / 2;
  const original = first.sample(t),
    placed = other.sample(t);
  expect(placed.positions).toEqual(original.positions);
  expect(placed.props[0]?.actorPose).toEqual(original.props[0]?.actorPose);
  const { pad } = inspect(other, request.duration);
  expect(distance(pad(0, 0.5, "left"), pad(1, 0.5, "right"))).toBeGreaterThan(1.4);
});
