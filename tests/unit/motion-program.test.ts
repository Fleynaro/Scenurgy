import type { AssetRig, MotionRequest } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import manifest from "@scenurgy/animations-pack/manifest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import { installGenerationPacks } from "@scenurgy/generation/installation";

const rig: AssetRig = {
  joints: [
    { id: "base", parent: -1, at: [0, 1, 0] },
    { id: "limb", parent: 0, at: [0.2, 1.5, 0] },
    { id: "hinge", parent: 1, at: [0.2, 1.2, 0] },
    { id: "handle", parent: 2, at: [0.2, 0.93, 0.04] },
  ],
  clips: [],
  focus: { at: [0, 1, 0], radius: 0.2 },
  channels: ["jawOpen", "tongueOut"],
  expressions: [],
};
const roles = { hips: "base", leftUpperArm: "limb", leftForearm: "hinge", leftHand: "handle" };
const request: MotionRequest = {
  version: 1,
  seed: 143,
  duration: 3,
  roles,
  events: [{ id: "sound", time: 1 }],
  props: [
    {
      id: "moving",
      shape: "box",
      color: "#ffffff",
      size: [0.1, 0.1, 0.1],
      target: {
        space: "world",
        at: [
          0.3,
          1.32,
          {
            keys: [
              [0, 0.25],
              [1, 0.42],
            ],
          },
        ],
      },
    },
  ],
  tracks: [
    {
      kind: "speech",
      id: "reply",
      sync: "sound",
      cues: [
        { time: 0.15, viseme: "TH" },
        { time: 0.27, viseme: "AA" },
      ],
    },
    {
      kind: "reach",
      id: "lock",
      target: { space: "prop", id: "moving", at: [0, 0, 0] },
      joint: "leftHand",
      contact: true,
      hard: true,
    },
    {
      kind: "cycle",
      id: "arm",
      joint: "leftUpperArm",
      amplitude: [0.7, 0, 0],
      frequency: { range: [1, 2] },
    },
  ],
};

it("retargets an unseen moving support with independent speech, marker and interference", async () => {
  const [builder] = await installGenerationPacks([manifest]).motions();
  expect(builder).toBe(humanMotion);
  const score = humanMotion.compile(rig, request);
  const second = new HumanMotionBuilder().compile(rig, structuredClone(request));
  const dental = score.sample(1.15);
  expect(dental.face.tongueOut).toBeCloseTo(0.38);
  expect(score.sample(1.27).face.jawOpen).toBeCloseTo(0.72);
  expect(score.sample(0.5).events).toEqual([]);
  expect(score.sample(1.15)).toEqual(dental);
  for (let i = 0; i <= 100; i++) {
    const t = i * 0.03;
    const frame = score.sample(t);
    expect(frame.targets[0]?.contact).toBe(true);
    expect(frame.targets[0]?.error).toBeLessThan(1e-6);
    expect(frame.positions[3]?.[2]).toBeCloseTo(frame.props[0]?.at[2] ?? 0, 6);
    expect(frame).toEqual(second.sample(t));
  }
  expect(() => score.sample(NaN)).toThrow();
  expect(() => humanMotion.compile(rig, { ...request, roles: { hips: "missing" } })).toThrow();
});
it("applies timed layers on partial rigs and reports unresolved channels", () => {
  const source: MotionRequest = {
    ...request,
    tracks: [
      { kind: "face", id: "jaw", channels: { jawOpen: 0.3, missing: 0.7 } },
      {
        kind: "face",
        id: "pin",
        channels: { jawOpen: 1 },
        weight: 0.5,
        priority: 10,
        duration: 1,
        repeat: 2,
        hold: true,
      },
      { kind: "pose", id: "posture", rotations: { leftHand: [0, 0.5, 0] }, fadeIn: 1 },
    ],
  };
  const p = humanMotion.compile(rig, source);
  expect(p.sample(2).face.jawOpen).toBeCloseTo(0.65);
  expect(p.sample(0).diagnostics[0]?.code).toBe("missing-channel");
  expect(p.sample(0.5).rotations[3]).not.toEqual(p.sample(0).rotations[3]);
});

it("takes one-shot part observations without poisoning random access or rescaling prop windows", () => {
  const program = humanMotion.compile(rig, {
    ...request,
    props: request.props?.map((p) => ({ ...p, start: 1, duration: 1 })) ?? [],
  });
  const first = program.sample(0.5),
    last = program.sample(2);
  expect(first.props[0]?.at[2]).toBe(0.25);
  expect(last.props[0]?.at[2]).toBe(0.42);
  const live = program.sample(0.5, 2, [
    { id: "moving", at: [0.31, 1.38, 0.34], turn: [0, 0.5, 0] },
  ]);
  expect(live.targets[0]?.at).toEqual([0.31, 1.38, 0.34]);
  expect(live.targets[0]?.contact).toBe(true);
  expect(program.sample(0.5)).toEqual(first);
  expect(() => program.sample(1, 0, [{ id: "lost", at: [0, 0, 0], turn: [0, 0, 0] }])).toThrow(
    /observed/,
  );
});

it("alters a free posture without displacing the same constrained wrist", () => {
  const a = humanMotion.compile(rig, request),
    b = humanMotion.compile(rig, {
      ...request,
      tracks: [
        ...request.tracks,
        { id: "colour", kind: "style", energy: 1, tension: 0.91, fatigue: 0.52 },
      ],
    });
  expect(b.sample(1).targets[0]?.contact).toBe(true);
  expect(a.sample(1).positions[3]?.[2]).toBeCloseTo(b.sample(1).positions[3]?.[2] ?? NaN);
  const free = humanMotion.compile(rig, {
    ...request,
    tracks: [{ id: "rest", kind: "style", energy: 1, tension: 0.7 }],
  });
  expect(free.sample(0.5).rotations[2]).not.toEqual([0, 0, 0, 1]);
});

it("leaves explicit eyelids and brows alone when secondary layers contribute nothing", () => {
  const player = humanMotion.compile(
    { ...rig, channels: ["eyeBlinkLeft", "browInnerUp"] },
    {
      version: 1,
      duration: 5,
      seed: 84,
      roles,
      tracks: [
        { kind: "face", id: "resting", channels: { eyeBlinkLeft: 0.74, browInnerUp: 0.44 } },
        { kind: "breath", id: "air", blink: 0 },
        { kind: "speech", id: "pause", gesture: 0, cues: [{ time: 1, viseme: "rest" }] },
      ],
    },
  );
  for (const lod of [0, 1, 2] as const)
    for (let tick = 0; tick <= 100; tick++)
      expect(player.sample(tick / 20, lod).face).toEqual({ eyeBlinkLeft: 0.74, browInnerUp: 0.44 });
});

it("integrates a locomotion envelope into speed without rewinding travel on release", () => {
  const walk = humanMotion.compile(rig, {
    version: 1,
    duration: 4,
    seed: 2,
    roles,
    tracks: [{ kind: "gait", id: "walk", speed: 1, cadence: 2, fadeOut: 1 }],
  });
  expect(walk.sample(4).positions[0]?.[2]).toBeCloseTo(3.5, 5);
  expect(walk.sample(3.5).positions[0]?.[2]).toBeGreaterThan(3.25);
  expect(walk.sample(3).positions[0]?.[2]).toBeCloseTo(3, 5);
  const programme = humanMotion.compile(rig, request);
  expect(() =>
    programme.sample(0, 0, [{ id: "moving", at: [1e300, 1e300, 1e300], turn: [0, 0, 0] }]),
  ).toThrow(/observed/);
});

it("keeps partner props local and opposite fades independent under seeking and live placement", () => {
  const source = request.props?.[0];
  if (!source) throw Error("missing prop");
  const lamp = {
    ...source,
    opacity: {
      keys: [
        [0, 0],
        [1, 1],
      ] as const,
    },
    emission: 2,
    start: 1,
    duration: 1,
  };
  const nested = {
    ...request,
    props: [
      {
        ...lamp,
        opacity: {
          keys: [
            [0, 1],
            [1, 0],
          ] as const,
        },
      },
    ],
  };
  const program = humanMotion.compile(
    rig,
    humanMotion.decode({
      ...request,
      props: [lamp, { ...source, id: "peer", shape: "actor", actor: nested }],
    }),
  );
  const early = program.sample(0.2);
  const late = program.sample(2.5, 0, [{ id: lamp.id, at: [0.1, 1.4, 0.1], turn: [0, 0, 0] }]);
  expect(late.props[0]).toMatchObject({ opacity: 1, emission: 2, at: [0.1, 1.4, 0.1] });
  expect(late.props[1]?.actorPose?.props[0]).toMatchObject({
    opacity: 0,
    emission: 2,
    at: [0.3, 1.32, 0.42],
  });
  expect(early.props[1]?.actorPose?.props[0]?.opacity).toBe(1);
  expect(program.sample(1.5).props[0]?.opacity).toBeCloseTo(0.5);
  expect(program.sample(0.2)).toEqual(early);
  for (const fields of [{ solid: true }, { shape: "actor" }, { emission: 4.01 }, { opacity: -0.1 }])
    expect(() => humanMotion.decode({ ...request, props: [{ ...lamp, ...fields }] })).toThrow();
});

it("joins a moving observation to a solved bone without feeding the span back into FK", () => {
  const p = request.props?.[0];
  if (!p) throw Error("missing source");
  const tether = {
    ...p,
    id: "elastic",
    shape: "cylinder",
    target: { space: "prop", id: p.id, at: [0, 0.1, 0] },
    end: { space: "joint", id: "leftHand", at: [0, 0, 0] },
  };
  const program = humanMotion.compile(rig, humanMotion.decode({ ...request, props: [tether, p] }));
  const frame = program.sample(1, 0, [{ id: p.id, at: [0.32, 1.23, 0.36], turn: [0, 0, 0] }]);
  expect(frame.props[0]?.end).toEqual(frame.positions[3]);
  expect(frame.props[0]?.at[1]).toBeCloseTo(1.33);
  for (const bad of [
    { shape: "ring" },
    { turn: [0, 0, 0] },
    { solid: true },
    { end: { space: "prop", id: "unknown", at: [0, 0, 0] } },
  ])
    expect(() => humanMotion.decode({ ...request, props: [{ ...tether, ...bad }, p] })).toThrow();
});

it("pins an off-centre point in a rotated parent frame and accepts measured centres", () => {
  // Hang a panel by its left edge under a turning mount. A child on the
  // right edge must turn about the hinge even when declared before it.
  const panel = {
    id: "panel",
    shape: "box",
    color: "#552299",
    size: [0.8, 0.2, 0.1],
    target: { space: "prop", id: "stand", at: [0, 0.4, 0] },
    pivot: [-0.4, 0, 0],
    turn: [
      0,
      0,
      {
        keys: [
          [0, 0],
          [1, Math.PI / 2],
        ],
      },
    ],
  } as const;
  const score: MotionRequest = {
    version: 1,
    duration: 1,
    seed: 78,
    roles,
    tracks: [],
    props: [
      {
        ...panel,
        id: "tab",
        pivot: [0, 0, 0],
        turn: [0, 0, 0],
        target: { space: "prop", id: "panel", at: [0.4, 0, 0] },
      },
      panel,
      {
        ...panel,
        id: "stand",
        pivot: [0, 0, 0],
        turn: [0, Math.PI / 2, 0],
        target: { space: "world", at: [1, 1, 1] },
      },
    ],
  };
  const program = new HumanMotionBuilder().compile(rig, score);
  const open = program.sample(1);
  expect(open.props[0]?.at[1]).toBeCloseTo(2.2, 8);
  expect(open.props[0]?.at[2]).toBeCloseTo(1, 8);
  expect(program.sample(0).props[0]?.at[2]).toBeCloseTo(0.2, 8);
  const measured = program.sample(1, 0, [{ id: "panel", at: [1, 1, 1], turn: [0, 0, 0] }]);
  expect(measured.props[0]?.at).toEqual([1.4, 1, 1]);
  expect(program.sample(1)).toEqual(open);
  for (const pivot of [
    [1, 0],
    [0, Infinity, 0],
    [0, 0, 10001],
  ]) {
    expect(() =>
      humanMotion.decode({ ...score, props: [{ ...panel, pivot }, score.props?.[2]] }),
    ).toThrow();
  }
  expect(() =>
    humanMotion.decode({
      ...score,
      props: [{ ...panel, shape: "cylinder", end: panel.target }, score.props?.[2]],
    }),
  ).toThrow(/span/i);
});
