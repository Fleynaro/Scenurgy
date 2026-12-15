import { describe, expect, it } from "vitest";
import type { AssetRig, GalleryModel, LocalPose, MotionFrame } from "@scenurgy/asset-sdk";
import { applyPose, composePoses, rigBuffers } from "@scenurgy/asset-sdk";
import {
  buildSequence,
  captureSoles,
  importedClips,
  retargetImported,
  sampleImported,
} from "@scenurgy/animations-clips";
import gallery from "@scenurgy/animations-clips/gallery";

const card = gallery[0];
const base = card.presets[0]?.values ?? {};

async function actor(overrides = {}, clip = "walk") {
  const model = await card.build({ ...base, lod: "mid", ...overrides, clip });
  if (!model.rig) throw new Error("Missing Studio palette");
  return { rig: model.rig, model };
}

function left(rig: AssetRig, id: string) {
  const i = rig.joints.findIndex((j) => j.id === id);
  if (i < 0) throw new RangeError(id);
  return i;
}

function xform(frame: MotionFrame, i: number) {
  const p = frame.positions[i];
  if (!p) throw new RangeError("Unmapped native character position");
  return p;
}

function distance(a: readonly number[], b: readonly number[]): number {
  return Math.hypot(...a.map((x, i) => x - (b[i] ?? NaN)));
}

function checked(model: GalleryModel) {
  return rigBuffers(model.rig, model.meshes, 40 * 1024 * 1024);
}

function renderedFloor(
  rig: AssetRig,
  model: GalleryModel,
  pose: ReturnType<typeof sampleImported>,
) {
  const palette: LocalPose[] = [];
  for (const [i, joint] of rig.joints.entries()) {
    const p = rig.joints[joint.parent]?.at ?? [0, 0, 0];
    const [x, y, z] = pose.translations[i] ?? [0, 0, 0];
    const local: LocalPose = {
      position: [joint.at[0] - p[0] + x, joint.at[1] - p[1] + y, joint.at[2] - p[2] + z],
      rotation: pose.rotations[i] ?? [0, 0, 0, 1],
    };
    const parent = palette[joint.parent];
    palette.push(parent ? composePoses(parent, local) : local);
  }
  let lower = Infinity;
  for (const { positions, skin } of model.meshes) {
    if (!skin) continue;
    for (let i = 0; i < positions.length / 3; i++) {
      const [x, y, z] = [
        positions[i * 3] ?? 0,
        positions[i * 3 + 1] ?? 0,
        positions[i * 3 + 2] ?? 0,
      ];
      if (y > 0.033) continue;
      let point = 0;
      for (let lane = 0; lane < 4; lane++) {
        const j = skin.indices[i * 4 + lane] ?? -1,
          w = skin.weights[i * 4 + lane] ?? 0;
        const bind = rig.joints[j]?.at,
          current = palette[j];
        if (w > 0 && bind && current)
          point += applyPose([x - bind[0], y - bind[1], z - bind[2]], current)[1] * w;
      }
      lower = Math.min(lower, point);
    }
  }
  if (!Number.isFinite(lower)) throw Error("Independent full-sole probe found no vertices");
  return lower;
}

describe("separate licensed imported humanoid motion", () => {
  it("declares actual distinct families and their licensed capture/author sources", () => {
    expect(importedClips).toHaveLength(45);
    expect(new Set(importedClips.map((row) => row.id)).size).toBe(importedClips.length);
    expect(importedClips.filter(({ source }) => source === "accad")).toHaveLength(22);
    expect(importedClips.filter(({ source }) => source === "quaternius")).toHaveLength(23);
    expect(
      importedClips.filter(({ phase }) => phase === "right-contact").map(({ id }) => id),
    ).toEqual(["walk", "run"]);
    expect(importedClips.filter(({ family }) => family === "turn")).toHaveLength(6);
  });

  it("retargets every selected track onto a full actual Studio model without copying donor scale", async () => {
    const { rig, model } = await actor({
      femininity: 0.18,
      height: 1.92,
      fat: 0.22,
      muscle: 0.69,
    });
    expect(checked(model).size).toBeGreaterThan(0);
    const motions = await Promise.all(importedClips.map(({ id }) => retargetImported(rig, id)));
    for (const motion of motions) {
      const { clip } = motion;
      expect(clip.tracks).toHaveLength(rig.joints.length);
      const frame = sampleImported(rig, motion, clip.duration * 0.53);
      expect(frame.rotations.every((q) => Math.abs(Math.hypot(...q) - 1) < 1e-6)).toBe(true);
      expect(frame.translations[0]?.[0]).toBe(0);
      expect(frame.translations[0]?.[2]).toBe(0);
      expect(checked({ ...model, rig: { ...rig, clips: [clip] } }).size).toBeGreaterThan(0);
    }
  });

  it("preserves each actual sculpt's segment lengths through forward kinematics and excludes ground teleport", async () => {
    const builds = await Promise.all([
      actor({ femininity: 0, height: 1.98, fat: 0.19, muscle: 0.72 }),
      actor({ femininity: 1, height: 1.57, fat: 0.71, muscle: 0.2 }),
    ]);
    for (const { rig } of builds) {
      const sequence = buildSequence(rig, [
        { at: 0, motion: await retargetImported(rig, "running-leap") },
      ]);
      for (const t of [0, 0.35, 0.57, 0.83, 1.2, 1.6]) {
        const frame = sequence.sample(t);
        for (const [i, j] of rig.joints.entries()) {
          const p = rig.joints[j.parent];
          if (p)
            expect(distance(xform(frame, i), xform(frame, j.parent))).toBeCloseTo(
              distance(j.at, p.at),
              5,
            );
        }
        expect(xform(frame, 0)[0]).toBeCloseTo(rig.joints[0]?.at[0] ?? NaN, 7);
        expect(xform(frame, 0)[2]).toBeCloseTo(rig.joints[0]?.at[2] ?? NaN, 7);
      }
      const y = [0, 0.35, 0.57, 0.83, 1.2, 1.6].map((t) => xform(sequence.sample(t), 0)[1]);
      expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(0.24);
    }
  });

  it("provides real measured cycle phases, native travel options and distinct turn directions", async () => {
    const { rig } = await actor();
    const [walk, run, leftTurn, rightTurn] = await Promise.all([
      retargetImported(rig, "walk"),
      retargetImported(rig, "run"),
      retargetImported(rig, "walk-left", { travel: "preview" }),
      retargetImported(rig, "walk-right", { travel: "preview" }),
    ]);
    for (const leg of [walk, run]) {
      expect(leg.trajectory(leg.clip.duration)[2]).toBeGreaterThan(0.9);
      expect(leg.donorContact(0)).toContain("right");
      expect(
        [...Array(21).keys()].some((i) =>
          leg.donorContact((i / 20) * leg.clip.duration).includes("left"),
        ),
      ).toBe(true);
    }
    expect(run.clip.duration).toBeLessThan(walk.clip.duration);
    expect(leftTurn.descriptor.turnDegrees).toBeGreaterThan(50);
    expect(rightTurn.descriptor.turnDegrees).toBeLessThan(-50);
    expect(
      Math.abs(
        sampleImported(rig, leftTurn, leftTurn.clip.duration, false).translations[0]?.[0] ?? 0,
      ),
    ).toBeGreaterThan(0.4);
  });

  it("clips Blend walk→run continuously, matches support phase, and layers an upper-body pose without moving legs", async () => {
    const { rig } = await actor();
    const [walk, run, pulse] = await Promise.all([
      retargetImported(rig, "walk"),
      retargetImported(rig, "run"),
      retargetImported(rig, "stage-prop-pulse"),
    ]);
    const cues = [
      { at: 0, motion: walk },
      { at: 1.012, motion: run, speed: 1.09, blend: 0.2, matchGait: true },
    ];
    const base = buildSequence(rig, cues),
      layered = buildSequence(rig, cues, [{ cue: { at: 1.4, motion: pulse }, duration: 0.9 }]);
    const before = base.sample(1.0119),
      after = base.sample(1.0121);
    const shoe = left(rig, "rightFoot"),
      hand = left(rig, "leftHand");
    expect(distance(xform(before, shoe), xform(after, shoe))).toBeLessThan(0.003);
    expect(distance(xform(before, hand), xform(after, hand))).toBeLessThan(0.003);
    const a = base.sample(1.72),
      b = layered.sample(1.72);
    expect(xform(a, shoe)).toEqual(xform(b, shoe));
    expect(distance(xform(a, hand), xform(b, hand))).toBeGreaterThan(0.07);
    expect(layered.sample(1.40001).rotations[hand]?.[3]).toBeCloseTo(
      base.sample(1.40001).rotations[hand]?.[3] ?? NaN,
      5,
    );
    expect(base.sample(1.73)).toEqual(base.sample(1.73));
  });

  it("wraps a measured gait without a pose jump and clamps an authored one-shot", async () => {
    const { rig } = await actor();
    const [walk, pulse] = await Promise.all([
      retargetImported(rig, "walk"),
      retargetImported(rig, "stage-prop-pulse"),
    ]);
    const a = sampleImported(rig, walk, walk.clip.duration - 1e-6);
    const b = sampleImported(rig, walk, walk.clip.duration + 1e-6);
    const sameOrientation = a.rotations.every((q, i) => {
      const p = b.rotations[i];
      return p && Math.abs(q.reduce((s, x, k) => s + x * (p[k] ?? 0), 0)) > 0.999999;
    });
    expect(sameOrientation).toBe(true);
    expect(sampleImported(rig, pulse, pulse.clip.duration + 111)).toEqual(
      sampleImported(rig, pulse, pulse.clip.duration),
    );
  });

  it("keeps the matte prop bound to the actual hand; the indicator pulse is purely visual", async () => {
    const { rig, model } = await actor({ femininity: 0.84, height: 1.65 }, "stage-prop-pulse");
    const hand = left(rig, "leftHand");
    const props = model.meshes.filter(({ part }) => part === "stage-prop");
    expect(props).toHaveLength(2);
    for (const draw of props) expect(draw.skin?.indices[0]).toBe(hand);
    expect(checked(model).size).toBeGreaterThan(0);
    const motion = await retargetImported(rig, "stage-prop-pulse");
    const only = buildSequence(rig, [{ at: 0, motion }]);
    const glowing = only.sample(0.4 * motion.clip.duration);
    expect(glowing.props[0]?.at).toEqual(xform(glowing, hand));
    expect(glowing.props[0]?.emission).toBeGreaterThan(0.5);
    expect(glowing.events).toEqual([]);
    expect(only.sample(motion.clip.duration).props[0]?.emission).toBe(0);
  });

  it("rejects missing IDs, stale actor palettes and timestamps", async () => {
    const first = await actor();
    const other = await actor({ height: 1.55, femininity: 1 });
    await expect(retargetImported(first.rig, "made-up")).rejects.toThrow("Unknown imported motion");
    const walk = await retargetImported(first.rig, "walk");
    expect(() => sampleImported(other.rig, walk, 0)).toThrow("palette must match");
    expect(() => buildSequence(other.rig, [{ at: 0, motion: walk }])).toThrow("foreign actor");
    expect(() => sampleImported(first.rig, walk, Infinity)).toThrow("finite");
  });
  it("fits actual sole support across full pilot clips without moving the airborne pose or trajectory", async () => {
    const builds = await Promise.all([
      actor({ height: 1.92, femininity: 0.15, fat: 0.22, muscle: 0.68 }),
      actor({ height: 1.58, femininity: 0.92, fat: 0.72, muscle: 0.2 }),
    ]);
    for (const { rig, model } of builds) {
      const profile = captureSoles(rig, model.meshes);
      let supported = 0,
        airborne = 0,
        largestContactLift = 0,
        minFitted = 0,
        minRaw = 0;
      for (const id of ["walk", "run", "walk-left", "running-leap", "crouch-recover"]) {
        const [raw, fitted] = await Promise.all([
          retargetImported(rig, id, { travel: "preview" }),
          retargetImported(rig, id, { travel: "preview", ground: profile }),
        ]);
        for (let i = 0; i < fitted.descriptor.frames; i++) {
          const t = (raw.clip.duration * i) / (fitted.descriptor.frames - 1);
          const a = sampleImported(rig, raw, t, false),
            b = sampleImported(rig, fitted, t, false);
          const [cx, cy, cz] = b.translations[0] ?? [0, 0, 0];
          const [x, y, z] = a.translations[0] ?? [0, 0, 0];
          expect(cx).toBe(x);
          expect(cz).toBe(z);
          expect(fitted.trajectory(t)).toEqual(raw.trajectory(t));
          const support = fitted.donorSupport(t);
          const gain = Math.max(...support),
            lift = fitted.calibratedLift(t);
          if (gain > 0.95) {
            supported++;
            largestContactLift = Math.max(largestContactLift, Math.abs(lift));
            expect(Math.abs(lift)).toBeLessThanOrEqual(0.141);
            minFitted = Math.min(minFitted, renderedFloor(rig, model, b));
            minRaw = Math.min(minRaw, renderedFloor(rig, model, a));
          }
          if (gain === 0) {
            airborne++;
            expect(cy).toBeCloseTo(y, 9);
            expect(lift).toBeCloseTo(0, 9);
          }
        }
      }
      expect(supported).toBeGreaterThan(180);
      expect(airborne).toBeGreaterThan(9);
      expect(largestContactLift).toBeGreaterThan(0.025);
      expect(minFitted).toBeGreaterThan(minRaw + 0.035);
      expect(minFitted).toBeGreaterThan(-0.032);
    }
  });
});
