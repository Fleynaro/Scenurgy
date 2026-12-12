import { beforeAll, expect, it } from "vitest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import type { AssetRig, MotionFrame, MotionVec, MotionProgram } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, defaults, linkHuman, palette } from "@scenurgy/characters-pack";

/** @param height - Test stature in metres.
 * @param femininity - Independent morphology control.
 * @returns A real bind palette, independent of the gallery camera and motion pack. */
async function actor(height: number, femininity: number) {
  const p = { ...defaults, height, femininity };
  const model = await buildGalleryProvider(charactersManifest, linkHuman, p, 2, 505, palette(p, 2));
  if (!model.rig) throw Error("No rehearsal skeleton");
  return model.rig;
}
const builder = new HumanMotionBuilder();
const freerun = humanMotion.presets.filter((p) => p.category === "Freerunning");
let reference: AssetRig;
beforeAll(async () => {
  reference = await actor(1.76, defaults.femininity);
});

/** @param a - First point. @param b - Second point. @returns Separation in metres. */
function distance(a: MotionVec, b: MotionVec) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

it.each([
  [1.76, defaults.femininity],
  [1.55, 0.69],
  [1.96, 0.12],
])("retargets every route at %s m", async (height, shape) => {
  const rig = await actor(height, shape);

  for (const { id, request } of freerun) {
    const program = builder.compile(rig, builder.decode(JSON.parse(JSON.stringify(request))));
    const count = Math.ceil(request.duration * 60);
    let previous: MotionFrame | undefined;
    let floor = Infinity,
      angular = 0,
      speed = 0;

    const warnings = new Set<string>();
    for (let i = 0; i <= count; i++) {
      const frame = program.sample((request.duration * i) / count);
      for (const message of frame.diagnostics)
        if (message.code !== "balance")
          warnings.add([message.code, message.track, message.message].join(" "));
      for (const [k, p] of frame.positions.entries()) {
        floor = Math.min(floor, p[1]);
        const prev = previous?.positions[k],
          a = previous?.rotations[k],
          b = frame.rotations[k];
        if (!prev || !a || !b) continue;
        // Compare linear speeds on the 1.76 m reference. A quaternion and
        // its negative encode the same pose, including across an inversion.
        const v = (((distance(prev, p) * count) / request.duration) * 1.76) / height;
        const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
        const rate = (2 * Math.acos(Math.min(1, Math.abs(dot))) * count) / request.duration;
        speed = Math.max(speed, v);
        angular = Math.max(angular, rate);
      }
      previous = frame;
    }
    // Same discontinuity bounds as the catalog-wide reference check.
    // A static foot hull is not a load model during flight or suspension.
    expect([...warnings], id).toEqual([]);
    expect(floor, id).toBeGreaterThan(0);
    expect(speed, id).toBeLessThan(11);
    expect(angular, id).toBeLessThan(27);
  }
});

/** @param program - A freshly bound score.
 * @param seconds - Duration in seconds.
 * @returns Stage-space probes in reference metres. No authoring helpers or
 * input curves participate in these measurements. */
function inspect(program: MotionProgram, seconds: number) {
  const frame = (phase: number) => program.sample(seconds * phase);
  const point = (phase: number, joint: string) => {
    const p = frame(phase).positions[reference.joints.findIndex((j) => j.id === joint)];
    if (!p) throw Error("Missing joint " + joint);
    return p;
  };
  const prop = (phase: number, id: string) => {
    const p = frame(phase).props.find((item) => item.id === id);
    if (!p) throw Error("Missing marker " + id);
    return p.at;
  };
  const pin = (joint: string, start: number, end: number) => {
    const first = point(start, joint);
    for (let i = 0; i <= 4; i++) {
      const phase = start + ((end - start) * i) / 4;
      expect(frame(phase).targets.some((t) => t.joint === joint && t.contact)).toBe(true);
      expect(distance(first, point(phase, joint))).toBeLessThan(0.001);
    }
  };
  return { point, prop, pin, frame };
}

/** Each take must tell a different spatial story after losing its metadata. */
const probes: Record<string, (x: ReturnType<typeof inspect>) => void> = {
  "free-gainer": ({ point, pin }) => {
    expect(point(0.39, "head")[2]).toBeLessThan(point(0.39, "hips")[2] - 0.39);
    expect(point(0.48, "hips")[1] - point(0.48, "head")[1]).toBeGreaterThan(0.55);
    expect(point(0.8, "leftFoot")[2]).toBeGreaterThan(0.95);
    pin("rightFoot", 0.71, 1);
  },
  "free-stag": ({ point }) => {
    const knee = point(0.48, "leftShin");
    expect(knee[2] - point(0.48, "leftFoot")[2]).toBeGreaterThan(0.08);
    expect(knee[2] - point(0.48, "rightFoot")[2]).toBeGreaterThan(0.84);
    expect(point(0.48, "rightHand")[2] - point(0.48, "leftHand")[2]).toBeGreaterThan(0.79);
  },
  "free-precision": ({ point, prop, pin }) => {
    expect(point(0.5, "hips")[1]).toBeGreaterThan(1.67);
    expect(point(0, "leftFoot")[0]).toBeGreaterThan(0.08);
    expect(point(1, "leftFoot")[0]).toBeLessThan(-0.08);
    for (const side of ["left", "right"]) {
      const foot = side + "Foot";
      pin(foot, 0.68, 1);
      expect(point(1, foot)[1] - prop(1, "block")[1]).toBeCloseTo(0.286, 3);
    }
  },
  "free-tic-tac": ({ point, pin, prop }) => {
    pin("leftFoot", 0.45, 0.54);
    expect(prop(0.5, "wall")[0] - point(0.5, "leftFoot")[0]).toBeCloseTo(0.111, 3);
    expect(point(0.5, "hips")[0] - point(1, "hips")[0]).toBeGreaterThan(0.88);
    expect(point(0.5, "rightFoot")[1]).toBeGreaterThan(0.47);
  },
  "free-lache": ({ point, pin, frame }) => {
    pin("rightHand", 0.05, 0.53);
    expect(point(0.53, "leftFoot")[2] - point(0.2, "leftFoot")[2]).toBeGreaterThan(1.78);
    expect(frame(0.65).targets.some((t) => t.contact)).toBe(false);
    pin("leftFoot", 0.79, 1);
    expect(point(1, "leftFoot")[2]).toBeGreaterThan(1.2);
  },
  "free-shimmy": ({ point, pin }) => {
    pin("rightHand", 0.08, 0.25);
    pin("leftHand", 0.26, 0.5);
    pin("rightHand", 0.49, 0.68);
    for (const arm of ["leftHand", "rightHand"])
      expect(point(1, arm)[0] - point(0, arm)[0]).toBeCloseTo(0.6, 3);
    expect(point(0.16, "leftHand")[1] - point(0, "leftHand")[1]).toBeGreaterThan(0.066);
  },
  "free-trolley": ({ point, prop }) => {
    expect(point(0.55, "rightHand")[2] - point(0.1, "rightHand")[2]).toBeGreaterThan(1.91);
    for (let i = 0; i < 50; i++) {
      const phase = i / 100;
      const bar = prop(phase, "crossbar");
      expect(point(phase, "leftHand")[2] - bar[2]).toBeCloseTo(-0.038, 4);
      for (const name of ["leftFoot", "rightFoot"]) {
        const foot = point(phase, name);
        if (Math.abs(foot[2] - prop(phase, "barrier")[2]) < 0.18)
          expect(foot[1]).toBeGreaterThan(0.66);
      }
    }
    expect(point(0.23, "rightFoot")[2]).toBeLessThan(1);
    expect(point(0.49, "rightFoot")[2]).toBeGreaterThan(1.7);
  },
  "free-kip": ({ point, pin, prop }) => {
    pin("rightHand", 0, 1);
    pin("leftHand", 0, 1);
    expect(point(0.39, "leftShin")[1]).toBeGreaterThan(point(0.39, "hips")[1]);
    expect(point(0.59, "head")[1] - prop(0.59, "crossbar")[1]).toBeGreaterThan(0.05);
    expect(point(0.59, "head")[1] - point(0.98, "head")[1]).toBeGreaterThan(0.41);
  },
  "free-slide": ({ point, prop }) => {
    expect(point(0.39, "rightFoot")[2]).toBeGreaterThan(prop(0.39, "shutter")[2]);
    expect(point(0.39, "head")[2]).toBeLessThan(prop(0.39, "shutter")[2]);
    expect(point(0.65, "head")[2]).toBeGreaterThan(prop(0.65, "shutter")[2]);
    for (let i = 30; i <= 70; i++) {
      const t = i / 100,
        gate = prop(t, "shutter");
      const skull = point(t, "head");
      if (Math.abs(skull[2] - gate[2]) < 0.22) expect(skull[1] + 0.16).toBeLessThan(gate[1] - 0.38);
    }
    expect(point(1, "head")[1]).toBeGreaterThan(1.52);
  },
  "free-weave": ({ point, pin, prop }) => {
    pin("rightFoot", 0, 1);
    pin("leftFoot", 0, 1);
    expect(point(0.22, "head")[0] - prop(0.22, "first")[0]).toBeGreaterThan(0.54);
    expect(point(0.48, "head")[0] - prop(0.48, "second")[0]).toBeLessThan(-0.54);
    expect(point(0.76, "head")[1] + 0.18).toBeLessThan(prop(0.76, "low")[1] - 0.06);
  },
  "free-beam": ({ point, pin }) => {
    pin("rightFoot", 0.36, 1);
    pin("leftFoot", 0, 0.36);
    expect(point(0.62, "leftFoot")[0]).toBeGreaterThan(0.56);
    expect(point(0.62, "head")[0]).toBeLessThan(-0.22);
    expect(point(1, "leftFoot")[2] - point(1, "rightFoot")[2]).toBeGreaterThan(0.39);
  },
  "free-rails": ({ point, pin }) => {
    pin("leftHand", 0, 1);
    pin("rightHand", 0, 1);
    expect(point(0.8, "hips")[1] - point(0.2, "hips")[1]).toBeGreaterThan(0.28);
    for (const foot of ["leftFoot", "rightFoot"]) {
      expect(point(0.8, foot)[2] - point(0.4, foot)[2]).toBeGreaterThan(1.46);
      expect(Math.abs(point(0.8, foot)[1] - point(0.8, "hips")[1])).toBeLessThan(0.09);
    }
  },
};

it("covers every route in the installed listing", () => {
  expect(freerun.map((p) => p.id).sort()).toEqual(Object.keys(probes).sort());
});
it.each(freerun)("$id reaches its landmarks after JSON editing", ({ id, request }) => {
  const score = builder.decode(JSON.parse(JSON.stringify(request)));
  const check = probes[id];
  if (!check) throw Error("Unmeasured take " + id);
  check(inspect(builder.compile(reference, score), score.duration));
});

it("carries both hands with a renamed live parent and releases unreachable grips", () => {
  const take = freerun.find((p) => p.id === "free-trolley");
  if (!take) throw Error("Missing trolley study");
  // Substitute an independently observed support and rearrange the declaration
  // order. Only the shared frame relationship should carry the two hands.
  const input = builder.decode(
    JSON.parse(
      JSON.stringify(take.request)
        .replaceAll('"truck"', '"lift"')
        .replaceAll('"crossbar"', '"handle"'),
    ),
  );
  const program = builder.compile(reference, {
    ...input,
    seed: 5435,
    props: [...(input.props ?? [])].reverse(),
    tracks: [...input.tracks].reverse(),
  });
  const time = input.duration * 0.4;
  const before = program.sample(time);
  const axis = before.props.find((p) => p.id === "lift")?.at;
  if (!axis) throw Error("Missing carriage");
  // The observed parent moves left and down, and turns about the vertical.
  // Relative to this parent the palms remain on opposite ends of the bar.
  const yaw = 0.23;
  const at: MotionVec = [axis[0] + 0.061, axis[1] - 0.036, axis[2] + 0.016];
  const after = program.sample(time, 1, [{ id: "lift", at, turn: [0, yaw, 0] }]);
  for (const s of [1, -1]) {
    const joint = s > 0 ? "leftHand" : "rightHand";
    const wrist = after.positions[reference.joints.findIndex((j) => j.id === joint)];
    if (!wrist) throw Error("Unbound wrist");
    const x = s * 0.255,
      z = -0.038;
    expect(
      distance(wrist, [
        at[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
        at[1] - 0.18,
        at[2] - x * Math.sin(yaw) + z * Math.cos(yaw),
      ]),
    ).toBeLessThan(0.001);
    expect(after.targets.some((t) => t.joint === joint && t.contact)).toBe(true);
  }
  const distant = program.sample(time, 2, [{ id: "lift", at: [0, 6, 0], turn: [0, 0, 0] }]);
  expect(distant.diagnostics.filter((d) => d.code === "unreachable")).toHaveLength(2);
  expect(distant.targets.some((t) => t.contact)).toBe(false);
  expect(program.sample(time)).toEqual(before);
});

it.each([
  ["free-weave", ["first", "second", "low"]],
  ["free-slide", ["shutter"]],
  ["free-trolley", ["barrier"]],
] as const)("checks joint proxy clearance through %s", (key, blockers) => {
  const score = freerun.find((p) => p.id === key)?.request;
  if (!score) throw Error("Missing take");
  const program = builder.compile(reference, score);
  // These reference obstacles are axis-aligned even in motion. Project each
  // joint centre onto the box by clamping the three signed excesses. A
  // sphere overlap can reveal an elbow or finger collision missed by a
  // head-only check. This does not bound skin or motion between samples.
  const contacts = new Set<string>();
  for (let i = 0; i <= 160; i++) {
    const f = program.sample((score.duration * i) / 160);
    for (const name of blockers) {
      const at = f.props.find((p) => p.id === name)?.at;
      const size = score.props?.find((p) => p.id === name)?.size;
      if (!at || !size) throw Error("Missing box");
      for (const [k, point] of f.positions.entries()) {
        const clearance = (axis: 0 | 1 | 2) =>
          Math.max(0, Math.abs(point[axis] - at[axis]) - size[axis] / 2);
        const radius = program.joints?.[k]?.radius;
        if (radius === undefined) throw Error("Missing link radius");
        if (Math.hypot(clearance(0), clearance(1), clearance(2)) < radius)
          contacts.add(name + " " + String(reference.joints[k]?.id));
      }
    }
  }
  expect([...contacts]).toEqual([]);
});
