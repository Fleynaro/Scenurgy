import { beforeAll, describe, expect, it } from "vitest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import {
  applyPose,
  composePoses,
  type AssetRig,
  type MotionFrame,
  type MotionVec,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, defaults, linkHuman, palette } from "@scenurgy/characters-pack";
const ensemble = humanMotion.presets.filter((p) => p.category === "Ensemble");

const builder = new HumanMotionBuilder();

/** @param height - Measured body height in metres.
 * @param femininity - Independent silhouette parameter.
 * @returns The actual parent-ordered third detail level, including its bind axes. */
async function build(height: number, femininity: number) {
  const appearance = { ...defaults, height, femininity };
  const { rig } = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    appearance,
    2,
    915,
    palette(appearance, 2),
  );
  if (!rig) throw Error("Missing player skeleton");
  return rig;
}

/** @param rig - Shared bone palette.
 * @param frame - Complete sample from the public provider.
 * @returns Rigid stage-space transforms from bind offsets and rendered deltas.
 * The reconstruction deliberately ignores cached world landmarks. */
function stage(rig: AssetRig, frame: MotionFrame) {
  const actors = new Map<string, LocalPose[]>();
  /** @param name - Stage name used by the observations.
   * @param pose - Rendered local skeletal deltas.
   * @param origin - Optional placement of a guest in the lead floor frame.
   * Stores the complete actor once for all the frame’s measurements. */
  function place(
    name: string,
    pose: Pick<MotionFrame, "rotations" | "translations">,
    origin?: LocalPose,
  ) {
    const result: LocalPose[] = [];
    for (const [i, joint] of rig.joints.entries()) {
      const bind = rig.joints[joint.parent]?.at ?? [0, 0, 0],
        offset = pose.translations[i],
        rotation = pose.rotations[i];
      if (!offset || !rotation) throw Error("Incomplete " + name);
      const local: LocalPose = {
        position: [
          joint.at[0] - bind[0] + offset[0],
          joint.at[1] - bind[1] + offset[1],
          joint.at[2] - bind[2] + offset[2],
        ],
        rotation,
      };
      const parent = result[joint.parent] ?? origin;
      result.push(parent ? composePoses(parent, local) : local);
    }
    actors.set(name, result);
  }
  place("lead", frame);
  for (const p of frame.props)
    if (p.actorPose) place(p.id, p.actorPose, { position: p.at, rotation: p.rotation });
  const point = (name: string, id: string, offset: MotionVec = [0, 0, 0]) => {
    const bone = actors.get(name)?.[rig.joints.findIndex((j) => j.id === id)];
    if (!bone) throw Error(name + " " + id);
    return applyPose(offset, bone);
  };
  const item = (id: string) => {
    const p = frame.props.find((p) => p.id === id);
    if (!p) throw Error("Missing " + id);
    return p;
  };
  const attached = (owner: string, id: string) => {
    const parent = item(owner);
    const p = parent.actorPose?.props.find((prop) => prop.id === id);
    if (!p) throw Error("Missing child " + id);
    return applyPose(p.at, { position: parent.at, rotation: parent.rotation });
  };
  return { actors, point, item, attached };
}

/** @param a - First landmark. @param b - Second landmark.
 * @returns Straight-line distance in stage metres. */
const gap = (a: MotionVec, b: MotionVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe.each([
  [1.55, 0.76],
  [1.76, defaults.femininity],
  [1.96, 0.22],
] as const)("Ensemble at %s m", (height, femininity) => {
  let rig: AssetRig;
  beforeAll(async () => {
    rig = await build(height, femininity);
  });

  it.each(ensemble)("$id keeps stage contacts and continuous motion", ({ id, request }) => {
    const program = builder.compile(rig, builder.decode(JSON.parse(JSON.stringify(request))));
    const observe = probes[id];
    if (!observe) throw Error("Missing observation " + id);
    observe((t) => stage(rig, program.sample(t * request.duration)), height / 1.76);
    let old: ReturnType<typeof stage> | undefined;
    const warnings = new Set<string>();
    let speed = 0,
      rotation = 0,
      floor = Infinity;
    const steps = Math.ceil(request.duration * 30),
      dt = request.duration / steps;
    for (let i = 0; i <= steps; i++) {
      const frame = program.sample(i * dt);
      for (const note of frame.diagnostics)
        if (note.code !== "balance") warnings.add(note.message + " " + (note.track ?? ""));
      const next = stage(rig, frame);
      for (const [name, actor] of next.actors) {
        for (const [k, bone] of actor.entries()) {
          floor = Math.min(floor, bone.position[1]);
          const prev = old?.actors.get(name)?.[k];
          if (!prev) continue;
          speed = Math.max(speed, gap(prev.position, bone.position) / dt);
          const a = prev.rotation,
            b = bone.rotation;
          const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
          const angular = (2 * Math.acos(Math.min(1, Math.abs(dot)))) / dt;
          rotation = Math.max(rotation, angular);
        }
      }
      old = next;
    }

    expect.soft([...warnings], id).toEqual([]);
    expect.soft(floor, id).toBeGreaterThan(0);
    expect.soft(speed, id).toBeLessThan(11);
    expect.soft(rotation, id).toBeLessThan(27);
  });
});

type Scene = ReturnType<typeof stage>;
type Observation = (sample: (phase: number) => Scene, scale: number) => void;
const feet = ["leftFoot", "rightFoot"];

/** @param scene - Reconstructed stage at a held-ball phase.
 * @param actor - Player expected to hold the ball.
 * @param id - Visible ball, independent of the wrist target records.
 * @param radius - Distance from centre to palm in rehearsal metres.
 * @param scale - Body stature divided by rehearsal stature.
 * @param hands - Names of the hands carrying this ball.
 * Checks a point in the palm 54 mm along the hand from the wrist. */
function cradle(
  scene: Scene,
  actor: string,
  id: string,
  radius: number,
  scale: number,
  hands = ["left", "right"],
) {
  for (const side of hands) {
    const pad = scene.point(actor, side + "Hand", [
      (side === "left" ? -0.02 : 0.02) * scale,
      -0.054 * scale,
      0,
    ]);
    expect(Math.abs(gap(pad, scene.item(id).at) - radius * scale)).toBeLessThan(0.003);
  }
}

const probes: Record<string, Observation> = {
  "ensemble-bounce": (at, k) => {
    for (const t of [0, 0.225, 0.29]) cradle(at(t), "lead", "ball", 0.098, k);
    for (const t of [0.69, 0.825, 1]) cradle(at(t), "receiver", "ball", 0.098, k);
    const floor = at(0.5).item("ball").at[1];
    expect(floor / k).toBeCloseTo(0.098, 5);
    for (const t of [0.46, 0.54])
      expect(at(t).item("ball").at[1] - floor).toBeGreaterThan(0.33 * k);
    expect(
      at(0.69).point("receiver", "hips")[1] - at(0.805).point("receiver", "hips")[1],
    ).toBeGreaterThan(0.19 * k);
  },
  "ensemble-lob": (at, k) => {
    cradle(at(0.33), "lead", "ball", 0.09, k);
    cradle(at(0.67), "receiver", "ball", 0.09, k);
    const top = at(0.5),
      ball = top.item("ball").at;
    const fingers = top.point("jumper", "leftMiddle3");
    expect(ball[1] - fingers[1]).toBeGreaterThan(0.1 * k);
    expect(gap(ball, fingers)).toBeLessThan(0.36 * k);
    for (const foot of feet) {
      expect(top.point("jumper", foot)[1]).toBeGreaterThan(0.54 * k);
      expect(gap(at(0).point("jumper", foot), at(0.61).point("jumper", foot))).toBeLessThan(0.001);
    }
  },
  "ensemble-exchange": (at, k) => {
    for (const [player, outgoing, incoming] of [
      ["lead", "red", "blue"],
      ["receiver", "blue", "red"],
    ] as const) {
      cradle(at(0), player, outgoing, 0.06, k, ["left"]);
      cradle(at(1), player, incoming, 0.06, k, ["right"]);
    }
    const order = (t: number) => at(t).item("red").at[2] - at(t).item("blue").at[2];
    expect(order(0.42)).toBeLessThan(0);
    expect(order(0.56)).toBeGreaterThan(0);
    for (const t of [0.445, 0.49, 0.54])
      expect(gap(at(t).item("red").at, at(t).item("blue").at)).toBeGreaterThan(0.36 * k);
  },
  "ensemble-relay": (at, k) => {
    for (const t of [0.4, 0.46, 0.52, 0.6]) {
      const f = at(t),
        rod = f.item("baton").at;
      for (const [name, hand, s] of [
        ["lead", "leftHand", 1],
        ["receiver", "rightHand", -1],
      ] as const) {
        const centre = f.point(name, hand, [-0.038 * s * k, -0.046 * k, 0]);
        expect(gap(centre, [rod[0], rod[1] - 0.08 * s * k, rod[2]])).toBeLessThan(0.003);
      }
    }
    expect(at(1).item("baton").at[0] - at(0).item("baton").at[0]).toBeGreaterThan(0.39 * k);
    expect(at(1).item("baton").at[2] - at(0).item("baton").at[2]).toBeGreaterThan(4);
  },
  "ensemble-rope": (at, k) => {
    const low = at(0.5),
      centre = low.item("cord8").at;
    expect(at(0.25).item("cord8").at[0] - at(0.75).item("cord8").at[0]).toBeGreaterThan(2 * k);
    expect(centre[1] / k).toBeCloseTo(0.06, 4);
    for (const foot of feet) {
      expect(low.point("jumper", foot)[1] - centre[1]).toBeGreaterThan(0.64 * k);
      expect(gap(at(0).point("jumper", foot), at(0.63).point("jumper", foot))).toBeLessThan(0.001);
    }
    for (const t of [0, 0.16, 0.5, 0.84, 1]) {
      const f = at(t),
        end = f.item("cord15").end;
      if (!end) throw Error("Open cord");
      expect(gap(f.item("cord0").at, f.point("lead", "leftHand", [0, -0.055 * k, 0]))).toBeLessThan(
        0.003,
      );
      expect(gap(end, f.point("turner", "rightHand", [0, -0.055 * k, 0]))).toBeLessThan(0.003);
    }
  },
  "ensemble-canon": (at, k) => {
    const line = ["lead", "second", "third", "fourth"];
    for (const [i, actor] of line.entries()) {
      const crest = at(0.265 + i * 0.155);
      for (const foot of feet) {
        expect(crest.point(actor, foot)[1]).toBeGreaterThan(0.74 * k);
        expect(gap(at(0).point(actor, foot), at(1).point(actor, foot))).toBeLessThan(0.001);
        for (const other of line)
          if (other !== actor) expect(crest.point(other, foot)[1]).toBeLessThan(0.08 * k);
      }
    }
  },
  "ensemble-bridge": (at, k) => {
    for (const t of [0.33, 0.4, 0.5, 0.63]) {
      const f = at(t);
      for (const [near, far, s] of [
        ["leftHand", "rightHand", 1],
        ["rightHand", "leftHand", -1],
      ] as const) {
        const pad = f.point("lead", near, [-0.02 * k * s, -0.04 * k, 0]);
        expect(gap(pad, f.point("far", far, [0.02 * k * s, -0.04 * k, 0]))).toBeLessThan(0.003);
        expect(pad[1] - f.point("runner", "head")[1]).toBeGreaterThan(0.18 * k);
      }
    }
    expect(at(0).point("runner", "hips")[0]).toBeLessThan(-1.79);
    expect(at(1).point("runner", "hips")[0]).toBeGreaterThan(1.79);
  },
  "ensemble-pump": (at, k) => {
    for (const t of [0, 0.125, 0.375, 0.56, 0.875]) {
      const f = at(t),
        beam = f.item("beam");
      if (!beam.end) throw Error("Missing beam end");
      expect(gap(beam.at, beam.end) / k).toBeCloseTo(1.64, 2);
      expect((beam.at[1] + beam.end[1]) / 2).toBeCloseTo(1.16 * k, 5);
      for (const [name, end, s] of [
        ["lead", beam.at, 1],
        ["far", beam.end, -1],
      ] as const)
        for (const hand of ["leftHand", "rightHand"]) {
          const p = f.point(name, hand);
          expect(
            Math.hypot(p[1] - end[1] - 0.0385 * k, p[2] - end[2] + 0.0455 * s * k),
          ).toBeLessThan(0.003);
        }
    }
    expect(at(0.125).point("lead", "hips")[1] - at(0.375).point("lead", "hips")[1]).toBeGreaterThan(
      0.21 * k,
    );
  },
  "ensemble-litter": (at, k) => {
    for (const t of [0, 0.17, 0.43, 0.72, 1]) {
      const f = at(t);
      for (const [name, side, s] of [
        ["lead", "left", 1],
        ["porter", "right", -1],
      ] as const) {
        const palm = f.point(name, side + "Hand", [-0.0385 * k * s, -0.0455 * k, 0]);
        expect(gap(palm, f.item(side + "Grip").at)).toBeLessThan(0.003);
      }
    }
    expect(at(1).item("canvas").at[2] - at(0).item("canvas").at[2]).toBeGreaterThan(3);
    expect(at(0.19).item("canvas").at[1] - at(1).item("canvas").at[1]).toBeGreaterThan(0.18 * k);
  },
  "ensemble-kayak": (at, k) => {
    for (const player of ["lead", "stern"]) {
      const blade = (t: number) =>
        player === "lead" ? at(t).item("leftBlade").at : at(t).attached(player, "leftBlade");
      expect(blade(0.125)[1] - blade(0.375)[1]).toBeGreaterThan(1.23);
      for (const foot of feet)
        expect(gap(at(0.125).point(player, foot), at(0.375).point(player, foot))).toBeLessThan(
          0.001,
        );
      for (const t of [0.125, 0.325, 0.581, 0.91]) {
        const f = at(t);
        const grip = player === "lead" ? f.item("leftRail").at : f.attached(player, "leftRail");
        expect(gap(f.point(player, "leftHand", [-0.0385 * k, -0.0455 * k, 0]), grip)).toBeLessThan(
          0.003,
        );
      }
    }
    expect(at(0).item("leftBlade").at[1] - at(0).attached("stern", "leftBlade")[1]).toBeGreaterThan(
      0.27,
    );
  },
};

it("has a geometric observation for each registered ensemble", () => {
  expect(ensemble.map((p) => p.id).sort()).toEqual(Object.keys(probes).sort());
});

it("keeps the flight after a renamed receiver moves off the mark", async () => {
  const rig = await build(1.76, 0.4);
  const score = ensemble.find((p) => p.id === "ensemble-bounce")?.request;
  const receiver = score?.props?.find((p) => p.actor);
  if (!score || !receiver) throw Error("Missing performer");
  const ref = stage(rig, builder.compile(rig, score).sample(score.duration));
  const moved = stage(
    rig,
    builder
      .compile(rig, {
        ...score,
        seed: 9007,
        props: [
          { ...receiver, id: "visitor", target: { space: "world", at: [-1.3, 0, 3.6] } },
          ...(score.props ?? []).filter((p) => !p.actor),
        ],
      })
      .sample(score.duration),
  );
  expect(moved.item("ball").at).toEqual(ref.item("ball").at);
  expect(gap(moved.point("visitor", "rightHand"), moved.item("ball").at)).toBeGreaterThan(1.09);
});
