import { expect, it } from "vitest";
import { galleryLensOwners, type GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import cards from "@scenurgy/public-space-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { retainedMember } from "./retained-pose-survey";

/** @param id - Installed card. @param changes - Held-out independent controls.
 * @returns The real Models worker partition, never a fake control table. */
async function build(id: string, changes: GalleryValues = {}) {
  const card = cards.find((entry) => entry.id === id);
  if (!card) throw Error("Missing public fixture");
  return bindMechanisms(await card.build({ ...card.presets[0]?.values, ...changes }));
}

it.each(["near", "mid", "far"])(
  "reads the same gear ratio from actual front and rear hand vertices at %s",
  async (lod) => {
    const radius = 0.81,
      clearance = 1.76,
      bezel = 0.112,
      hand = 0.72;
    const model = await build("street-clock", {
      lod,
      hours: 7,
      minutes: 37,
      twin: true,
      glow: true,
      radius,
      clearance,
      bezel,
      hand,
    });
    const plan = model.mechanisms,
      control = plan?.controls[0];
    if (!plan || !control) throw Error("Missing gear train");
    expect(control.outputs).toHaveLength(4);
    expect(control.initial).toBe(457 / 719);
    expect(model.lightControls?.map((c) => c.lens)).toEqual(["front.dial", "rear.dial"]);
    const state = createMechanismState(plan);
    let tick = 0;
    for (const minute of [0, 195, 390, 585, 719, 457]) {
      state.setTarget(control, minute / 719, tick);
      tick += control.durationTicks;
      for (const face of ["front", "rear"])
        for (const name of ["hour", "minute"]) {
          const angle = (2 * Math.PI * minute) / (name === "hour" ? 720 : 60);
          const points = retainedMember(model, face + "." + name, state.poses(tick));
          // The longest projection along the expected clock direction is exactly
          // the tapered hand tip. Mesh section winding and material merging do not matter.
          const reach = Math.max(
            ...points.map(
              ([x, y]) =>
                (face === "front" ? x : -x) * Math.sin(angle) +
                (y - radius - clearance) * Math.cos(angle),
            ),
          );
          expect(reach).toBeCloseTo(radius * (1 - bezel) * hand * (name === "hour" ? 0.69 : 1), 5);
        }
    }
    const single = await build("street-clock", {
      lod,
      twin: false,
      glow: false,
      hours: 0,
      minutes: 0,
    });
    expect(single.mechanisms?.controls[0]?.outputs).toHaveLength(2);
    expect(single.lightControls).toBeUndefined();
  },
);

it.each(["near", "mid", "far"])(
  "moves one whole cradle while its neighbour, beam and sleeves stay fixed at %s",
  async (lod) => {
    const model = await build("swing", {
      lod,
      seats: 4,
      swing: 23,
      stagger: true,
      height: 2.84,
      clearance: 0.51,
      depth: 0.47,
      back: 0.31,
      planks: 1,
    });
    const plan = model.mechanisms,
      control = plan?.controls[1];
    if (!plan || !control) throw Error("Missing seat drive");
    expect(plan.controls).toHaveLength(4);
    expect(control.initial).toBe(12 / 70);
    expect(
      control.outputs.every((out) => out.part.startsWith("seat1.") && !out.part.endsWith("sleeve")),
    ).toBe(true);
    const state = createMechanismState(plan);
    state.setTarget(control, 1, 0);
    const posed = state.poses(control.durationTicks);
    for (const fixed of ["seat0.slat.0", "seat1.1.sleeve", "frame.axle"])
      expect(retainedMember(model, fixed, posed)).toEqual(retainedMember(model, fixed));
    const points = retainedMember(model, "seat1.slat.0", posed);
    // The axle is fixed, and the centre of a 40 mm thick seat is another
    // 20 mm below the top in its authored frame. Account for that local tilt.
    for (const j of [1, 2] as const) {
      const a = points.map((p) => p[j]);
      const centre = (Math.min(...a) + Math.max(...a)) / 2;
      const target = (35 * Math.PI) / 180,
        delta = (58 * Math.PI) / 180;
      expect(centre).toBeCloseTo(
        j === 1
          ? 2.84 - 2.33 * Math.cos(target) - 0.02 * Math.cos(delta)
          : 2.33 * Math.sin(target) + 0.02 * Math.sin(delta),
        5,
      );
    }
  },
);

it.each(["near", "mid", "far"])(
  "retains the nozzle manifold and its real optical circuits at %s",
  async (lod) => {
    const model = await build("fountain", {
      lod,
      phase: 37,
      jets: 7,
      luminous: true,
      courses: 4,
      emission: 0,
    });
    const plan = model.mechanisms,
      control = plan?.controls[0];
    if (!plan || !control) throw Error("Missing nozzle head");
    expect(control.outputs).toHaveLength(14);
    const state = createMechanismState(plan);
    state.setTarget(control, 0.25, 0);
    const frame = state.poses(control.durationTicks);
    // Every vertex of the first stream lies within a jet radius of the +Z plane.
    const stream = retainedMember(model, "jet0.stream", frame);
    expect(Math.max(...stream.map(([x]) => Math.abs(x)))).toBeLessThan(0.017);
    expect(Math.min(...stream.map(([, , z]) => z))).toBeGreaterThan(0);
    expect(retainedMember(model, "tower.crown", frame)).toEqual(
      retainedMember(model, "tower.crown"),
    );
    const circuits = model.lightControls ?? [];
    expect(circuits.flatMap(galleryLensOwners)).toHaveLength(lod === "far" ? 0 : 4);
    // Partitioning consumes a dormant rating and installs it at zero, exactly once.
    for (const circuit of circuits) {
      expect(circuit.initial).toBe(0);
      expect(circuit.standby).toBeUndefined();
      expect(model.stage?.lights?.filter((lamp) => lamp.id === circuit.light)).toHaveLength(1);
    }
    expect(
      (await build("fountain", { lod, fill: 0, jets: 7 })).mechanisms?.controls[0]?.outputs,
    ).toHaveLength(7);
    expect((await build("fountain", { lod, jets: 0 })).mechanisms).toBeUndefined();
    const solid = await build("memorial", {
      lod,
      illuminated: true,
      bands: 5,
      turned: false,
      round: true,
    });
    expect(solid.lightControls?.flatMap(galleryLensOwners).sort()).toEqual(
      Array.from({ length: 5 }, (_, i) => "spire.band." + String(i)),
    );
    expect(
      (await build("memorial", { lod, illuminated: true, bands: 0 })).lightControls,
    ).toBeUndefined();
  },
);

it("keeps wholly passive street objects free of controls", async () => {
  for (const id of ["basketball-hoop", "climbing-frame", "pergola", "sports-goal"]) {
    const model = await build(id);
    expect(model.mechanisms).toBeUndefined();
    expect(model.lightControls).toBeUndefined();
  }
});
