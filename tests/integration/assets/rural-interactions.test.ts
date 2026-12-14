import {
  compileDirectMechanismRig,
  cyclicMechanismFraction,
} from "@scenurgy/asset-runtime/mechanisms";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import { expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { GalleryValues, GalleryModel } from "@scenurgy/asset-sdk";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import cards from "@scenurgy/rural-stock-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import {
  AffineDraw,
  applyMechanismTransform,
} from "../../../apps/client/gallery/interactions/player";
import { retainedMember, rigidPoseError } from "./retained-pose-survey";

/** @param id - Installed Models leaf. @param edits - Normal editor values. */
async function build(id: string, edits: GalleryValues) {
  const card = cards.find((c) => c.id === id);
  if (!card) throw Error("Missing rural card");
  return bindMechanisms(await card.build({ ...card.presets[0]?.values, ...edits }));
}

/** @param model - Worker partition. @param part - Stable child.
 * @param j - Coordinate. @param poses - Any evaluated frame. */
function axis(
  model: GalleryModel,
  part: string,
  j: 0 | 1 | 2,
  poses: readonly MechanismPose[] = [],
) {
  const xs = retainedMember(model, part, poses).map((p) => p[j]);
  const low = Math.min(...xs),
    high = Math.max(...xs);
  return { low, high, mid: (low + high) / 2, span: high - low };
}

/** @param m - Renderer input. @param i - Child control index.
 * @param target - Normalized endpoint. No per-tick rebuild. */
function drive(m: GalleryModel, i = 0, target = 1) {
  const plan = m.mechanisms,
    control = plan?.controls[i];
  if (!control) throw Error("No physical joint at this detail");
  const state = createMechanismState(plan);
  state.setTarget(control, target, 0);
  return { control, state, end: state.poses(control.durationTicks) };
}

for (const lod of ["near", "mid", "far"]) {
  it("slides both real leaves without moving the other gable or mullions at " + lod, async () => {
    const edits = {
      lod,
      bays: 1,
      rearDoor: true,
      width: 3.72,
      door: 0.41,
      opening: 0.27,
      missing: 1,
    };
    const model = await build("greenhouse", edits);
    const { control, state, end } = drive(model);
    expect(control.path).toEqual(["front"]);
    expect(control.outputs).toHaveLength(12);
    for (const [s, name] of [
      [-1, "left"],
      [1, "right"],
    ] as const) {
      for (const child of ["pane.0", "handle.0", "door.rail.-1", "door.stile.1"]) {
        const suffix = name + "." + child;
        const id = "front." + suffix;
        expect(axis(model, id, 0, end).mid - axis(model, id, 0).mid).toBeCloseTo(
          s * 1.86 * 0.41 * 0.73,
          6,
        );
        expect(retainedMember(model, "rear." + suffix, end)).toEqual(
          retainedMember(model, "rear." + suffix),
        );
      }
    }
    expect(retainedMember(model, "front.rail.track", end)).toEqual(
      retainedMember(model, "front.rail.track"),
    );
    const rear = model.mechanisms?.controls[1];
    if (!rear) throw Error("Rear door not addressed");
    state.setTarget(rear, 1, 0);
    expect(
      rigidPoseError(model, state.poses(300), await build("greenhouse", { ...edits, opening: 1 })),
    ).toBeLessThan(2e-6);
    state.setTarget(rear, 0, 300);
    state.setTarget(control, 0, 300);
    expect(
      rigidPoseError(model, state.poses(600), await build("greenhouse", { ...edits, opening: 0 })),
    ).toBeLessThan(2e-6);
    expect((await build("greenhouse", { lod, rearDoor: false })).mechanisms?.controls).toHaveLength(
      1,
    );
  });

  it(
    "pays out exactly to the bail, including stop, reverse and real Babylon affine matrices at " +
      lod,
    async () => {
      const model = await build("draw-well", {
        lod,
        bore: 0.74,
        height: 1.35,
        lift: 1.32,
        drop: 0.13,
        coils: 16,
      });
      const { control, state } = drive(model);
      const spool = "winch.rope.drop",
        rope = retainedMember(model, spool);
      const engine = new NullEngine();
      try {
        const source = new AffineDraw("rope", new Scene(engine)),
          scratch = Matrix.Identity();
        const drum = axis(model, "winch.axle.0", 1).mid;
        const last = control.durationTicks;
        for (const tick of [0, 10, 76, 145, last, last + 20, last + 40, last * 3, last * 6]) {
          if (tick === 145) state.stop(control, tick);
          if (tick === last) state.setTarget(control, 0, tick);
          if (tick === last * 3) state.setTarget(control, 1, tick);
          const position = state.read(control, tick).current;
          const poses = state.poses(tick),
            pose = poses.find((o) => o.part === spool);
          if (!pose) throw Error("Dropped winding rope");
          applyMechanismTransform(source, pose, scratch);
          const matrix = source.computeWorldMatrix(true);
          const spans = rope.map((p) => Vector3.TransformCoordinates(new Vector3(...p), matrix).y);
          const bottom = 0.12 + (2.67 - 0.79) * (1 - position);
          expect(Math.max(...spans)).toBeCloseTo(drum, 5);
          expect(Math.min(...spans)).toBeCloseTo(bottom + 0.46, 5);
          for (const side of [-1, 1]) {
            const bail = retainedMember(model, "pail.bail." + String(side), poses);
            expect(
              bail.some((p) => Math.hypot(p[0], p[1] - Math.min(...spans), p[2] - 0.089) < 2e-6),
            ).toBe(true);
          }
          expect(axis(model, "pail.floor.0", 1, poses).low).toBeCloseTo(bottom, 6);
          expect(axis(model, "upper.band.0", 1, poses).mid).toBeCloseTo(bottom + 0.243, 6);
          expect(axis(model, "lower.band.0", 1, poses).mid).toBeCloseTo(bottom + 0.047, 6);
          expect(axis(model, "pail.stave.5", 1, poses).low).toBeCloseTo(bottom, 6);
          const radians = ((position - 0.13) * (2.67 - 0.79)) / 0.089;
          expect(axis(model, "winch.handle.0", 1, poses).mid).toBeCloseTo(
            drum - 0.23 * Math.cos(radians) - 0.11 * Math.sin(radians),
            5,
          );
          expect(retainedMember(model, "west.post.0", poses)).toEqual(
            retainedMember(model, "west.post.0"),
          );
        }
        expect(state.read(control, last * 6).current).toBe(1);
      } finally {
        engine.dispose();
      }
      expect((await build("draw-well", { lod, windlass: false })).mechanisms).toBeUndefined();
      const empty = await build("draw-well", { lod, bucket: false });
      expect(drive(empty).control.outputs.every((o) => o.kind === "hinge")).toBe(true);
    },
  );

  it(
    "tips the sprung tray and shoes around the stationary axle, for single and paired wheels at " +
      lod,
    async () => {
      for (const paired of [false, true]) {
        const model = await build("wheelbarrow", {
          lod,
          paired,
          spokes: paired ? 0 : 13,
          radius: 0.36,
          floor: 0.32,
          width: 0.48,
          reach: 0.85,
        });
        const { state, end } = drive(model);
        for (const part of [
          "tray.floor.0",
          "tray.wall.side.left",
          "left.foot.0",
          "right.foot.0",
          "right.grip.0",
          "frame.beam.0",
        ]) {
          expect(axis(model, part, 1, end).mid).toBeGreaterThan(axis(model, part, 1).mid + 0.6);
          for (let i = 0; i <= 108; i += 6)
            expect(axis(model, part, 1, state.poses(i)).low).toBeGreaterThanOrEqual(-1e-6);
        }
        for (const part of [
          "frame.axle.0",
          ...(paired ? ["east.core.0", "west.tire.15"] : ["centre.tire.15", "centre.spoke.4"]),
        ])
          expect(retainedMember(model, part, end)).toEqual(retainedMember(model, part));
        if (lod === "near") expect(axis(model, "right.bolt.0", 1, end).mid).toBeGreaterThan(1);
      }
    },
  );

  it(
    "indexes rotor blades, spokes and rim together, refusing a ground strike at " + lod,
    async () => {
      const model = await build("windpump", {
        lod,
        azimuth: 0,
        blades: 9,
        pitch: 33,
        radius: 1.27,
      });
      const { end } = drive(model);
      const c = Math.cos(Math.PI / 9),
        s = Math.sin(Math.PI / 9);
      for (const part of ["rotor.spoke.0", "rotor.blade.2", "rotor.rim.7", "rotor.hub.0"]) {
        const old = retainedMember(model, part);
        const error = retainedMember(model, part, end).reduce((worst, q, i) => {
          const p = old[i];
          if (!p) throw Error("Lost rotor member");
          return Math.max(
            worst,
            Math.hypot(
              q[0] - (c * p[0] - s * (p[1] - 5.8)),
              q[1] - (5.8 + s * p[0] + c * (p[1] - 5.8)),
              q[2] - p[2],
            ),
          );
        }, 0);
        expect(error).toBeLessThan(2e-6);
      }
      for (const part of ["tail.vane.1", "drive.pump.0", "es.post.0"])
        expect(retainedMember(model, part, end)).toEqual(retainedMember(model, part));
      const large = {
        lod,
        height: 3.5,
        radius: 2.65,
        blades: 4,
        pitch: 0,
        chord: 0.89,
        azimuth: 0,
      };
      expect((await build("windpump", large)).mechanisms).toBeUndefined();
      const stripped = await build("windpump", { ...large, missing: 1, rim: false });
      expect(drive(stripped).control.outputs.some((o) => o.part === "rotor.spoke.3")).toBe(true);
    },
  );

  it(
    "articulates either hand of the inlet without moving the liquid or clipping the lip at " + lod,
    async () => {
      for (const valveSide of [true, false]) {
        const model = await build("stock-trough", {
          lod,
          valveSide,
          width: 0.44,
          length: 0.99,
          spout: 0.14,
          gauge: 0.055,
          lip: true,
          fill: 1,
        });
        const { state, control, end } = drive(model);
        const valve = model.mechanisms?.controls[1];
        if (!valve) throw Error("Missing lever");
        expect(axis(model, "fill.spout.0", 2, end).mid).toBeGreaterThan(0.12);
        expect(axis(model, "fill.spout.0", 2, end).high).toBeLessThan(0.22 - 0.055 * 0.79);
        for (const part of ["fill.handle.0", "fill.valve.0", "fill.inlet.stem", "basin.water.line"])
          expect(retainedMember(model, part, end)).toEqual(retainedMember(model, part));
        state.setTarget(valve, 1, 90);
        state.setTarget(control, 0, 90);
        const back = state.poses(180);
        expect(axis(model, "fill.spout.0", 2, back).mid).toBeLessThan(-0.12);
        const before = axis(model, "fill.handle.0", 1),
          after = axis(model, "fill.handle.0", 1, back);
        expect(after.span).toBeGreaterThan(before.span + 0.006);
        expect(after.low).toBeGreaterThan(0.14 + 0.51 + 0.055 * 0.79);
        expect(retainedMember(model, "basin.water.line", back)).toEqual(
          retainedMember(model, "basin.water.line"),
        );
      }
      expect((await build("stock-trough", { lod, plumbing: false })).mechanisms).toBeUndefined();
    },
  );
}

for (const lod of ["near", "mid", "far"])
  it(
    "rolls the fitted tread independently of handle travel without crossing grade at " + lod,
    async () => {
      for (const paired of [true, false]) {
        const radius = paired ? 0.36 : 0.12;
        const model = await build("wheelbarrow", {
          lod,
          paired,
          radius,
          spokes: paired ? 0 : 7,
          width: 0.63,
        });
        const { state, control } = drive(model, 0, 0.2);
        const roll = model.mechanisms?.controls[1];
        if (!roll) throw Error("Missing running gear");
        expect([roll.path, roll.id]).toEqual([["running-gear"], "roll"]);
        expect(new Set(roll.outputs.map((o) => o.part.split(".")[0]))).toEqual(
          new Set(paired ? ["west", "east"] : ["centre"]),
        );
        const start = control.durationTicks;
        state.setTarget(roll, 1, start);
        const raised = state.poses(start);
        const axle = axis(model, "frame.axle.0", 0).mid;
        for (const group of paired ? ["west", "east"] : ["centre"]) {
          // Independent coordinate reconstruction catches the wrong sign, a
          // hub offset, half-speed spokes and rims omitted by batching.
          for (const suffix of ["tire.15", "rim.9", "hub.0", paired ? "core.0" : "spoke.3"]) {
            const part = group + "." + suffix;
            const rest = retainedMember(model, part);
            for (const dt of [1, 17, 45, 89, 90]) {
              const moved = retainedMember(model, part, state.poses(start + dt));
              const a = (2 * Math.PI * dt) / 90,
                c = Math.cos(a),
                s = Math.sin(a);
              const delta = moved.reduce((worst, q, i) => {
                const p = rest[i];
                if (!p) throw Error("Lost wheel vertex");
                return Math.max(
                  worst,
                  Math.hypot(
                    q[0] - axle - (p[0] - axle) * c + (p[1] - radius) * s,
                    q[1] - radius - (p[0] - axle) * s - (p[1] - radius) * c,
                    q[2] - p[2],
                  ),
                );
              }, 0);
              expect(delta).toBeLessThan(2e-6);
            }
          }
          // Every point of every triangular face lies inside this convex
          // cylinder if its vertices do. That proves clearance for ALL angles.
          let outer = 0;
          for (let i = 0; i < 20; i++)
            for (const [x, y] of retainedMember(model, group + ".tire." + String(i)))
              outer = Math.max(outer, Math.hypot(x - axle, y - radius));
          expect(outer).toBeCloseTo(radius, 6);
        }
        state.stop(roll, start + 17);
        const snapshot = state.snapshot();
        const restored = createMechanismState(model.mechanisms, snapshot);
        restored.setTarget(roll, 0, 300);
        expect(restored.read(roll, 300).current).toBeCloseTo(17 / 90);
        expect(restored.read(roll, 600).current).toBe(0);
        expect(restored.read(control, 600).current).toBe(0.2);
        for (const part of ["frame.axle.0", "tray.floor.0", "left.grip.0"])
          expect(retainedMember(model, part, state.poses(start + 50))).toEqual(
            retainedMember(model, part, raised),
          );
        expect(model.meshes.length).toBeLessThanOrEqual(12);
      }
    },
  );

it("replays either sign of measured travel and shaft phase without a command clock", async () => {
  const tau = 2 * Math.PI;
  for (const [id, controlId, part] of [
    ["wheelbarrow", "roll", "centre.spoke.3"],
    ["windpump", "index", "rotor.spoke.0"],
  ] as const) {
    const m = await build(
      id,
      id === "wheelbarrow" ? { paired: false, spokes: 7, radius: 0.2 } : { azimuth: 0, blades: 9 },
    );
    const c = m.mechanisms?.controls.find((q) => q.id === controlId);
    const hinge = c?.outputs[0];
    if (!c || hinge?.kind !== "hinge" || !m.mechanisms) throw Error("Expected a rotor");
    const rig = compileDirectMechanismRig(m.mechanisms, m.motionParents);
    const [x, y] = hinge.pivot;
    const rest = retainedMember(m, part);
    for (const turns of [14.25, -2.25, 0.25, -0.25]) {
      // The inspector index stroke can span multiple turns; only the
      // measured angle (before dividing by the stroke) wraps at 2π.
      const q = (cyclicMechanismFraction(turns) * tau) / hinge.radians;
      const pose = rig.sample(new Map([[mechanismAddressKey(c), q]]));
      const moved = retainedMember(m, part, pose);
      const s = Math.sign(turns);
      expect(moved.length).toBeGreaterThan(0);
      for (const [i, point] of rest.entries()) {
        expect(moved[i]?.[0]).toBeCloseTo(x - s * (point[1] - y), 5);
        expect(moved[i]?.[1]).toBeCloseTo(y + s * (point[0] - x), 5);
      }
    }
  }
});
