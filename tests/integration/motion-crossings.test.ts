import { expect, it } from "vitest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import {
  applyPose,
  rotateVector,
  type LocalPose,
  type MotionFrame,
  type MotionVec,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, defaults, linkHuman, palette } from "@scenurgy/characters-pack";

const studies = humanMotion.presets.filter((p) => p.category === "Stage swords");
const builder = new HumanMotionBuilder();
const crossings: Record<string, readonly number[]> = {
  "sword-salute": [1.79],
  "sword-ripples": [1.79, 1.49, 1.14],
  "sword-bind": [1.49, 1.56, 1.41],
  "sword-underpass": [1.79],
  "sword-reversal": [1.14, 1.75],
  "sword-echo": [1.49],
  "sword-finale": [1.79, 1.49, 1.79],
};

/** @param p - A point in the parent's space.
 * @param pose - A rigid transform from child to parent.
 * @returns The corresponding point in the child frame, in metres. */
function undo(p: MotionVec, pose: LocalPose) {
  const [a, b, c, d] = pose.rotation;
  return rotateVector(
    [p[0] - pose.position[0], p[1] - pose.position[1], p[2] - pose.position[2]],
    [-a, -b, -c, d],
  );
}

/** @param frame - A sampled performance in its own stage coordinates.
 * @param id - Local attachment name. @returns Its rigid centre, before
 * an optional actor placement. No access to authored curves is needed. */
function locate(frame: Pick<MotionFrame, "props">, id: string): LocalPose {
  const p = frame.props.find((p) => p.id === id);
  if (!p) throw Error("Missing " + id);
  return { position: p.at, rotation: p.rotation };
}

it("has independent crossing observations for every performance", () => {
  expect(studies.map((s) => s.id).sort()).toEqual(Object.keys(crossings).sort());
});

it.each([1.55, 1.76, 1.96])("keeps contacts on both finite silhouettes at %s m", async (height) => {
  const body = { ...defaults, height };
  const { rig } = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    body,
    2,
    772,
    palette(body, 2),
  );
  if (!rig) throw Error("Missing body");
  const wrist = rig.joints.findIndex((j) => j.id === "rightHand");
  const ratio = height / 1.76;
  for (const { id, request } of studies) {
    const program = builder.compile(rig, builder.decode(JSON.parse(JSON.stringify(request))));
    const events = request.events ?? [];
    const levels = crossings[id] ?? [];
    expect(events.length).toBe(levels.length);
    for (const [i, { time }] of events.entries()) {
      const frame = program.sample(time);
      const guest = frame.props.find((p) => p.actorPose);
      if (!guest?.actorPose) throw Error("Missing second performer");
      const cue = locate(frame, "glint" + String(i)).position;
      expect(cue[1] / ratio).toBeCloseTo(levels[i] ?? NaN, 5);
      // A flash halfway between two parallel faces should be within
      // 2.1 mm of each surface even as actor scale changes. The rigid
      // props retain their real width and length.
      for (const take of [frame, guest.actorPose]) {
        const contact = take === frame ? cue : undo(cue, locate(frame, guest.id));
        const [x, y, z] = undo(contact, locate(take, "ribbon"));
        expect(Math.abs(Math.abs(x) - 0.015), id).toBeLessThan(0.0021);
        expect(Math.abs(y)).toBeLessThan(0.36);
        expect(Math.abs(z)).toBeLessThan(0.001);
      }
      const intensity = (t: number) =>
        program.sample(t).props.find((p) => p.id === "glint" + String(i))?.opacity;
      expect(intensity(time)).toBe(1);
      expect(intensity(time + 0.2)).toBe(0);
      expect(intensity(time - 0.06)).toBe(0);
    }
    let last: MotionFrame["rotations"] | undefined;
    const steps = Math.ceil(request.duration * 40);
    for (let i = 0; i <= steps; i++) {
      const f = program.sample((request.duration * i) / steps);
      const p = f.props.find((p) => p.actorPose)?.actorPose;
      if (!p) throw Error("Missing actor");
      for (const actor of [f, p]) {
        const at = actor.positions[wrist];
        if (!at) throw Error("Missing wrist");
        const target = applyPose([-0.0385 * ratio, 0, -0.0455 * ratio], locate(actor, "rail"));
        if (Math.hypot(at[0] - target[0], at[1] - target[1], at[2] - target[2]) > 0.003)
          throw Error(id + " lost grip");
      }
      // This complements the catalogue's primary actor check. An adjacent
      // flip of an elbow can leave the wrist correctly placed.
      if (last)
        for (const [j, q] of p.rotations.entries()) {
          const old = last[j];
          if (!old) throw Error("Lost joint");
          const dot = q[0] * old[0] + q[1] * old[1] + q[2] * old[2] + q[3] * old[3];
          if ((2 * Math.acos(Math.min(1, Math.abs(dot))) * steps) / request.duration > 27)
            throw Error(id + " discontinuity");
        }
      last = p.rotations;
    }
  }
});
