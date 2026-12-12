import { beforeAll, expect, it } from "vitest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import { type AssetRig, type MotionFrame, type MotionVec } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, defaults, linkHuman, palette } from "@scenurgy/characters-pack";

const suite = humanMotion.presets.filter((p) => p.category === "Light and impact");
const builder = new HumanMotionBuilder();
let rig: AssetRig;
beforeAll(async () => {
  const model = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    defaults,
    2,
    345,
    palette(defaults, 2),
  );
  if (!model.rig) throw Error("No rig");
  rig = model.rig;
});

/** @param f - One performer on the shared palette.
 * @param name - Anatomical landmark. @returns Its solved position. */
function point(f: Pick<MotionFrame, "positions">, name: string) {
  const p = f.positions[rig.joints.findIndex((j) => j.id === name)];
  if (!p) throw Error("Missing " + name);
  return p;
}
/** @param a - First centre. @param b - Other centre. @returns Separation in metres. */
const gap = (a: MotionVec, b: MotionVec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** @param f - Parent stage. @returns Independently animated companion. */
function partner(f: MotionFrame) {
  const other = f.props.find((p) => p.actorPose)?.actorPose;
  if (!other) throw Error("Missing actor");
  return other;
}

/** Independent observations on actual poses in seconds, not curve metadata. */
const checks: Record<string, (sample: (time: number) => MotionFrame) => void> = {
  "flash-pistol": (s) => {
    const wrist = (t: number) => point(s(t), "rightHand");
    expect(wrist(1.12)[1] - wrist(0)[1]).toBeGreaterThan(0.24);
    expect(wrist(1.12)[2] - wrist(1.22)[2]).toBeGreaterThan(0.08);
    expect(gap(wrist(1.12), wrist(1.59))).toBeLessThan(0.003);
  },
  "flash-shotgun": (s) => {
    const span = (t: number) => gap(point(s(t), "leftHand"), point(s(t), "rightHand"));
    for (let i = 0; i <= 80; i++) expect(span((i * 3.05) / 80)).toBeCloseTo(span(0), 5);
    expect(point(s(1.46), "leftHand")[1] - point(s(1.36), "leftHand")[1]).toBeGreaterThan(0.08);
    expect(point(s(1.36), "hips")[2] - point(s(1.46), "hips")[2]).toBeGreaterThan(0.05);
  },
  "flash-echo": (s) => {
    const row = (t: number) =>
      [s(t), partner(s(t))].map((actor) => actor.props.some((p) => p.emission === 4));
    expect(row(0.86)).toEqual([true, false]);
    expect(row(1.71)).toEqual([false, true]);
    expect(row(2.48)).toEqual([true, false]);
    expect(partner(s(1.81)).face.eyeBlinkRight).toBeGreaterThan(0.9);
  },
  "flash-lantern": (s) => {
    const f = s(1.52);
    const lamp = f.props.find((p) => p.id === "lamp"),
      bag = f.props.find((p) => p.id === "satchel");
    if (!lamp || !bag) throw Error("Missing load");
    expect(lamp.at[1] - bag.at[1]).toBeGreaterThan(0.9);
    expect(gap(bag.at, point(f, "leftHand"))).toBeLessThan(0.18);
    expect(s(2.69).face.jawOpen).toBeGreaterThan(0.5);
  },
  "flash-dash": (s) => {
    expect(point(s(1.45), "leftHand")[1]).toBeGreaterThan(point(s(1.45), "head")[1]);
    expect(point(s(3.42), "hips")[2]).toBeGreaterThan(4);
    expect(point(s(1.72), "hips")[2] - point(s(1.45), "hips")[2]).toBeLessThan(0.18);
  },
  "flash-field": (s) => {
    for (const hand of ["leftHand", "rightHand"]) {
      for (const t of [1.1, 1.35, 1.62, 2]) expect(point(s(t), hand)[2]).toBeCloseTo(0.52, 4);
      expect(point(s(2.4), hand)[2]).toBeLessThan(0.18);
    }
    expect(point(s(2.4), "hips")[1]).toBeLessThan(0.56);
  },
  "flash-crowd": (s) => {
    expect(partner(s(1.07)).face.eyeBlinkLeft ?? 0).toBe(0);
    expect(partner(s(1.31)).face.eyeBlinkLeft).toBeGreaterThan(0.85);
    expect(point(partner(s(1.07)), "hips")[1] - point(partner(s(1.78)), "hips")[1]).toBeGreaterThan(
      0.2,
    );
  },
};

it("lists a specific motion observation for each study", () => {
  expect(suite.map((s) => s.id).sort()).toEqual(Object.keys(checks).sort());
});

it.each(suite)(
  "$id keeps an instantaneous flash independent of its delayed response",
  ({ id, request }) => {
    const p = builder.compile(rig, builder.decode(JSON.parse(JSON.stringify(request))));
    const time = request.events?.[0]?.time;
    if (time === undefined) throw Error("No marker");
    const snap = (t: number) => p.sample(t);
    const peak = snap(time);
    // Unlit material still has a geometric frame. Inspect optical coverage
    // at the sample itself, including a backwards seek across the flash.
    const visible = (f: MotionFrame) =>
      f.props.some((prop) => (prop.opacity ?? 0) > 0 && (prop.emission ?? 0) > 0);
    expect(visible(peak)).toBe(true);
    expect(peak.face.eyeBlinkLeft ?? 0).toBe(0);
    expect(snap(time + 0.1).face.eyeBlinkLeft).toBeGreaterThan(0.9);
    expect(visible(snap(time + 0.18))).toBe(false);
    expect(visible(snap(time - 0.05))).toBe(false);
    expect(snap(time)).toEqual(peak);
    checks[id]?.(snap);
  },
);
