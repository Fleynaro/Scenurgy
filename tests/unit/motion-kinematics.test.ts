import { describe, expect, it } from "vitest";
import {
  applyPose,
  composePoses,
  rotateVector,
  type AssetRig,
  type RigJoint,
  type MotionVec as V,
} from "@scenurgy/asset-sdk";
import {
  Kinematics,
  type Control,
  compileGait,
  footfall,
  euler,
  inverse,
  multiply,
  slerp,
  solveLinks,
  type Chain,
} from "@scenurgy/animations-pack/kinematics";

/** @param a - Measured world point. @param b - Reference world point.
 * @returns Euclidean distance in metres without relying on solver internals. */
const distance = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** @param chain - Two measured limb segments. @param goal - Relative endpoint in metres.
 * @param pole - World bend preference. @returns Achieved bend, tip and residual from
 * independent SDK forward transforms at an arbitrary translated origin. */
function replay(chain: Chain, goal: V, pole: V) {
  const { rotation, hinge, residual } = solveLinks(chain, goal, pole);
  const start: V = [-1.19, 3.7, 0.25];
  const bend = composePoses(
    { position: start, rotation },
    { position: chain.upper, rotation: hinge },
  );
  const tip = applyPose(chain.lower, bend);
  const error = distance(tip, [start[0] + goal[0], start[1] + goal[1], start[2] + goal[2]]);
  expect(distance(start, bend.position)).toBeCloseTo(Math.hypot(...chain.upper), 10);
  expect(distance(bend.position, tip)).toBeCloseTo(Math.hypot(...chain.lower), 10);
  expect(error).toBeCloseTo(residual, 9);
  return { bend: bend.position, tip, error };
}

describe("two-link geometry", () => {
  it("reaches 128 independently generated targets with skewed bind axes and unusual proportions", () => {
    for (let i = 0; i < 128; i++) {
      const a = 0.21 + 0.002 * i;
      const b = 0.32 + 0.1 * Math.cos(i);
      // Forward generation guarantees attainable radius at up to 125° flexion.
      const d = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos((2.18 * (i + 1)) / 128));
      const goal: V = [
        d * Math.sin(i) * Math.cos(i / 30),
        d * Math.sin(i) * Math.sin(i / 30),
        d * Math.cos(i),
      ];
      const chain = {
        upper: rotateVector([0, -a, 0], euler([i, 0.3, -0.4])),
        lower: rotateVector([0, -b, 0], euler([-i, 0.1, 0.2])),
        flex: 2.5,
      };
      expect(replay(chain, goal, [0, 0, 1]).error).toBeLessThan(1e-9);
    }
  });

  it("respects preferred bend sign, limits and singular endpoints without stretching", () => {
    const chain: Chain = { upper: [0, -0.3, 0], lower: [0, -0.3, 0], flex: (2 * Math.PI) / 3 };
    expect(replay(chain, [0, -0.45, 0], [0, 0, 1]).bend[2]).toBeGreaterThan(0.25);
    expect(replay(chain, [0, -0.45, 0], [0, 0, -1]).bend[2]).toBeLessThan(0.25);
    expect(replay(chain, [0, 0, 0], [0, 0, 0]).error).toBeCloseTo(0.3, 10);
    expect(replay(chain, [0, 1, 0], [0, 1, 0]).error).toBeCloseTo(0.4, 10);
    expect(replay(chain, [0, 0.4, 0], [0, 0, 1]).error).toBeLessThan(1e-9);
    expect(() => solveLinks({ ...chain, lower: [0, 0, 0] }, [1, 0, 0], [0, 0, 1])).toThrow(
      RangeError,
    );
  });

  it("keeps the native XYZ order and crosses quaternion sign changes by the shorter arc", () => {
    const quarter = euler([Math.PI / 2, Math.PI / 2, 0]);
    expect(distance(rotateVector([0, 1, 0], quarter), [1, 0, 0])).toBeLessThan(1e-12);
    expect(multiply(quarter, inverse(quarter))[3]).toBeCloseTo(1, 12);
    const half = slerp(euler([0, 0, 0]), euler([0, (-3 * Math.PI) / 2, 0]), 0.5);
    expect(distance(rotateVector([0, 0, 1], half), [Math.SQRT1_2, 0, Math.SQRT1_2])).toBeLessThan(
      1e-12,
    );
  });
});

describe("cadence-integrated gait", () => {
  it("does not move a planted ankle while turning, accelerating and changing width", () => {
    const route = compileGait(4, (t) => ({
      speed: 0.5 + 0.2 * t,
      cadence: 1.5 + 0.2 * t,
      heading: 0.35 * t,
      width: 0.14 + t * 0.02,
    }));
    const anchor = footfall(route(0.6), "right", 0.075);
    for (let i = 0; i < 140; i++) {
      const sample = footfall(route(0.4 + i / 300), "right", 0.075);
      expect(sample.contact).toBe(true);
      expect(sample.turn).toEqual(anchor.turn);
      expect(distance(sample.position, anchor.position)).toBeLessThan(1e-12);
    }
    expect(route(4).phase).toBeCloseTo(7.6, 10);
    expect(footfall(route(0.6), "right", 0.075)).toEqual(anchor);
  });
  it("places stance at consecutive stair centres and permits flight", () => {
    const stairs = compileGait(3, () => ({
      speed: 0.6,
      cadence: 2,
      stepDepth: 0.3,
      stepHeight: 0.13,
    }));
    for (let i = 0; i <= 6; i++) {
      const foot = footfall(stairs(i / 2), i % 2 ? "right" : "left", 0.075);
      expect(foot.position[1]).toBeCloseTo(0.13 * i + 0.075, 10);
      expect(foot.position[2]).toBeCloseTo(0.3 * i, 10);
      expect(foot.contact).toBe(true);
    }
    const sprint = compileGait(2, () => ({ speed: 2, cadence: 3, stance: 0.35, lift: 0.2 }));
    expect(footfall(sprint(0.5), "left", 0.07).contact).toBe(false);
    expect(footfall(sprint(0.5), "right", 0.07).contact).toBe(false);
    expect(() => compileGait(1, () => ({ cadence: 0 }))).toThrow(RangeError);
  });
});

/** @param scale - Independent stature multiplier. @returns A synthetic rig
 * without a secondary spine, displaced feet and an intentionally skewed arm. */
function fixture(scale = 1): AssetRig {
  const joints: RigJoint[] = [];
  /** @param id - Anatomical role. @param parent - Parent role or empty root.
   * @param at - Nominal rest pivot in metres. */
  function bone(id: string, parent: string, at: V) {
    joints.push({
      id,
      parent: joints.findIndex((j) => j.id === parent),
      at: [at[0] * scale, at[1] * scale, at[2] * scale],
    });
  }
  bone("hips", "", [0, 0.94, 0]);
  bone("chest", "hips", [0, 1.25, 0]);
  bone("neck", "chest", [0, 1.48, 0]);
  bone("head", "neck", [0, 1.59, 0]);
  for (const s of ["left", "right"]) {
    const x = s === "left" ? 1 : -1;
    bone(s + "Thigh", "hips", [x * 0.085, 0.94, 0]);
    bone(s + "Shin", s + "Thigh", [x * 0.08, 0.49, 0.034]);
    bone(s + "Foot", s + "Shin", [x * 0.1, 0.075, 0]);
    bone(s + "Shoulder", "chest", [x * 0.04, 1.4, 0]);
    bone(s + "UpperArm", s + "Shoulder", [x * 0.19, 1.39, 0]);
    bone(s + "Forearm", s + "UpperArm", [x * 0.22, 1.07, -0.03]);
    bone(s + "Hand", s + "Forearm", [x * 0.25, 0.82, 0.04]);
    bone(s + "ForearmRoll", s + "Forearm", [x * 0.235, 0.945, 0.005]);
  }
  return {
    joints,
    clips: [],
    channels: ["eyeLookInRight", "eyeLookOutLeft"],
    expressions: [],
    focus: { at: [0, 1.6 * scale, 0], radius: 0.1 * scale },
  };
}

describe("coupled FK and IK", () => {
  it("replays a soft motion and hard wrist contact on a rotating, nested object after an arbitrary seek", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const tracks: Control[] = [
      {
        kind: "reach",
        joint: "leftHand",
        id: "pin",
        hard: true,
        contact: true,
        target: { space: "prop", id: "peg", at: [0, 0, 0] },
      },
      {
        kind: "pose",
        id: "gesture",
        rotations: { leftUpperArm: [-0.8, 0, 0.44], rightShin: [3, 0, 0] },
      },
      { kind: "gaze", id: "focus", target: { space: "world", at: [0.5, 1.6, 1] } },
    ];
    const sample = () =>
      solver.solve({
        time: 0.7,
        tracks,
        props: [
          {
            id: "peg",
            shape: "box",
            size: [0.03, 0.08, 0.08],
            color: "#fff",
            target: { space: "prop", id: "base", at: [0, 0, 0.1] },
          },
          {
            id: "base",
            shape: "box",
            size: [0.15, 0.02, 0.15],
            color: "#fff",
            target: { space: "world", at: [0.15, 1.23, 0.37] },
            turn: [0, Math.PI / 2, 0],
          },
          {
            id: "ring",
            shape: "ring",
            size: [0.04, 0.01, 0.04],
            color: "#000",
            target: { space: "joint", id: "leftHand", at: [0, 0, 0] },
          },
        ],
      });
    const a = sample();
    for (const id of ["peg", "ring"]) {
      expect(
        distance(a.props.find((p) => p.id === id)?.at ?? [0, 0, 0], [0.25, 1.23, 0.37]),
      ).toBeLessThan(1e-10);
    }
    expect(a.targets.find((t) => t.id === "pin")?.contact).toBe(true);
    expect(a.face.eyeLookOutLeft).toBeGreaterThan(0);
    expect(a.diagnostics.map((x) => x.code)).toContain("joint-limit");
    solver.solve({
      time: 4,
      tracks: [{ id: "spin", kind: "root", move: [3, 1, 1], turn: [0, 2, 0] }],
    });
    expect(sample()).toEqual(a);
    expect(a.translations.every((t) => t.every((x) => x === 0))).toBe(true);
  });

  it("preserves stronger hard local poses against IK and reports the losing layer", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const pose: Control = {
      kind: "pose",
      id: "brace",
      hard: true,
      priority: 10,
      rotations: { leftUpperArm: [-0.71, 0.19, 0.44] },
    };
    const reach: Control = {
      kind: "reach",
      id: "handle",
      joint: "leftHand",
      contact: true,
      target: { space: "world", at: [0.31, 1.23, 0.31] },
    };
    const locked = solver.solve({ time: 0, tracks: [pose] });
    for (const tracks of [
      [pose, reach],
      [reach, pose],
      [{ ...reach, hard: true, priority: 9 }, pose],
    ]) {
      const f = solver.solve({ time: 0, tracks });
      expect(f.rotations).toEqual(locked.rotations);
      expect(f.targets[0]?.contact).toBe(false);
      expect(f.targets[0]?.error).toBeGreaterThan(0.03);
      expect(f.diagnostics).toContainEqual(
        expect.objectContaining({ code: "conflict", track: "handle" }),
      );
    }
    const stronger = solver.solve({
      time: 0,
      tracks: [{ ...reach, hard: true, priority: 11 }, pose],
    });
    expect(stronger.targets[0]?.contact).toBe(true);
    expect(stronger.diagnostics).toContainEqual(
      expect.objectContaining({ code: "conflict", track: "brace" }),
    );
    // Reused workspace must forget every lock when scrubbing away.
    expect(solver.solve({ time: 1, tracks: [reach] }).targets[0]?.contact).toBe(true);
  });

  it("can reach a wrist position while preserving a locked local hand and shoulder", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const wrist: V = [-0.11, 0.86, 0.22];
    const f = solver.solve({
      time: 0,
      tracks: [
        {
          kind: "pose",
          id: "fixed",
          hard: true,
          rotations: { leftHand: wrist, leftShoulder: [0, 0, 0] },
        },
        {
          kind: "reach",
          id: "turn",
          joint: "leftHand",
          turn: [0, 0, 0],
          contact: true,
          target: { space: "world", at: [0.31, 1.27, 0.48] },
        },
      ],
    });
    expect(f.rotations[rig.joints.findIndex((j) => j.id === "leftHand")]).toEqual(euler(wrist));
    expect(f.rotations[rig.joints.findIndex((j) => j.id === "leftShoulder")]).toEqual(
      euler([0, 0, 0]),
    );
    expect(f.targets[0]?.error).toBeLessThan(1e-8);
    expect(f.targets[0]?.contact).toBe(false);
    expect(f.diagnostics.map((d) => d.code)).toContain("conflict");
  });

  it("clamps accumulated flexion on the intended side of the hinge beyond a half-turn", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const bend: Control = {
      kind: "pose",
      id: "bend",
      additive: true,
      rotations: { leftShin: [2, 0, 0], rightForearm: [-2, 0, 0] },
    };
    const frame = solver.solve({ time: 1, tracks: [bend, { ...bend, id: "extra" }] });
    const shin = rig.joints.findIndex((j) => j.id === "leftShin");
    const arm = rig.joints.findIndex((j) => j.id === "rightForearm");
    expect(frame.rotations[shin]).toEqual(euler([2.59, 0, 0]));
    expect(frame.rotations[arm]).toEqual(euler([-2.46, 0, 0]));
    expect(frame.diagnostics.filter((d) => d.code === "joint-limit").map((d) => d.track)).toEqual([
      "extra",
      "extra",
    ]);
    const partial = solver.solve({
      time: 0,
      tracks: [bend, { ...bend, id: "light", weight: 0.2, mask: ["leftShin"] }],
    });
    expect(partial.diagnostics.filter((d) => d.code === "joint-limit")).toEqual([]);
    expect(partial.rotations[shin]?.[0]).toBeCloseTo(Math.sin(1.2), 10);
    expect(partial.rotations[arm]).toEqual(euler([-2, 0, 0]));
  });

  it("tests composed quaternion axes and keeps shoulder yaw continuous across a quarter-turn", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const arm = rig.joints.findIndex((j) => j.id === "leftUpperArm");
    for (const yaw of [1.56, Math.PI / 2, 1.64]) {
      const f = solver.solve({
        time: yaw,
        tracks: [
          {
            kind: "pose",
            id: "first",
            rotations: { leftUpperArm: [0, 1.5, 0], leftShin: [1.52, 0, 0] },
          },
          {
            kind: "pose",
            id: "turn",
            rotations: { leftUpperArm: [0, yaw - 1.5, 0], leftShin: [0, 0.21, 0] },
            additive: true,
          },
        ],
      });
      expect(f.rotations[arm]?.[1]).toBeCloseTo(Math.sin(yaw / 2), 10);
      // Local Y after the shin's first rotation lies almost along world Z,
      // whose range is smaller. Neither individual key exceeds its limits.
      expect(f.diagnostics.filter((d) => d.code === "joint-limit").map((d) => d.message)).toEqual([
        "leftShin exceeded its local angle range",
      ]);
    }
  });

  it("locks feet on three different proportions and preserves every parent-child distance", () => {
    const route = compileGait(4, (t) => ({
      speed: 0.88,
      cadence: 1.7,
      heading: t * 0.04,
      slope: 0.05,
    }));
    for (const k of [0.8, 1, 1.25]) {
      const rig = fixture(k),
        solver = new Kinematics(rig);
      const previous = new Map<string, V>();
      for (let i = 0; i < 70; i++) {
        const time = i / 24;
        const f = solver.solve({ time, tracks: [{ kind: "gait", id: "path", gait: route(time) }] });
        expect(f.targets.some((t) => t.contact)).toBe(true);
        for (const t of f.targets) {
          const ankle = f.positions[rig.joints.findIndex((j) => j.id === t.joint)];
          if (!ankle) throw Error("No solved ankle");
          expect(distance(ankle, t.at)).toBeLessThan(1e-8);
          const old = previous.get(t.joint);
          if (!t.contact) previous.delete(t.joint);
          else {
            if (old) expect(distance(old, ankle)).toBeLessThan(1e-8);
            previous.set(t.joint, ankle);
          }
        }
        for (const [j, bone] of rig.joints.entries()) {
          const at = f.positions[j],
            parent = f.positions[bone.parent],
            bind = rig.joints[bone.parent];
          if (at && parent && bind)
            expect(distance(parent, at)).toBeCloseTo(distance(bone.at, bind.at), 9);
        }
      }
    }
  });

  it("reports impossible, contradictory and missing constraints without fabricating contact", () => {
    const solver = new Kinematics(fixture());
    const f = solver.solve({
      time: 0,
      tracks: [
        {
          kind: "reach",
          hard: true,
          id: "a",
          joint: "rightHand",
          contact: true,
          target: { space: "actor", at: [-0.2, 1.2, 0.33] },
        },
        {
          kind: "reach",
          hard: true,
          id: "b",
          joint: "rightHand",
          contact: true,
          target: { space: "world", at: [1, 12, 3] },
        },
        {
          kind: "reach",
          id: "bad",
          joint: "leftHand",
          target: { space: "prop", id: "missing", at: [0, 0, 0] },
        },
      ],
    });
    expect(f.diagnostics.map((x) => x.code)).toEqual(
      expect.arrayContaining(["conflict", "unreachable", "missing-frame"]),
    );
    expect(f.targets.some((t) => t.contact)).toBe(false);
    expect(f.rotations.flat().every(Number.isFinite)).toBe(true);
  });
});

describe("support and twist", () => {
  it("shifts the mass over a single planted foot, preserves a hard root and reports the residual", () => {
    const solver = new Kinematics(fixture());
    const tracks: Control[] = [
      {
        id: "foot",
        kind: "reach",
        joint: "leftFoot",
        target: { space: "world", at: [0.125, 0.075, 0] },
        contact: true,
        hard: true,
      },
      {
        id: "lift",
        kind: "reach",
        joint: "rightFoot",
        target: { space: "world", at: [-0.1, 0.35, 0.2] },
      },
    ];
    const free = solver.solve({ time: 0, tracks });
    expect(free.support).toHaveLength(4);
    expect(free.center[0]).toBeGreaterThan(0.05);
    expect(free.targets.find((t) => t.id === "foot")?.error).toBeLessThan(1e-9);
    const held = solver.solve({
      time: 0,
      tracks: [...tracks, { kind: "root", id: "base", hard: true, move: [0, -0.1, 0] }],
    });
    expect(held.translations[0]).toEqual([0, -0.1, 0]);
    expect(held.diagnostics.map((d) => d.code)).toContain("balance");
  });

  it("transfers wrist roll into forearm skin while keeping a tool and its grip point fixed", () => {
    const rig = fixture(),
      solver = new Kinematics(rig);
    const at: V = [0.22, 1.19, 0.31];
    const turn: V = [-0.88, 1.13, 0.4];
    const offset: V = [0.03, -0.1, 0.01];
    const f = solver.solve({
      time: 0,
      tracks: [
        {
          kind: "reach",
          id: "grip",
          joint: "leftHand",
          target: { space: "world", at },
          turn,
          contact: true,
          hard: true,
        },
      ],
      props: [
        {
          id: "tool",
          shape: "box",
          size: [0.12, 0.04, 0.04],
          color: "#aaa",
          target: { space: "joint", id: "leftHand", at: offset },
        },
      ],
    });
    const p = f.props[0];
    if (!p) throw Error("Missing attachment");
    expect(distance(p.at, applyPose(offset, { position: at, rotation: euler(turn) }))).toBeLessThan(
      1e-9,
    );
    expect(f.targets[0]?.error).toBeLessThan(1e-9);
    const roll = f.rotations[rig.joints.findIndex((j) => j.id === "leftForearmRoll")];
    const arm = f.rotations[rig.joints.findIndex((j) => j.id === "leftForearm")];
    if (!roll || !arm) throw Error("No roll channels");
    // Recover signed twist independently on the known forearm bind direction.
    // A midpoint correction must undo exactly half the shaft's own twist.
    const spin = (q: typeof arm) =>
      2 *
      Math.atan2((0.03 * q[0] - 0.25 * q[1] + 0.07 * q[2]) / Math.hypot(0.03, 0.25, 0.07), q[3]);
    expect(Math.abs(spin(arm))).toBeGreaterThan(0.1);
    expect(spin(roll)).toBeCloseTo(-spin(arm) / 2, 10);
  });
});

describe("motion clearance", () => {
  it("moves a free wrist clear of the trunk and preserves residual evidence at an incompatible hard target", () => {
    const rig = fixture(),
      solver = new Kinematics(rig);
    const index = rig.joints.findIndex((j) => j.id === "leftHand");
    const track: Control = {
      id: "fold",
      kind: "reach",
      joint: "leftHand",
      target: { space: "world", at: [0, 1.19, 0] },
    };
    const free = solver.solve({ time: 0, tracks: [track] });
    expect(free.positions[index]?.[0]).toBeGreaterThan(0.12);
    const hard = solver.solve({ time: 0, tracks: [{ ...track, hard: true }] });
    expect(hard.diagnostics.map((d) => d.code)).toContain("collision");
    expect(hard.targets[0]?.error).toBeLessThan(1e-8);
  });

  it("uses rotated prop axes, preserves the requested marker, and ignores visual-only frames", () => {
    const rig = fixture(),
      solver = new Kinematics(rig);
    const index = rig.joints.findIndex((j) => j.id === "leftHand");
    const point: V = [0.21, 1.18, 0.321];
    const sample = (solid: boolean) =>
      solver.solve({
        time: 0,
        tracks: [
          {
            id: "inspect",
            kind: "reach",
            joint: "leftHand",
            target: { space: "world", at: point },
          },
        ],
        props: [
          {
            id: "block",
            solid,
            shape: "box",
            color: "#abc",
            size: [0.066, 0.19, 0.25],
            target: { space: "world", at: [0.21, 1.18, 0.32] },
            turn: [0, Math.PI / 2, 0],
          },
        ],
      });
    const free = sample(false),
      obstacle = sample(true);
    expect(free.targets[0]?.error).toBeLessThan(1e-9);
    expect(obstacle.targets[0]?.at).toEqual(point);
    const wrist = obstacle.positions[index];
    if (!wrist) throw Error("No wrist");
    expect(wrist[2]).toBeCloseTo(0.32 + 0.033 + (0.034 * 1.59) / 1.76, 8);
    expect(wrist[0]).toBeCloseTo(0.21, 8);
    expect(obstacle.diagnostics.some((d) => d.code === "collision")).toBe(false);
  });
});

describe("continuity through support and twist boundaries", () => {
  it("transfers weight before the second sole locks without snapping the pelvis", () => {
    const solver = new Kinematics(fixture());
    const sample = (d: number) =>
      solver.solve({
        time: 0.5 + d,
        tracks: [
          {
            id: "base",
            kind: "reach",
            joint: "rightFoot",
            target: { space: "world", at: [-0.16, 0.075, -0.01] },
            contact: true,
          },
          {
            id: "next",
            kind: "reach",
            joint: "leftFoot",
            target: { space: "world", at: [0.14, 0.075 + Math.max(0, -d), 0.04] },
            contact: d >= 0,
          },
        ],
      });
    const a = sample(-0.0001),
      b = sample(0);
    expect(a.support).toHaveLength(4);
    expect(b.support.length).toBeGreaterThan(4);
    expect(distance(a.positions[0] ?? [1, 1, 1], b.positions[0] ?? [0, 0, 0])).toBeLessThan(0.0005);
  });

  it("bounds near-extension knee speeds over swings and tread changes at high sample rates", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const route = compileGait(2, () => ({
      cadence: 1.5,
      speed: 0.525,
      stepDepth: 0.35,
      stepHeight: 0.12,
      lift: 0.15,
    }));
    let worst = 0;
    const index = rig.joints.findIndex((j) => j.id === "leftShin");
    let previous;
    for (let i = 0; i <= 480; i++) {
      const time = i / 240;
      const q = solver.solve({ time, tracks: [{ kind: "gait", id: "route", gait: route(time) }] })
        .rotations[index];
      if (!q) throw Error("Missing knee");
      if (previous) {
        const p = previous;
        const d = q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3];
        worst = Math.max(worst, 2 * Math.acos(Math.min(1, Math.abs(d))) * 240);
      }
      previous = q;
    }
    // A previous hard height clamp yielded peaks of ~35 rad/s at 240 Hz.
    expect(worst).toBeLessThan(18);
  });

  it("retains the tool orientation through a world-space full turn without a forearm twist flip", () => {
    const rig = fixture();
    const solver = new Kinematics(rig);
    const index = rig.joints.findIndex((j) => j.id === "rightForearm");
    let previous;
    for (let i = 0; i <= 360; i++) {
      const q = solver.solve({
        time: i / 60,
        tracks: [
          {
            kind: "reach",
            id: "roll",
            joint: "rightHand",
            target: { space: "world", at: [-0.24, 1.15, 0.25] },
            turn: [0, (i * Math.PI) / 180, 0],
          },
        ],
      }).rotations[index];
      if (!q) throw Error("No forearm");
      if (previous) {
        const p = previous;
        const d = q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3];
        expect(Math.abs(d)).toBeGreaterThan(0.99);
      }
      previous = q;
    }
  });
});

describe("spatial dependency scheduling", () => {
  it("solves the carrier before the other hand and eyes even when they are declared first", () => {
    const rig = fixture(),
      solver = new Kinematics(rig);
    const offset: V = [-0.36, 0, 0],
      at: V = [0.18, 1.22, 0.32];
    const follow: Control = {
      kind: "reach",
      id: "other",
      joint: "rightHand",
      contact: true,
      target: { space: "prop", id: "sleeve", at: offset },
    };
    const carry: Control = {
      kind: "reach",
      id: "base",
      joint: "leftHand",
      target: { space: "world", at },
      turn: [0, 0, 0],
    };
    const look: Control = {
      kind: "gaze",
      id: "eyes",
      target: { space: "prop", id: "sleeve", at: [0, 0, 0] },
    };
    const sample = (tracks: Control[]) =>
      solver.solve({
        time: 2,
        tracks,
        props: [
          {
            id: "bar",
            shape: "box",
            size: [0.32, 0.03, 0.03],
            color: "#333",
            target: { space: "joint", id: "leftHand", at: [0, 0, 0] },
          },
          {
            id: "sleeve",
            shape: "sphere",
            size: [0.03, 0.03, 0.03],
            color: "#555",
            target: { space: "prop", id: "bar", at: [0, 0, 0] },
          },
        ],
      });
    const a = sample([follow, look, carry]),
      b = sample([carry, look, follow]);
    expect(a.positions).toEqual(b.positions);
    expect(a.face).toEqual(b.face);
    const wrist = a.positions[rig.joints.findIndex((j) => j.id === "rightHand")];
    if (!wrist) throw Error("Missing hand");
    expect(distance(wrist, [-0.18, 1.22, 0.32])).toBeLessThan(1e-9);
    expect(distance(a.targets.find((t) => t.id === "eyes")?.at ?? [0, 0, 0], at)).toBeLessThan(
      1e-9,
    );
    expect(a.targets.find((t) => t.id === "other")?.contact).toBe(true);
  });

  it("reports mutual followers instead of certifying a stale contact", () => {
    const solver = new Kinematics(fixture());
    const f = solver.solve({
      time: 0,
      tracks: [
        {
          kind: "reach",
          id: "a",
          joint: "leftHand",
          contact: true,
          target: { space: "joint", id: "rightHand", at: [0.3, 0, 0] },
        },
        {
          kind: "reach",
          id: "b",
          joint: "rightHand",
          contact: true,
          target: { space: "joint", id: "leftHand", at: [-0.3, 0, 0] },
        },
      ],
    });
    expect(f.targets.some((t) => t.contact)).toBe(false);
    expect(f.diagnostics.filter((d) => d.code === "dependency-cycle")).toHaveLength(2);
  });
});
