import { expect, test } from "vitest";
import {
  animalMotions,
  animalRig,
  locomotionClips,
  quadruped,
} from "@scenurgy/animations-pack/animals";
import gallery from "@scenurgy/animals-pack/gallery";
import {
  composePoses,
  type AssetRig,
  type LocalPose,
  type MotionFrame,
  type MotionTrack,
  type MotionVec,
} from "@scenurgy/asset-sdk";

/** @param id - Real Models registration. Use each builder's validated defaults,
 * including whichever landmarks exist at this LOD, rather than toy chains. */
async function actor(id: string) {
  const card = gallery.find((c) => c.id === id);
  if (!card) throw Error("Missing " + id);
  const model = await card.build({ ...card.presets[0]?.values, lod: "mid" });
  const rig = model.rig;
  if (!rig) throw Error("Missing rig");
  const motion = animalMotions.find((m) => m.supportsRig(rig));
  if (!motion) throw Error("No motion");
  return { rig, motion };
}

/** @param rig - Parent-first rest points. @param frame - Solver output.
 * @returns Independent forward kinematics from exactly the local keys sent
 * to the renderer. Do NOT use frame.positions or frame.support as an oracle. */
function fk(rig: AssetRig, frame: Pick<MotionFrame, "translations" | "rotations">) {
  const transforms: LocalPose[] = [];
  const result = new Map<string, LocalPose>();
  for (const [index, joint] of rig.joints.entries()) {
    const translation = frame.translations[index],
      rotation = frame.rotations[index],
      parent = rig.joints[joint.parent],
      transform = transforms[joint.parent];
    if (!translation || !rotation) throw Error("Missing key");
    const local: LocalPose = {
      position: [
        joint.at[0] - (parent?.at[0] ?? 0) + translation[0],
        joint.at[1] - (parent?.at[1] ?? 0) + translation[1],
        joint.at[2] - (parent?.at[2] ?? 0) + translation[2],
      ],
      rotation,
    };
    const pose = transform ? composePoses(transform, local) : local;
    transforms.push(pose);
    result.set(joint.id, pose);
  }
  return result;
}

/** @param samples - Measured samples in metres or radians. */
const span = (samples: number[]) => Math.max(...samples) - Math.min(...samples);
const clock = (x: number) => x - Math.floor(x);

for (const species of ["horse", "dog", "ruminant", "felid", "crocodilian", "bird"]) {
  test(
    species + " transfers weight across the trunk without moving stance anchors off the belt",
    async () => {
      const { rig, motion } = await actor(species);
      const index = (id: string) => rig.joints.findIndex((j) => j.id === id);
      const feet = rig.joints.filter((j) => j.id.endsWith("Foot"));
      const legs = rig.joints.filter((j) => /^(?:left|right)(?:Fore|Hind|Leg)$/u.test(j.id));
      const height = legs.reduce((sum, j) => sum + j.at[1], 0) / legs.length;
      const clips = locomotionClips(rig);
      for (const preset of motion.presets) {
        const { request } = preset;
        const step = request.tracks.find((t) => t.kind === "gait");
        if (!step || typeof step.cadence !== "number") continue;
        const clip = clips.find((c) => c.id === preset.id);
        const root = clip?.tracks.find((t) => t.joint === index("root"));
        if (!root?.translations) throw Error("Missing native trunk motion");
        const program = motion.compile(rig, request);
        const x: number[] = [],
          y: number[] = [],
          pitch: number[] = [],
          nod: number[] = [];
        let minSupport = Infinity,
          maxError = 0;
        const stance = Number(step.stance ?? 0.6),
          speed = Number(step.speed ?? 0.48);
        for (let i = 0; i < 128; i++) {
          // Deliberately sample AWAY from clip keys and phase boundaries.
          const time = (i + 0.31) / 128 / step.cadence;
          const frame = program.sample(time),
            body = fk(rig, frame);
          expect(frame.diagnostics).toEqual([]);
          x.push(frame.center[0]);
          y.push(frame.center[1]);
          pitch.push(frame.rotations[index("root")]?.[0] ?? NaN);
          nod.push(frame.rotations[index("neck")]?.[0] ?? NaN);
          let planted = 0;
          for (const { id, at } of feet) {
            const phase = clock(
              time * step.cadence +
                (id.includes("Fore") ? Number(step.swing) : 0) +
                (id.startsWith("right") ? 0.5 : 0),
            );
            if (phase > stance) continue;
            const sole = body.get(id);
            if (!sole) throw Error("No ankle");
            // A rigid shoe is LEVEL in stance, not just touching at one point.
            const z = at[2] + ((height * speed) / step.cadence) * (stance / 2 - phase);
            maxError = Math.max(
              maxError,
              Math.abs(sole.position[0] - at[0]),
              Math.abs(sole.position[1] - at[1]),
              Math.abs(sole.position[2] - z),
              Math.abs(1 - Math.abs(sole.rotation[3])),
            );
            planted++;
          }
          minSupport = Math.min(minSupport, planted);
          expect(frame.support).toHaveLength(planted);
        }
        expect(maxError, preset.id).toBeLessThan(1e-8);
        expect(minSupport).toBe(stance < 0.5 ? 0 : feet.length / 2);
        expect(span(x)).toBeGreaterThan(0.003 * height);
        expect(span(y)).toBeGreaterThan(0.003 * height);
        expect(span(pitch)).toBeGreaterThan(0.002);
        expect(span(nod)).toBeGreaterThan(0.002);
        expect(span([...root.translations.filter((_, i) => i % 3 === 1)])).toBeGreaterThan(
          0.003 * height,
        );
        // Both packed endpoints must join, including any optional spine rings.
        for (const track of clip?.tracks ?? []) {
          for (const key of [track.rotations, track.translations]) {
            if (!key) continue;
            const n = key === track.rotations ? 4 : 3;
            for (let k = 0; k < n; k++)
              expect(Math.abs((key[k] ?? NaN) - (key[key.length - n + k] ?? NaN))).toBeLessThan(
                1e-6,
              );
          }
        }
      }
    },
  );
}

test("an unseen reversing partial gait composes with later travel, yaw and facial edits", async () => {
  const { rig, motion } = await actor("horse");
  const gait: MotionTrack = {
    kind: "gait",
    id: "reverse",
    speed: -0.39,
    lift: 0.1,
    cadence: 1.25,
    swing: 0.285,
    stance: 0.68,
    weight: 0.57,
    fadeIn: 0.25,
    fadeOut: 0.25,
  };
  const turn: MotionTrack = {
    kind: "root",
    id: "drift",
    move: [1, 0, 2],
    turn: [0, Math.PI / 2, 0],
  };
  const play = (...tracks: MotionTrack[]) =>
    motion.compile(rig, { version: 1, duration: 1.6, seed: 779, tracks });
  const basic = play(gait),
    moving = play(gait, turn, { kind: "face", id: "look", channels: { eyeBlinkLeft: 0.54 } });
  const origin = rig.joints[0]?.at;
  if (!origin) throw Error("No trunk");
  for (const t of [0.15, 1.49, 0.41, 0.99, 0.15]) {
    const base = basic.sample(t),
      result = moving.sample(t);
    expect(result.support.length).toBeGreaterThanOrEqual(2);
    expect(result.face.eyeBlinkLeft).toBe(0.54);
    for (const [i, v] of base.positions.entries()) {
      expect(result.positions[i]?.[0]).toBeCloseTo(origin[0] + 1 + v[2] - origin[2], 8);
      expect(result.positions[i]?.[1]).toBeCloseTo(v[1], 8);
      expect(result.positions[i]?.[2]).toBeCloseTo(origin[2] + 2 - v[0] + origin[0], 8);
    }
  }
  expect(moving.sample(0.62).positions).toEqual(play(turn, gait).sample(0.62).positions);
  const airborne = play(gait, { ...turn, move: [0, 0.5, 0] }).sample(0.62);
  expect(airborne.support).toHaveLength(0);
  const impossible = play({ ...gait, speed: 10, cadence: 0.1, weight: 1 }).sample(0.45);
  expect(impossible.diagnostics.some((d) => d.code === "strideLimit")).toBe(true);
  expect(impossible.support.length).toBeLessThan(2);
});

test("an optional rib and croup twist does not disturb contacts or rewrite retained v1 clips", async () => {
  const { rig, motion } = await actor("horse");
  // An independent binder can supply either optional actuator. Avoid
  // requiring a particular production anatomy revision to test the contract.
  const extra = ["pelvis", "chest"].flatMap((id, i) =>
    rig.joints.some((j) => j.id === id)
      ? []
      : [{ id, parent: 0, at: [0, 1.1, i - 0.5] as MotionVec }],
  );
  const preview = { ...rig, joints: [...rig.joints, ...extra] };
  const registered = animalRig(
    preview.joints,
    preview.stature ?? 1,
    preview.focus.radius,
    quadruped,
  );
  const walk = motion.presets.find((p) => p.id === "walk");
  if (!walk) throw Error("No walk");
  const enhanced = locomotionClips(registered).find((c) => c.id === "walk");
  const original = registered.clips.find((c) => c.id === "walk");
  if (!enhanced || !original) throw Error("No native walk");
  for (const id of ["root", "chest", "pelvis", "neck"]) {
    const joint = registered.joints.findIndex((j) => j.id === id);
    expect(original.tracks.some((t) => t.joint === joint)).toBe(false);
    const stream = enhanced.tracks.find((t) => t.joint === joint)?.rotations;
    expect(stream?.some((v, i) => i % 4 !== 3 && Math.abs(v) > 0.002)).toBe(true);
  }
  const a = motion.compile(rig, walk.request),
    b = motion.compile(preview, walk.request);
  for (let i = 0; i < 16; i++) expect(a.sample(i / 16).support).toEqual(b.sample(i / 16).support);
});

test("scaled bind rigs keep authored cyclic phase and supported feet across 128 nonpreset scores", async () => {
  const { rig, motion } = await actor("dog");

  const baseline = motion
    .compile(rig, {
      version: 1,
      duration: 1,
      seed: 24,
      tracks: [{ id: "rest", kind: "gait", speed: 0, lift: 0 }],
    })
    .sample(0.43);
  expect(baseline.translations[0]).toEqual([0, 0, 0]);
  expect(
    baseline.positions
      .flat()
      .every((x, i) => Math.abs(x - (rig.joints[Math.floor(i / 3)]?.at[i % 3] ?? NaN)) < 1e-9),
  ).toBe(true);
  for (let n = 0; n < 128; n++) {
    const scale = 0.18 + 2.8 * clock(0.61803 * n);
    const resized = {
      ...rig,
      joints: rig.joints.map((j) => ({
        ...j,
        at: [j.at[0] * scale, j.at[1] * scale, j.at[2] * scale] as const,
      })),
    };
    // Frequency sweeps integrate to one step per second. Mirrored
    // velocities, differing duty factors and constrained wrist heights
    // exercise both fade geometry and the reach cap.
    const cadence = 0.85 + 0.3 * clock(n * 0.37);
    const track: MotionTrack = {
      id: "search",
      kind: "gait",
      cadence: {
        keys: [
          [0, cadence],
          [1, 2 - cadence],
        ],
        ease: "linear",
      },
      speed: (n % 2 === 0 ? -1 : 1) * (0.16 + 0.32 * clock(n * 0.113)),
      lift: 0.07 + 0.08 * clock(n * 0.213),
      swing: 0.11 + 0.37 * clock(n * 0.179),
      weight: 0.21 + 0.78 * clock(n * 0.432),
      stance: 0.56 + 0.15 * clock(n * 0.223),
    };
    const program = motion.compile(resized, { version: 1, duration: 1, seed: n, tracks: [track] });
    const pose = program.sample(clock(n * 0.871 + 0.41));
    expect(pose.support.length).toBeGreaterThanOrEqual(2);
    expect(pose.support.every((p) => Math.abs(p[1]) < 1e-9)).toBe(true);
    expect(pose.diagnostics).toEqual([]);
  }
});
