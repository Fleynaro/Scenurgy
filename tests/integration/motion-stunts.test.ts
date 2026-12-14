import { beforeAll, expect, it } from "vitest";
import { HumanMotionBuilder, humanMotion } from "@scenurgy/animations-pack";
import type { AssetRig, MotionFrame, MotionProgram, MotionVec } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { charactersManifest, defaults, linkHuman, palette } from "@scenurgy/characters-pack";

/** @param height - Rehearsal stature in metres.
 * @param build - Normalized body shape.
 * @returns The actual character palette, including roll leaves and phalanges. */
async function actor(height: number, build: number) {
  const parameters = { ...defaults, height, femininity: build };
  const model = await buildGalleryProvider(
    charactersManifest,
    linkHuman,
    parameters,
    2,
    814,
    palette(parameters, 2),
  );
  if (!model.rig) throw Error("Missing stunt rig");
  return model.rig;
}

const builder = new HumanMotionBuilder();
const stunts = humanMotion.presets.filter((p) => p.category === "Aerial acrobatics");
let reference: AssetRig;
beforeAll(async () => {
  reference = await actor(1.76, defaults.femininity);
});

/** @param a - Earlier pivot. @param b - Later pivot. @returns Separation in metres. */
function distance(a: MotionVec, b: MotionVec) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** @param program - A compiled request with no access to preset metadata.
 * @param duration - Take length in seconds.
 * @returns Observations of final rig pivots and rendered props at normalized phases. */
function inspect(program: MotionProgram, duration: number) {
  const sample = (phase: number) => program.sample(duration * phase);
  const point = (phase: number, name: string) => {
    const position = sample(phase).positions[reference.joints.findIndex((j) => j.id === name)];
    if (!position) throw Error("Unknown pivot " + name);
    return position;
  };
  const prop = (phase: number, name: string) => {
    const item = sample(phase).props.find((p) => p.id === name);
    if (!item) throw Error("Unknown prop " + name);
    return item.at;
  };
  const pin = (name: string, start: number, end: number) => {
    const first = point(start, name);
    for (let i = 0; i <= 4; i++) {
      const phase = start + ((end - start) * i) / 4;
      expect(sample(phase).targets.some((t) => t.joint === name && t.contact)).toBe(true);
      expect(distance(first, point(phase, name))).toBeLessThan(0.001);
    }
  };
  return { point, prop, pin, sample };
}

/** Landmarks in reference metres. The choreography lives in the requests,
 * these checks only see the resulting positions and contact windows. */
const observations: Record<string, (x: ReturnType<typeof inspect>) => void> = {
  "stunt-front-tuck": ({ point, pin }) => {
    expect(point(0.46, "hips")[1] - point(0.46, "head")[1]).toBeGreaterThan(0.53);
    expect(distance(point(0.48, "leftFoot"), point(0.48, "hips"))).toBeLessThan(0.41);
    expect(point(0.9, "rightFoot")[2]).toBeGreaterThan(0.84);
    pin("rightFoot", 0.71, 1);
  },
  "stunt-cartwheel": ({ point, pin }) => {
    pin("leftHand", 0.44, 0.495);
    pin("rightHand", 0.505, 0.56);
    expect(point(0.5, "leftHand")[1]).toBeLessThan(0.07);
    expect(point(0.5, "rightFoot")[0] - point(0.5, "leftFoot")[0]).toBeGreaterThan(1.64);
    expect(point(0.5, "leftFoot")[1] - point(0.5, "head")[1]).toBeGreaterThan(0.72);
  },
  "stunt-spin": ({ point, sample }) => {
    // At half a revolution the left hip is on the negative world X side.
    expect(point(0.48, "leftThigh")[0]).toBeLessThan(-0.08);
    expect(point(0.88, "leftThigh")[0]).toBeGreaterThan(0.08);
    expect(sample(0.48).support).toHaveLength(0);
    const span = (phase: number) => distance(point(phase, "leftHand"), point(phase, "rightHand"));
    expect(span(0.74) - span(0.48)).toBeGreaterThan(0.49);
  },
  "stunt-hurdle": ({ point, prop }) => {
    const beam = prop(0.48, "beam");
    expect(point(0.44, "leftFoot")[2]).toBeGreaterThan(beam[2]);
    expect(point(0.44, "rightFoot")[2]).toBeLessThan(beam[2]);
    for (const joint of ["leftFoot", "rightFoot"]) {
      const phase = Array.from({ length: 41 }, (_, i) => 0.33 + i * 0.006).find(
        (t) => point(t, joint)[2] > beam[2],
      );
      if (phase === undefined) throw Error("Foot stayed behind the beam");
      expect(point(phase, joint)[1] - beam[1]).toBeGreaterThan(0.17);
    }
  },
  "stunt-pike": ({ point }) => {
    for (const side of ["left", "right"]) {
      const heel = point(0.49, side + "Foot");
      expect(Math.abs(heel[1] - point(0.49, "hips")[1])).toBeLessThan(0.06);
      expect(heel[2] - point(0.49, "hips")[2]).toBeGreaterThan(0.77);
      expect(point(0.49, side + "Middle3")[2] - point(0.49, side + "Shin")[2]).toBeGreaterThan(
        0.31,
      );
    }
  },
  "stunt-drop": ({ point, pin }) => {
    pin("leftFoot", 0.06, 0.26);
    expect(point(0.1, "leftFoot")[1] - point(1, "leftFoot")[1]).toBeCloseTo(0.5, 3);
    expect(point(1, "hips")[1] - point(0.69, "hips")[1]).toBeGreaterThan(0.19);
    pin("leftFoot", 0.65, 1);
  },
  "stunt-vault": ({ point, pin, prop }) => {
    pin("leftHand", 0.37, 0.45);
    pin("rightHand", 0.37, 0.45);
    const pad = prop(0.5, "pad");
    expect(point(0.5, "hips")[1] - pad[1]).toBeGreaterThan(0.22);
    expect(point(0.5, "leftFoot")[0]).toBeGreaterThan(pad[0] + 0.5);
    expect(point(0.5, "rightFoot")[0]).toBeLessThan(pad[0] - 0.5);
  },
  "stunt-rebound": ({ point, pin }) => {
    pin("rightFoot", 0.45, 0.51);
    expect(point(0.47, "hips")[0]).toBeLessThan(-0.84);
    expect(point(0.63, "rightFoot")[1]).toBeGreaterThan(0.39);
    expect(point(1, "hips")[0]).toBeGreaterThan(0.54);
  },
};

it("supplies a distinct trajectory check for every stunt", () => {
  expect(stunts.map((p) => p.id).sort()).toEqual(Object.keys(observations).sort());
});

it.each(stunts)("$id preserves the choreography through a JSON round trip", ({ id, request }) => {
  const observe = observations[id];
  if (!observe) throw Error("Missing stunt observations for " + id);
  const score = builder.decode(JSON.parse(JSON.stringify(request)));
  observe(inspect(builder.compile(reference, score), score.duration));
});

it.each([
  [1.55, 0.68],
  [1.96, 0.15],
])("retargets at %s m without pops, floor crossings or lost anchors", async (height, shape) => {
  const rig = await actor(height, shape);
  for (const { id, request } of stunts) {
    const program = builder.compile(rig, request);
    const count = Math.ceil(request.duration * 60);
    let previous: MotionFrame | undefined;
    let minimum = Infinity,
      peak = 0,
      angular = 0;
    const failures = new Set<string>();
    for (let step = 0; step <= count; step++) {
      const frame = program.sample((request.duration * step) / count);
      for (const d of frame.diagnostics)
        if (d.code !== "balance") failures.add(d.code + " " + String(d.track));
      for (const [i, now] of frame.positions.entries()) {
        minimum = Math.min(minimum, now[1]);
        const last = previous?.positions[i],
          a = previous?.rotations[i],
          b = frame.rotations[i];
        if (!last || !a || !b) continue;
        peak = Math.max(peak, (distance(last, now) * count) / request.duration);
        const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
        angular = Math.max(
          angular,
          (2 * Math.acos(Math.min(1, Math.abs(dot))) * count) / request.duration,
        );
      }
      previous = frame;
    }
    expect([...failures], id).toEqual([]);
    expect(minimum, id).toBeGreaterThan(0);
    // Match the catalog's 11 m/s reference guard in stature-relative space.
    // Angular change is scale independent, including the full-turn sign cut.
    expect((peak * 1.76) / height, id).toBeLessThan(11);
    expect(angular, id).toBeLessThan(27);
  }
});
