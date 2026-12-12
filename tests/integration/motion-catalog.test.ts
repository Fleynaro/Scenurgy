import { beforeAll, expect, it } from "vitest";
import {
  applyPose,
  composePoses,
  rotateVector,
  type AssetRig,
  type GalleryMesh,
  type LocalPose,
  type MotionFrame,
  type MotionProgram,
  type MotionRequest,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { foundation, HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import {
  charactersManifest,
  defaults,
  linkHuman,
  palette,
  type Human,
} from "@scenurgy/characters-pack";

/** @param appearance - Independent morphology settings.
 * @returns The actual rig emitted by the character provider. Far geometry
 * uses the same bind joints as close detail and keeps the test inexpensive. */
async function build(appearance: Human = defaults) {
  const model = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    appearance,
    2,
    771,
    palette(appearance, 2),
  );
  if (!model.rig) throw Error("Missing gallery rig");
  return model.rig;
}
let rig: AssetRig;
let meshes: readonly GalleryMesh[];
beforeAll(async () => {
  rig = await build();
  const near = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    defaults,
    0,
    771,
    palette(defaults, 0),
  );
  expect(near.rig?.joints).toEqual(rig.joints);
  meshes = near.meshes;
});

/** @param id - Anatomical joint. @returns Its index in the reference rig. */
function index(id: string) {
  const i = rig.joints.findIndex((j) => j.id === id);
  if (i < 0) throw Error("Missing palette entry " + id);
  return i;
}

/** @param a - First point. @param b - Second point. @returns Distance in metres. */
const distance = (a: MotionVec, b: MotionVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Verify what a skinned viewer can actually render, independently of the
 * solver's reported centres. A bad root translation, reversed quaternion
 * composition or hidden telescoping bone fails even at a perfect IK target.
 * @param pose - Parent-relative deltas in the reference palette.
 * @param origin - Optional secondary actor placement.
 * @returns World poses reconstructed from the neutral hierarchy. */
function reconstruct(pose: Pick<MotionFrame, "rotations" | "translations">, origin?: LocalPose) {
  const result: LocalPose[] = [];
  for (const [i, j] of rig.joints.entries()) {
    const parent = rig.joints[j.parent],
      base = parent?.at ?? [0, 0, 0];
    const delta = pose.translations[i],
      rotation = pose.rotations[i];
    if (
      !delta ||
      !rotation ||
      Math.abs(Math.hypot(...rotation) - 1) > 1e-8 ||
      !Number.isFinite(Math.hypot(...rotation))
    )
      throw Error("Invalid rotation at " + j.id);
    if (parent && Math.hypot(...delta) > 1e-9) throw Error("Translated link " + j.id);
    const transform: LocalPose = {
      rotation,
      position: [
        j.at[0] - base[0] + delta[0],
        j.at[1] - base[1] + delta[1],
        j.at[2] - base[2] + delta[2],
      ],
    };
    const frame = result[j.parent] ?? origin;
    result.push(frame ? composePoses(frame, transform) : transform);
  }
  return result;
}

/** @param program - Compiled score. @param duration - Seconds.
 * @returns Fractional-time observations. All checks below use actual positions
 * or local rotations in the returned pose, never the authored target samples. */
function observe(program: MotionProgram, duration: number) {
  const sample = (phase: number) => program.sample(phase * duration);
  const point = (phase: number, id: string) => {
    const pos = sample(phase).positions[index(id)];
    if (!pos) throw Error("Missing position " + id);
    return pos;
  };
  const prop = (phase: number, id: string) => {
    const item = sample(phase).props.find((p) => p.id === id);
    if (!item) throw Error("Missing object " + id);
    return item;
  };
  const partner = (phase: number, name: string, id: string) => {
    const p = prop(phase, name);
    if (!p.actorPose) throw Error("Missing partner " + name);
    const frame = reconstruct(p.actorPose, { position: p.at, rotation: p.rotation })[index(id)];
    if (!frame) throw Error("Missing partner joint " + id);
    return frame;
  };
  const angle = (phase: number, id: string) => {
    const q = sample(phase).rotations[index(id)];
    if (!q) throw Error("Missing rotation " + id);
    return 2 * Math.acos(Math.min(1, Math.abs(q[3])));
  };
  const face = (phase: number, id: string) => sample(phase).face[id] ?? 0;
  return { point, prop, face, angle, partner, sample };
}

/** Independent, study-specific observations belong only in the test fixture.
 * Values are thresholds for a reference adult, in metres, radians or facial
 * coefficients. They leave room to change easing and secondary motion. */
const witnesses: Record<string, (x: ReturnType<typeof observe>) => void> = {
  promenade: ({ point, face }) => {
    expect(point(1, "hips")[2]).toBeGreaterThan(3.5);
    expect(face(0.66, "mouthSmileLeft")).toBeGreaterThan(0.55);
  },
  sprint: ({ point, sample }) => {
    expect(point(1, "hips")[2]).toBeGreaterThan(4.5);
    expect(
      Array.from({ length: 30 }, (_, i) => sample(i / 30)).some((f) => f.support.length === 0),
    ).toBe(true);
  },
  grade: ({ point, prop }) => {
    expect(point(1, "hips")[1] - point(0, "hips")[1]).toBeGreaterThan(0.25);
    expect(distance(point(0.42, "leftHand"), prop(0.42, "handle").at)).toBeLessThan(0.1);
  },
  staircase: ({ point }) => {
    expect(point(1, "hips")[1] - point(0, "hips")[1]).toBeGreaterThan(0.61);
    expect(distance(point(0.34, "leftHand"), point(0.34, "rightHand"))).toBeCloseTo(0.484, 4);
  },
  sidestep: ({ point }) => {
    expect(point(0.29, "rightFoot")[1]).toBeGreaterThan(0.18);
    expect(point(1, "hips")[0]).toBeLessThan(-0.49);
  },
  gap: ({ point }) => {
    for (const id of ["leftFoot", "rightFoot"]) {
      expect(point(0.49, id)[1]).toBeGreaterThan(0.34);
      expect(distance(point(0.74, id), point(1, id))).toBeLessThan(0.001);
    }
  },
  crawl: ({ point }) => {
    expect(point(0.6, "head")[1]).toBeLessThan(0.8);
    expect(point(0.25, "leftHand")[2] - point(0, "leftHand")[2]).toBeGreaterThan(0.21);
    expect(distance(point(0.25, "rightHand"), point(0, "rightHand"))).toBeLessThan(0.001);
  },
  holds: ({ point }) => {
    expect(point(0.22, "rightHand")[1]).toBeGreaterThan(1.77);
    expect(point(0.22, "hips")[1]).toBeLessThan(0.94);
    expect(point(1, "rightFoot")[1]).toBeCloseTo(0.33, 3);
  },
  wave: ({ point }) => {
    expect(point(0.5, "leftHand")[1]).toBeGreaterThan(point(0.5, "head")[1]);
    expect(point(0.5, "rightHand")[1]).toBeLessThan(0.92);
    expect(point(0.2, "rightHand")[2] - point(0.5, "rightHand")[2]).toBeGreaterThan(0.18);
    expect(point(0.5, "hips")[0] - point(0.2, "hips")[0]).toBeGreaterThan(0.05);
  },
  count: ({ angle }) => {
    expect(angle(0.3, "rightIndex2")).toBeLessThan(0.14);
    expect(angle(0.3, "rightMiddle2")).toBeGreaterThan(0.8);
    expect(angle(0.7, "rightRing2")).toBeLessThan(0.25);
    expect(angle(0.7, "rightLittle2")).toBeGreaterThan(0.8);
  },
  whisper: ({ point, face }) => {
    expect(distance(point(0.54, "leftHand"), point(0.54, "head"))).toBeLessThan(0.27);
    expect(face(0.31, "mouthClose")).toBeGreaterThan(0.9);
  },
  reconsider: ({ face }) => {
    expect(face(0.21, "mouthFrownLeft")).toBeGreaterThan(0.42);
    expect(face(0.79, "mouthSmileLeft")).toBeGreaterThan(0.6);
  },
  "high-five": ({ sample, partner }) => {
    // The hand's bind normal is −X. Each palm pad is about 2 cm
    // thick at 4 cm below the wrist. Compare both in the stage frame.
    const gap = (t: number) => {
      const palm: MotionVec = [-0.02, -0.04, 0];
      const hand = reconstruct(sample(t))[index("leftHand")];
      if (!hand) throw Error("Missing left hand");
      return distance(applyPose(palm, hand), applyPose(palm, partner(t, "friend", "leftHand")));
    };
    // Both bodies travel under one shared contact plane. A wrist locked
    // in actor space would move through its opposite number on approach.
    for (const phase of [0.472, 0.5, 0.528]) expect(gap(phase)).toBeLessThan(0.01);
    for (const id of ["leftFoot", "rightFoot"]) {
      expect(
        distance(partner(0, "friend", id).position, partner(0.5, "friend", id).position),
      ).toBeLessThan(0.001);
    }
    expect(
      distance(
        partner(0.2, "friend", "rightHand").position,
        partner(0.5, "friend", "rightHand").position,
      ),
    ).toBeGreaterThan(0.17);
    expect(gap(0.86)).toBeGreaterThan(0.22);
  },
  curtain: ({ point, partner }) => {
    expect(point(0.5, "head")[1]).toBeLessThan(point(0, "head")[1] - 0.07);
    const span = (t: number) =>
      distance(
        partner(t, "colleague", "leftHand").position,
        partner(t, "colleague", "rightHand").position,
      );
    expect(span(0.36)).toBeLessThan(span(0.5) - 0.2);
  },
  directions: ({ point, angle }) => {
    expect(point(0.72, "leftHand")[0]).toBeGreaterThan(0.48);
    expect(angle(0.72, "leftIndex2")).toBeLessThan(0.1);
    expect(angle(0.72, "leftRing2")).toBeGreaterThan(0.72);
  },
  conduct: ({ point }) => {
    expect(point(0.8, "leftHand")[1] - point(0.12, "leftHand")[1]).toBeGreaterThan(0.45);
    for (let i = 0; i < 4; i++) expect(point((i + 0.29) / 4, "rightHand")[1]).toBeLessThan(1.2);
  },
  sip: ({ prop, face }) => {
    expect(prop(0.4, "mug").at[1]).toBeGreaterThan(1.49);
    expect(face(0.4, "jawOpen")).toBeGreaterThan(0.17);
    expect(face(0.76, "jawOpen")).toBeLessThan(0.02);
  },
  apple: ({ prop, face }) => {
    expect(face(0.41, "jawOpen")).toBeGreaterThan(0.45);
    expect(prop(0.43, "fruit").at[2]).toBeLessThan(0.15);
    expect(face(0.72, "eyeSquintRight")).toBeGreaterThan(0.73);
  },
  pour: ({ prop, point }) => {
    const p = prop(0.55, "pitcher");
    const rim = applyPose([0, 0.093, 0], { position: p.at, rotation: p.rotation });
    expect(Math.abs(rim[0] - prop(0.55, "receiver").at[0])).toBeLessThan(0.052);
    expect(distance(point(0.32, "leftHand"), point(0.75, "leftHand"))).toBeLessThan(0.001);
  },
  wipe: ({ point }) => {
    expect(point(0.25, "rightHand")[0]).toBeGreaterThan(0);
    expect(point(0.5, "rightHand")[0]).toBeLessThan(-0.21);
    expect(distance(point(0, "leftHand"), point(0.73, "leftHand"))).toBeLessThan(0.001);
  },
  notes: ({ prop }) => {
    const tip = (u: number) => {
      const pen = prop(u, "pen");
      return applyPose([0, -0.074, 0], { position: pen.at, rotation: pen.rotation });
    };
    expect(tip(0.4)[1]).toBeCloseTo(0.984, 2);
    expect(tip(0.81)[0] - tip(0.19)[0]).toBeGreaterThan(0.098);
    expect(tip(1)[1]).toBeGreaterThan(1.04);
  },
  type: ({ angle, point }) => {
    expect(angle(0.044, "leftIndex2") - angle(0, "leftIndex2")).toBeGreaterThan(0.3);
    expect(angle(0.044, "rightMiddle2")).not.toBeCloseTo(angle(0.044, "leftIndex2"), 2);
    expect(point(1, "head")[2]).toBeLessThan(point(0.6, "head")[2]);
  },
  paint: ({ prop, point }) => {
    expect(prop(0.31, "tip").at[1] - prop(0.57, "tip").at[1]).toBeGreaterThan(0.38);
    expect(distance(point(0, "leftHand"), point(0.69, "leftHand"))).toBeLessThan(0.001);
  },
  stir: ({ point }) => {
    const pos = (u: number) => point(u, "rightHand");
    expect(distance(pos(0), pos(0.25))).toBeGreaterThan(0.15);
    expect(distance(pos(0), pos(0.5))).toBeLessThan(0.001);
  },
  slider: ({ point, angle }) => {
    expect(point(0.26, "rightHand")[0] - point(0.73, "rightHand")[0]).toBeGreaterThan(0.39);
    expect(angle(0.93, "rightIndex2")).toBeLessThan(0.35);
  },
  lever: ({ prop, point }) => {
    expect(distance(prop(0.64, "pivot").at, prop(0.64, "knob").at)).toBeCloseTo(0.279, 4);
    expect(point(0.31, "leftHand")[2] - point(0.64, "leftHand")[2]).toBeGreaterThan(0.2);
  },
  button: ({ point }) => {
    expect(point(0.5, "leftHand")[2] - point(0.36, "leftHand")[2]).toBeCloseTo(0.016, 4);
  },
  rail: ({ point }) => {
    expect(point(0.76, "leftHand")[1]).toBeCloseTo(point(0.13, "leftHand")[1], 4);
    expect(point(0.76, "leftHand")[2] - point(0.13, "leftHand")[2]).toBeGreaterThan(1.48);
  },
  steer: ({ point, face }) => {
    expect(point(0.31, "leftHand")[1] - point(0.31, "rightHand")[1]).toBeGreaterThan(0.21);
    expect(point(0.8, "leftHand")[1]).toBeLessThan(point(0.8, "rightHand")[1]);
    expect(face(1.78 / 5, "jawOpen")).toBeGreaterThan(0.5);
  },
  pedal: ({ point }) => {
    expect(point(0, "leftFoot")[1] - point(0, "rightFoot")[1]).toBeGreaterThan(0.28);
    expect(point(0.25, "rightFoot")[1] - point(0.25, "leftFoot")[1]).toBeGreaterThan(0.28);
    expect(distance(point(0.14, "leftHand"), point(0.85, "leftHand"))).toBeLessThan(0.001);
  },
  row: ({ point, prop }) => {
    expect(point(0, "rightHand")[2] - point(0.5, "rightHand")[2]).toBeGreaterThan(0.24);
    expect(point(0.48, "hips")[2] - prop(0.48, "seat").at[2]).toBeCloseTo(-0.012, 3);
  },
  pump: ({ point }) => {
    expect(point(0, "hips")[1] - point(0.27, "hips")[1]).toBeGreaterThan(0.1);
    expect(point(0.52, "leftHand")[1] - point(0.77, "leftHand")[1]).toBeGreaterThan(0.19);
  },
  pitch: ({ point, prop, angle }) => {
    expect(distance(point(0.58, "rightHand"), prop(0.58, "ball").at)).toBeLessThan(0.11);
    expect(angle(0.58, "rightMiddle2")).toBeLessThan(0.16);
    expect(prop(1, "ball").at[2]).toBeGreaterThan(2);
  },
  catch: ({ point, prop }) => {
    expect(distance(point(0.35, "leftHand"), prop(0.35, "ball").at)).toBeLessThan(0.17);
    expect(point(0.35, "hips")[1] - point(0.52, "hips")[1]).toBeGreaterThan(0.08);
  },
  shadow: ({ point }) => {
    expect(point(0.3, "leftHand")[2] - point(0.3, "rightHand")[2]).toBeGreaterThan(0.25);
    expect(point(0.62, "rightHand")[2] - point(0.62, "leftHand")[2]).toBeGreaterThan(0.25);
  },
  cover: ({ point, prop }) => {
    expect(point(0.5, "head")[1]).toBeLessThan(prop(0.5, "pad").at[1] - 0.23);
    expect(point(0.5, "rightHand")[1]).toBeGreaterThan(point(0.5, "head")[1] - 0.04);
  },
  glide: ({ point }) => {
    expect(point(0, "hips")[0] - point(0.25, "hips")[0]).toBeGreaterThan(0.16);
    expect(point(0.225, "leftFoot")[1]).toBeGreaterThan(point(0.225, "rightFoot")[1] + 0.09);
  },
  turn: ({ angle, point }) => {
    expect(angle(0.515, "hips")).toBeGreaterThan(2.9);
    expect(distance(point(0.14, "leftFoot"), point(0.73, "leftFoot"))).toBeLessThan(0.001);
  },
  stamp: ({ point }) => {
    for (const phase of [0.2, 0.7])
      expect(distance(point(phase, "leftHand"), point(phase, "rightHand"))).toBeLessThan(0.116);
    expect(point(0.36, "rightFoot")[1]).toBeGreaterThan(0.2);
  },
  tree: ({ point }) => {
    expect(point(0.6, "leftFoot")[1]).toBeGreaterThan(0.43);
    expect(point(0.6, "rightHand")[1]).toBeGreaterThan(1.81);
    expect(distance(point(0.2, "rightFoot"), point(0.85, "rightFoot"))).toBeLessThan(0.001);
  },
  seat: ({ prop, point, face }) => {
    const height = point(0.7, "hips")[1] - prop(0.7, "cushion").at[1];
    expect(height).toBeGreaterThan(0.1);
    expect(height).toBeLessThan(0.185);
    expect(face(3.4 / 4.8, "jawOpen")).toBeGreaterThan(0.17);
  },
  wake: ({ point, face }) => {
    expect(point(0.3, "head")[1]).toBeLessThan(0.27);
    expect(face(0.3, "eyeBlinkLeft")).toBeGreaterThan(0.92);
    expect(face(0.8, "eyeBlinkLeft")).toBeLessThan(0.09);
  },
  jolt: ({ point, face }) => {
    expect(face(0.29, "eyeBlinkLeft")).toBeGreaterThan(0.87);
    expect(point(0.36, "hips")[0]).toBeLessThan(-0.074);
  },
  fall: ({ point }) => {
    expect(point(0.48, "hips")[1]).toBeLessThan(0.23);
    expect(point(0.48, "head")[1] - point(1, "head")[1]).toBeGreaterThan(0.32);
    expect(point(1, "head")[2] - point(1, "hips")[2]).toBeLessThan(-0.54);
  },
  trip: ({ point }) => {
    expect(point(0.32, "rightFoot")[1]).toBeGreaterThan(0.253);
    expect(point(0.49, "rightFoot")[2] - point(0.49, "leftFoot")[2]).toBeGreaterThan(0.46);
  },
  stretch: ({ point, face }) => {
    expect(point(0.5, "rightHand")[0]).toBeGreaterThan(0);
    expect(face(0.53, "eyeSquintLeft")).toBeGreaterThan(0.6);
  },
  hoist: ({ prop, angle }) => {
    expect(angle(0.35, "leftRing2")).toBeGreaterThan(0.8);
    expect(prop(0.35, "load").at[1]).toBeCloseTo(0.756, 3);
    expect(prop(0.91, "load").at[1]).toBeGreaterThan(1.15);
  },
  cart: ({ prop, point }) => {
    expect(prop(1, "tray").at[2] - prop(0, "tray").at[2]).toBeCloseTo(2.4, 3);
    expect(distance(point(0.6, "leftHand"), point(0.6, "rightHand"))).toBeCloseTo(0.368, 3);
  },
};

it("publishes different scores with independent witnesses and stable editor metadata", () => {
  const catalog = humanMotion.presets;
  expect(foundation).toHaveLength(48);
  expect(new Set(catalog.map((p) => p.id)).size).toBe(catalog.length);
  expect(foundation.map((x) => x.id).sort()).toEqual(Object.keys(witnesses).sort());
  expect(new Set(catalog.map((x) => x.name)).size).toBe(catalog.length);
  expect(new Set(catalog.map((x) => JSON.stringify(x.request.tracks))).size).toBe(catalog.length);
  for (const p of catalog) {
    expect(p.expected.length).toBeGreaterThan(0);
    expect(p.description.length).toBeGreaterThan(24);
    expect(p.category.length).toBeGreaterThan(0);
  }
});

it.each(humanMotion.presets)(
  "$id survives editing, seeking and independent FK probes",
  ({ id, request }) => {
    // A freshly constructed provider with no catalog gets only the wire data.
    // It must produce exactly the same result after a backwards jump in time.
    const input = humanMotion.decode(JSON.parse(JSON.stringify(request)));
    const program = new HumanMotionBuilder().compile(rig, input);
    const reference = humanMotion.compile(rig, request).sample(request.duration * 0.347);
    // Each suite owns its own independent observations. The checks below
    // inspect every registered score, including all future additions.
    witnesses[id]?.(observe(program, input.duration));
    const warnings = new Set<string>();
    let previous: MotionFrame | undefined;
    let discrepancy = 0,
      topSpeed = 0,
      topAngularSpeed = 0,
      lowest = Infinity;
    const count = Math.ceil(request.duration * 30);
    for (let step = 0; step <= count; step++) {
      const frame = program.sample((request.duration * step) / count);
      for (const d of frame.diagnostics) warnings.add(d.code);
      const skeleton = reconstruct(frame);
      for (const [i, bone] of skeleton.entries()) {
        const point = frame.positions[i];
        if (!point) throw Error("Missing sampled pivot");
        discrepancy = Math.max(discrepancy, distance(point, bone.position));
        lowest = Math.min(lowest, point[1]);
        const old = previous?.positions[i],
          a = previous?.rotations[i],
          b = frame.rotations[i];
        if (!old || !a || !b) continue;
        // Adjacent quaternions can have opposite signs. A unit-sphere dot
        // gives the shortest arc and avoids a false jump at a full turn.
        const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
        topAngularSpeed = Math.max(
          topAngularSpeed,
          (2 * Math.acos(Math.min(1, Math.abs(dot))) * count) / request.duration,
        );
        topSpeed = Math.max(topSpeed, (distance(point, old) * count) / request.duration);
      }
      for (const [channel, v] of Object.entries(frame.face)) {
        if (!rig.channels.includes(channel) || !(v >= 0 && v <= 1))
          throw Error("Invalid face channel " + channel);
      }
      for (const t of frame.targets) {
        if (!t.contact) continue;
        const point = skeleton[index(t.joint)]?.position;
        if (!point || !(distance(point, t.at) < 0.003)) throw Error("False contact at " + t.id);
      }
      previous = frame;
    }
    // A static foot hull can be exceeded while deliberately tipping onto
    // another support. No unresolved reach, frame or rig warnings are allowed.
    expect([...warnings].filter((w) => w !== "balance")).toEqual([]);
    expect(discrepancy).toBeLessThan(1e-7);
    expect(lowest).toBeGreaterThan(0);
    // These broad discontinuity guards catch a one-frame limb flip or snap.
    // Their units are m/s and rad/s. They are not physiological certification.
    expect(topSpeed).toBeLessThan(11);
    expect(topAngularSpeed).toBeLessThan(27);
    expect(program.sample(request.duration * 0.347)).toEqual(reference);
  },
);

/** Sample close-detail skin using the same four bind influences per vertex
 * as the viewer. Each sampled point is evaluated in stage metres, allowing
 * independent tests against both fixed and moving geometry.
 * @param frame - Solved pose on the reference palette.
 * @param parts - Required semantic surfaces. Missing surfaces fail the test.
 * @returns Deformed positions grouped by part, excluding facial morphs. */
function skinPoints(frame: MotionFrame, parts: readonly string[]) {
  const poses = reconstruct(frame);
  const samples = new Map<string, MotionVec[]>(parts.map((part) => [part, []]));
  for (const mesh of meshes) {
    const { skin, indices, positions } = mesh;
    if (!skin) continue;
    const ranges = mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: indices.length },
    ];
    for (const { part, firstIndex, indexCount } of ranges) {
      const points = samples.get(part);
      if (!points) continue;
      for (const i of new Set(indices.subarray(firstIndex, firstIndex + indexCount))) {
        const point: [number, number, number] = [0, 0, 0];
        for (let k = 4 * i; k < 4 * i + 4; k++) {
          const weight = skin.weights[k];
          if (!weight) continue;
          const bone = skin.indices[k] ?? -1;
          const bind = rig.joints[bone]?.at,
            pose = poses[bone];
          if (!bind || !pose) throw Error("Invalid skin influence on " + part);
          const vertex = applyPose(
            [
              (positions[3 * i] ?? NaN) - bind[0],
              (positions[3 * i + 1] ?? NaN) - bind[1],
              (positions[3 * i + 2] ?? NaN) - bind[2],
            ],
            pose,
          );
          for (const axis of [0, 1, 2] as const) point[axis] += weight * vertex[axis];
        }
        points.push(point);
      }
    }
  }
  for (const [part, points] of samples) if (!points.length) throw Error("Missing skin " + part);
  return samples;
}

/** @param side - Anatomical hand.
 * @returns The palm and all five separate digit surfaces on that hand. */
const handParts = (side: string) =>
  ["Hand", "Thumb", "Index", "Middle", "Ring", "Little"].map((part) => side + part);

/** @param frame - Pose with evaluated prop frames.
 * @param request - Authored dimensions.
 * @param id - Oriented box landmark to probe.
 * @returns Signed distance to the nearest face plane, positive outside. */
function boxClearance(frame: MotionFrame, request: MotionRequest, id: string) {
  const p = frame.props.find((x) => x.id === id);
  const shape = request.props?.find((x) => x.id === id);
  if (!p || shape?.shape !== "box") throw Error("Missing box " + id);
  const [a, b, c, d] = p.rotation;
  return (v: MotionVec) => {
    const [x, y, z] = rotateVector(
      [v[0] - p.at[0], v[1] - p.at[1], v[2] - p.at[2]],
      [-a, -b, -c, d],
    );
    return Math.max(
      Math.abs(x) - shape.size[0] / 2,
      Math.abs(y) - shape.size[1] / 2,
      Math.abs(z) - shape.size[2] / 2,
    );
  };
}

it("clears each riser during swing and wraps both hands around the moving grips", () => {
  const request = humanMotion.presets.find((p) => p.id === "staircase")?.request;
  if (!request) throw Error("Missing stair study");
  const program = humanMotion.compile(rig, request);
  const steps = request.props?.filter((p) => p.id.startsWith("tread")) ?? [];
  expect(steps).toHaveLength(7);
  // Sample every 1/24 s, including the joins between transfer and stance.
  // A pinned ankle can still place the toe inside the next riser.
  for (let i = 0; i <= 96; i++) {
    const frame = program.sample(i / 24);
    const treads = steps.map((p) => boxClearance(frame, request, p.id));
    const feet = skinPoints(frame, ["leftFoot.sole", "rightFoot.sole"]);
    for (const [part, points] of feet) {
      const gap = Math.min(...treads.map((probe) => Math.min(...points.map(probe))));
      expect(gap, part).toBeGreaterThan(-0.002);
      if (frame.targets.some((t) => t.contact && part === t.joint + ".sole"))
        expect(gap, part).toBeLessThan(0.002);
    }
    if (i % 12) continue;
    const crate = boxClearance(frame, request, "crate");
    for (const side of ["left", "right"]) {
      for (const [part, points] of skinPoints(frame, handParts(side)))
        expect(Math.min(...points.map(crate)), part).toBeGreaterThan(0);
    }
  }
});

it.each(["staircase", "pedal", "pump", "row", "cart"])(
  "%s keeps both palms and all fingertips on the cylindrical grips",
  (id) => {
    const request = humanMotion.presets.find((p) => p.id === id)?.request;
    if (!request) throw Error("Missing grip study");
    const program = humanMotion.compile(rig, request);
    for (let i = 0; i <= 8; i++) {
      const frame = program.sample((i * request.duration) / 8);
      for (const side of ["left", "right"]) {
        const rail = frame.props.find((p) => p.id === side + "Rail");
        const shape = request.props?.find((p) => p.id === rail?.id);
        if (!rail || shape?.shape !== "cylinder") throw Error("Missing grip");
        const [a, b, c, d] = rail.rotation;
        for (const [part, points] of skinPoints(frame, handParts(side))) {
          // Undo the complete rail orientation so a vertical carrying
          // handle and a moving horizontal bar have the same probe.
          const gap = Math.min(
            ...points.map(([x, y, z]) => {
              const [u, v, w] = rotateVector(
                [x - rail.at[0], y - rail.at[1], z - rail.at[2]],
                [-a, -b, -c, d],
              );
              return Math.max(
                Math.hypot(u, w) - shape.size[0] / 2,
                Math.abs(v) - shape.size[1] / 2,
              );
            }),
          );
          expect(Math.abs(gap), part).toBeLessThan(0.004);
        }
      }
    }
  },
);

it.each(["row", "pedal"])("supports both feet and the seated performer throughout %s", (id) => {
  const request = humanMotion.presets.find((p) => p.id === id)?.request;
  if (!request) throw Error("Missing cycle study");
  const program = humanMotion.compile(rig, request);
  for (let i = 0; i <= 48; i++) {
    const frame = program.sample((i * request.duration) / 48);
    const saddle = boxClearance(frame, request, id === "row" ? "seat" : "saddle");
    const surfaces = skinPoints(frame, [
      "bottom",
      "leftTrouserLeg",
      "rightTrouserLeg",
      "leftFoot.sole",
      "rightFoot.sole",
    ]);
    let gap = Infinity;
    for (const [part, points] of surfaces) {
      if (part.endsWith(".sole")) {
        const pedal = boxClearance(
          frame,
          request,
          id === "row" ? "brace" : part.startsWith("left") ? "leftPedal" : "rightPedal",
        );
        expect(Math.abs(Math.min(...points.map(pedal))), part).toBeLessThan(0.002);
      } else {
        gap = Math.min(gap, ...points.map(saddle));
      }
    }
    expect(gap).toBeGreaterThan(-0.004);
    expect(gap).toBeLessThan(0.011);
  }
});

it("lands on the pelvis, then lets the back and hands settle onto the mat", () => {
  const request = humanMotion.presets.find((p) => p.id === "fall")?.request;
  const landing = request?.events?.find((e) => e.id === "landing");
  if (!request || !landing) throw Error("Missing mat landing");
  const program = humanMotion.compile(rig, request);
  const contact = program.sample(landing.time);
  const mat = boxClearance(contact, request, "mat");
  const seat = skinPoints(contact, ["bottom"]).get("bottom") ?? [];
  expect(Math.abs(Math.min(...seat.map(mat)))).toBeLessThan(0.004);
  // Compare equal time intervals to expose a slow squat that brakes
  // before impact. Allow a short rebound before the last contact.
  const height = (t: number) => program.sample(t).positions[index("hips")]?.[1] ?? NaN;
  expect(height(landing.time - 0.15) - height(landing.time)).toBeGreaterThan(
    height(landing.time - 0.45) - height(landing.time - 0.3),
  );
  const parts = [
    "bottom",
    "top",
    "hair",
    "leftForearm",
    "rightForearm",
    "leftHand",
    "rightHand",
    "leftLittle",
    "rightLittle",
  ];
  for (let i = 0; i <= 20; i++) {
    const frame = program.sample(landing.time + ((request.duration - landing.time) * i) / 20);
    for (const [part, points] of skinPoints(frame, parts)) {
      const gap = Math.min(...points.map(mat));
      expect(gap, part).toBeGreaterThan(-0.003);
      if (i === 20) expect(gap, part).toBeLessThan(0.01);
    }
  }
});

it("cups the apple against the palm and all five fingers at the bite", () => {
  const request = humanMotion.presets.find((p) => p.id === "apple")?.request;
  const fruit = request?.props?.find((p) => p.id === "fruit");
  if (!request || !fruit) throw Error("Missing apple study");
  const frame = humanMotion.compile(rig, request).sample(0.43 * request.duration);
  const apple = frame.props.find((p) => p.id === fruit.id);
  if (!apple) throw Error("Missing fruit at bite");
  for (const [part, points] of skinPoints(frame, handParts("left"))) {
    // Signed radial clearance from the axis-aligned ellipsoid. A large
    // negative value means the finger penetrates deeply into the fruit.
    const gap = Math.min(
      ...points.map((point) => {
        const ratio =
          2 *
          Math.hypot(
            (point[0] - apple.at[0]) / fruit.size[0],
            (point[1] - apple.at[1]) / fruit.size[1],
            (point[2] - apple.at[2]) / fruit.size[2],
          );
        return distance(point, apple.at) * (1 - 1 / ratio);
      }),
    );
    expect(Math.abs(gap), part).toBeLessThan(0.0025);
  }
});

it("preserves renamed moving anchors under speech and grip, then refuses an impossible reach", async () => {
  // This combination is held outside the pack. Vary body proportions and
  // rig names, exchange left and right, and invert simultaneous layer order.
  const short = await build({ ...defaults, height: 1.55, armLength: 0.67, legLength: 0.26 });
  const alternate = { ...short, joints: short.joints.map((j) => ({ ...j, id: "alt." + j.id })) };
  const roles = Object.fromEntries(short.joints.map((j) => [j.id, "alt." + j.id]));
  const builder = new HumanMotionBuilder();
  for (const [i, body] of [rig, alternate].entries()) {
    const height = i ? 1.55 : 1.76;
    for (const [s, side] of (["left", "right"] as const).entries()) {
      const x = s ? -0.177 : 0.177,
        hand = side + "Hand",
        id = "fixture" + String(i * 2 + s);
      const input: MotionRequest = {
        version: 1,
        duration: 2,
        seed: 86 + i * 7 + s,
        ...(i ? { roles } : {}),
        props: [
          {
            id,
            shape: "box",
            size: [0.201, 0.14, 0.104],
            color: "#e19a31",
            target: {
              space: "actor",
              relative: true,
              at: [
                x / height,
                0.68,
                {
                  ease: "linear",
                  keys: [
                    [0, 0.142],
                    [1, 0.188],
                  ],
                },
              ],
            },
          },
        ],
        tracks: [
          { kind: "gait", id: "travel", speed: 0.61, cadence: 1.76 },
          { kind: "face", id: "rebuke", channels: { browDownLeft: 0.72, browDownRight: 0.76 } },
          { kind: "speech", id: "accent", side, gesture: 1, cues: [{ time: 1, viseme: "AA" }] },
          {
            kind: "reach",
            id: "lock",
            joint: hand,
            contact: true,
            hard: true,
            target: { space: "prop", id, at: [0, 0, -0.058] },
          },
          { kind: "grip", id: "hold", side, curl: { range: [0.53, 0.74] } },
        ],
      };
      const program = builder.compile(body, {
        ...input,
        tracks: s ? [...input.tracks].reverse() : input.tracks,
      });
      const wrist = short.joints.findIndex((j) => j.id === hand);
      for (let step = 0; step <= 25; step++) {
        const time = step / 12.5;
        const expected: MotionVec = [
          x,
          height * 0.68,
          time * 0.61 + height * (0.142 + (0.046 * time) / 2) - 0.058,
        ];
        const sampled = program.sample(time, step % 2 ? 0 : 2);
        const actual = sampled.positions[wrist];
        if (!actual) throw Error("Missing rig wrist");
        expect(distance(expected, actual)).toBeLessThan(0.001);
        expect(sampled.targets.find((t) => t.id === "lock")?.contact).toBe(true);
      }
      expect(program.sample(1).face.jawOpen).toBeGreaterThan(0.55);
      const impossible = builder.compile(body, {
        ...input,
        tracks: [
          ...input.tracks.filter((t) => t.id !== "lock"),
          {
            kind: "reach",
            id: "tooFar",
            joint: hand,
            target: { space: "world", at: [6, 3, 4] },
            contact: true,
            hard: true,
          },
        ],
      });
      const at = impossible.sample(0.93);
      expect(at.targets.find((t) => t.id === "tooFar")?.contact).toBe(false);
      expect(at.diagnostics.some((d) => d.code === "unreachable" && d.track === "tooFar")).toBe(
        true,
      );
    }
  }
});

it.each([1.55, 1.96])(
  "keeps authored targets reachable on the %s m rehearsal rig",
  async (height) => {
    const body = await build({ ...defaults, height });
    const failures = new Set<string>();
    for (const { id, request } of humanMotion.presets) {
      const program = humanMotion.compile(body, request);
      // Include marker instants even when they fall between the sampled frames.
      const times = new Set(Array.from({ length: 21 }, (_, i) => (request.duration * i) / 20));
      for (const event of request.events ?? []) times.add(event.time);
      for (const time of times) {
        const frame = program.sample(time);
        if (frame.positions.some((p) => !(p[1] >= 0))) failures.add(id + " below floor");
        for (const d of frame.diagnostics)
          if (d.code !== "balance") failures.add([id, d.code, d.track].join(" "));
      }
    }
    expect([...failures]).toEqual([]);
  },
);

it("keeps five digits on the moving loop, outside the ceramic, and the rim at the lower lip", () => {
  const score = humanMotion.presets.find((p) => p.id === "sip")?.request;
  if (!score) throw Error("Missing mug");
  const program = humanMotion.compile(rig, score);
  // Probe in the moving cup frame. The renderer's torus has major radius
  // 0.275 times the 115 mm height and a 10.1 mm diameter section.
  for (const phase of [0, 0.19, 0.38, 0.42, 0.48, 0.54, 0.59, 0.61, 0.78, 1]) {
    const frame = program.sample(score.duration * phase);
    const cup = frame.props.find((p) => p.id === "mug");
    if (!cup) throw Error("Missing rigid transform");
    const [a, b, c, d] = cup.rotation;
    for (const [part, vertices] of skinPoints(frame, [...handParts("right"), "mouth.lower"])) {
      const points = vertices.map(([x, y, z]) =>
        rotateVector([x - cup.at[0], y - cup.at[1], z - cup.at[2]], [-a, -b, -c, d]),
      );
      if (part === "mouth.lower") {
        // Base skin only. The small lip-purse morph is applied by Babylon.
        const lip = Math.min(
          ...points.map(([x, y, z]) => Math.hypot(Math.hypot(x, z) - 0.0505, y - 0.0575) - 0.00303),
        );
        if (phase >= 0.38 && phase <= 0.61) expect(Math.abs(lip)).toBeLessThan(0.002);
        else expect(lip).toBeGreaterThan(0.04);
      } else {
        const wall = Math.min(
          ...points.map(([x, y, z]) => Math.max(Math.hypot(x, z) - 0.0505, Math.abs(y) - 0.0575)),
        );
        const loop = Math.min(
          ...points.map(
            ([x, y, z]) => Math.hypot(Math.hypot(x + 0.0505, y) - 0.031625, z) - 0.00505,
          ),
        );
        expect(wall, part).toBeGreaterThan(0);
        expect(Math.abs(loop), part).toBeLessThan(0.002);
      }
    }
  }
});
