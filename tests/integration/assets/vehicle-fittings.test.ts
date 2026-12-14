import { expect, it } from "vitest";
import { applyPose, type GalleryModel, type GalleryValues } from "@scenurgy/asset-sdk";
import {
  createMechanismState,
  compileDirectMechanismRig,
  type MechanismPose,
} from "@scenurgy/asset-runtime/mechanisms";
import { mechanismAddressKey, validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { interval } from "./live-geometry";

const truck = "modular-truck",
  bike = "motorcycle",
  ship = "procedural-ships";
const levels = ["near", "mid", "far"] as const;

/** @param id - Real installed card. @param options - Independent pin edits.
 * @param preset - Stable UI name when exercising the documented picture.
 * @returns The actual partition used by the worker, plus its unsplit cost. */
async function build(id: string, options: GalleryValues, preset?: string) {
  const card = vehicles.find((c) => c.id === id);
  const base = preset ? card?.presets.find((p) => p.name === preset) : card?.presets[0];
  if (!card || !base) throw Error("Missing vehicle card");
  const raw = await card.build({ ...base.values, ...options });
  const model = bindMechanisms(raw);
  const count = (m: GalleryModel) => m.meshes.reduce((n, mesh) => n + mesh.indices.length, 0);
  expect(count(model)).toBe(count(raw));
  return { model, extra: model.meshes.length - raw.meshes.length };
}

/** @param model - Worker output. @param id - The action.
 * @param path - Qualifying occurrence for duplicate left/right actions.
 * @returns The fixed tick runtime sampled without modifying the provider. */
function motion(model: GalleryModel, id: string, path?: string) {
  const manifest = model.mechanisms;
  validateMechanismManifest(manifest);
  const control = manifest.controls.find((c) => c.id === id && (!path || c.path?.includes(path)));
  if (!control) throw Error("Missing control " + id);
  const state = createMechanismState(manifest);
  state.setTarget(control, control.initial === 0 ? 1 : 0, 0);
  return { control, state, end: state.poses(control.durationTicks) };
}

/** @param model - Material fragments before or after articulation.
 * @param poses - Live rigid deltas. @returns Bounds by exact moving owner
 * from the actual referenced triangles, not datum or collision metadata. */
function trailerExtents(model: GalleryModel, poses: readonly MechanismPose[]) {
  const map = new Map(poses.map((p) => [p.part, p]));
  const boxes = new Map<string, number[]>();
  for (const m of model.meshes)
    for (const r of m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }]) {
      if (!r.part.startsWith("trailer")) continue;
      const box = boxes.get(r.part) ?? [
        Infinity,
        Infinity,
        Infinity,
        -Infinity,
        -Infinity,
        -Infinity,
      ];
      boxes.set(r.part, box);
      const pose = map.get(r.part);
      for (const i of m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount)) {
        const v = [
          m.positions[3 * i] ?? NaN,
          m.positions[3 * i + 1] ?? NaN,
          m.positions[3 * i + 2] ?? NaN,
        ] as const;
        const vertex = pose
          ? applyPose(v, { position: pose.translation, rotation: pose.rotation })
          : v;
        for (const [dim, x] of vertex.entries()) {
          box[dim] = Math.min(box[dim] ?? Infinity, x);
          box[dim + 3] = Math.max(box[dim + 3] ?? -Infinity, x);
        }
      }
    }
  return boxes;
}

// The coupling types have different pivots and scales. Each independent
// comparison keeps its own live poses, opposite-yaw oracle and reset check.
for (const trailerKind of ["semi", "drawbar"]) {
  it.each(levels)(
    "two trailer %s swing (" +
      trailerKind +
      ") matches independently authored opposite yaw for every visible owner",
    async (lod) => {
      const common = {
        lod,
        trailerKind,
        scale: trailerKind === "semi" ? 0.65 : 2.5,
        bodyKind: "none",
        secondAngle: -29,
      };
      const preset = "Jetty · Containers";
      const { model, extra } = await build(truck, { ...common, trailerAngle: 32 }, preset);
      const target = await build(truck, { ...common, trailerAngle: -32 }, preset);
      // Original fittings budget plus at most eight split finishes per rolling axle.
      const axles = new Set(
        model.mechanisms?.controls
          .filter((c) => c.id === "roll")
          .flatMap((c) => c.outputs.map((o) => o.part.split(".").slice(0, 3).join("."))),
      );
      expect(extra).toBeLessThan(40 + 8 * axles.size);
      const { control } = motion(model, "swing");
      const manifest = model.mechanisms;
      validateMechanismManifest(manifest);
      const rig = compileDirectMechanismRig(manifest, model.motionParents);
      const end = rig.sample(new Map([[mechanismAddressKey(control), 0]]));
      expect(control.initial).toBe(1);
      const posed = trailerExtents(model, end),
        oracle = trailerExtents(target.model, []);
      expect(oracle.size).toBeGreaterThan(50);
      expect(oracle.has("trailer2.tongue")).toBe(true);
      expect(oracle.has(trailerKind === "semi" ? "trailer1.kingpin" : "trailer1.tongue")).toBe(
        true,
      );
      const direct = new Set(control.outputs.map((o) => o.part));
      const children = (model.motionParents ?? []).filter((link) => direct.has(link.parent));
      expect(children.length).toBeGreaterThan(0);
      expect(new Set([...direct, ...children.map((link) => link.part)])).toEqual(
        new Set(oracle.keys()),
      );
      let worst = 0;
      for (const [owner, box] of oracle)
        for (const [j, n] of box.entries())
          worst = Math.max(worst, Math.abs(n - (posed.get(owner)?.[j] ?? NaN)));
      expect(worst).toBeLessThan(0.00003);
      expect(trailerExtents(model, rig.sample(new Map()))).toEqual(trailerExtents(model, []));
    },
  );
}

it.each(levels)(
  "mirror stalks leave the truck shell and companion mirror fixed at %s",
  async (lod) => {
    for (const mirrors of ["camera", "split"]) {
      const { model } = await build(truck, { lod, mirrors, mirrorReach: 80, trailerCount: 0 });
      const { state, control, end } = motion(model, "fold", "left");
      const pivot = control.outputs[0];
      if (pivot?.kind !== "hinge") throw Error("Missing mirror line");
      expect(control.outputs.every((o) => o.part.startsWith("truck.cab.left.mirror"))).toBe(true);
      const left = "truck.cab.left.mirror",
        right = "truck.cab.right.mirror";
      expect(interval(model, left, end, 2)[1]).toBeLessThan(interval(model, left, [], 2)[1] - 0.05);
      expect(interval(model, right, end)).toEqual(interval(model, right, []));
      for (const tick of [0, 7, 19, 31, 42]) {
        const poses = state.poses(tick);
        expect(interval(model, left, poses)[1]).toBeLessThan(pivot.pivot[0]);
        if (mirrors === "split")
          expect(interval(model, left + ".wide.glass", poses)[1]).toBeLessThan(pivot.pivot[0]);
      }
    }
  },
);

it("does not expose articulation with no mirror, a locked short drawbar or an isolated cab", async () => {
  const { model } = await build(truck, { mirrors: "none", trailerCount: 0 });
  expect(model.mechanisms?.controls.map((c) => c.id)).toEqual(["roll"]);
  const stowed = await build(truck, {
    mirrors: "none",
    bodyKind: "dump",
    dumpTilt: 25,
    trailerKind: "drawbar",
    trailerCount: 1,
    trailerAngle: 0,
    hitchGap: 0.65,
  });
  expect(stowed.model.mechanisms?.controls.map((c) => c.id)).toEqual(["roll", "roll"]);
});

it.each(levels)(
  "motorcycle %s: spindle owns the wheel, not the pin, calipers, grip or guard",
  async (lod) => {
    for (const scale of [0.5, 2]) {
      const stand = scale === 2 ? "centre" : "side";
      const { model, extra } = await build(bike, {
        lod,
        scale,
        stand,
        frontBrake: "twinDisc",
        pullback: 0.34,
      });
      // Include the fork, swingarm and loaded carriers behind the two
      // spindles. Still one partition per unique motion × material.
      expect(model.mechanisms?.controls.filter((c) => c.id === "compress")).toHaveLength(2);
      expect(extra).toBeLessThanOrEqual(29);
      const { control, state: wheels, end } = motion(model, "turn", "front");
      const owners = new Set(control.outputs.map((o) => o.part));
      for (const member of ["rim", "tyre", "hub", "leftBrake", "rightBrake"])
        expect(owners.has("bike.front." + member)).toBe(true);
      for (const member of ["hub.pin", "leftBrake.caliper", "rightBrake.caliper", "guard"]) {
        const part = "bike.front." + member;
        expect(owners.has(part)).toBe(false);
        expect(interval(model, part, end, 1)).toEqual(interval(model, part, [], 1));
      }
      const spoke = control.outputs.find((o) => o.part.includes(".spoke"));
      if (!spoke) throw Error("Fixture needs a visible spoke");
      const before = interval(model, spoke.part, [], 1);
      const quarter = interval(
        model,
        spoke.part,
        wheels.poses(Math.floor(control.durationTicks / 4)),
        1,
      );
      expect(quarter).not.toEqual(before);
      const full = interval(model, spoke.part, end, 1);
      expect(full[0]).toBeCloseTo(before[0], 6);
      expect(full[1]).toBeCloseTo(before[1], 6);
      const standMotion = motion(model, "lift");
      const shoe = "bike.frame.leftStand.shoe";
      expect(standMotion.control.outputs.length).toBe(stand === "side" ? 2 : 4);
      for (const tick of [0, 2, 7, 12, 16, 21, 24])
        expect(interval(model, shoe, standMotion.state.poses(tick), 1)[0]).toBeGreaterThanOrEqual(
          -1e-6,
        );
      expect(interval(model, shoe, standMotion.end, 1)[0]).toBeGreaterThan(0.02 * scale);
      if (lod === "far")
        expect(model.mechanisms?.controls.some((c) => c.id === "pull")).toBe(false);
      else
        for (const side of ["left", "right"]) {
          const lever = motion(model, "pull", side);
          const name = "bike.cockpit." + side;
          expect(lever.control.outputs.map((o) => o.part)).toEqual([name + ".lever"]);
          expect(interval(model, name + ".lever", lever.end, 2)).not.toEqual(
            interval(model, name + ".lever", [], 2),
          );
          expect(interval(model, name + ".grip", lever.end, 2)).toEqual(
            interval(model, name + ".grip", [], 2),
          );
        }
    }
  },
);

it.each(levels)(
  "ship %s: the guard stays bolted, the side wheels turn and the running lights sit on real glass",
  async (lod) => {
    const { model, extra } = await build(ship, { lod }, "Delta paddle saloon");
    if (lod === "far") {
      expect(model.mechanisms).toBeUndefined();
      expect(model.lightControls).toBeUndefined();
      return;
    }
    expect(model.lightControls).toHaveLength(2);
    for (const c of model.lightControls ?? []) {
      const lamp = model.stage?.lights?.find((l) => l.id === c.light);
      if (!lamp) throw Error("Lens without light");
      for (const axis of [0, 1, 2] as const) {
        const [a, b] = interval(model, c.lens, [], axis);
        expect(lamp.at[axis]).toBeCloseTo((a + b) / 2, 4);
      }
    }
    const { control, state, end } = motion(model, "turn");
    expect(control.outputs).toHaveLength(50);
    expect(extra).toBeLessThan(8);
    for (const name of ["vessel.wheelport", "vessel.wheelstarboard"]) {
      expect(interval(model, name + ".guard", end, 1)).toEqual(
        interval(model, name + ".guard", [], 1),
      );
      const start = interval(model, name + ".blade0", [], 1)[1];
      const halfway = interval(model, name + ".blade0", state.poses(control.durationTicks / 2), 1);
      expect(halfway[1]).toBeLessThan(start - 1);
      expect(interval(model, name + ".blade0", end, 1)[1]).toBeCloseTo(start, 6);
      const full = interval(model, name + ".guard", [], 0);
      for (const tick of [0, 7, 26, 41, 69, 96]) {
        const now = interval(model, name + ".blade4", state.poses(tick), 0);
        expect(now[0]).toBeGreaterThan(full[0]);
        expect(now[1]).toBeLessThan(full[1]);
      }
    }
  },
);

it.each(["near", "mid"])(
  "ship %s: independent derrick lines and opposite oar banks leave their supports fixed",
  async (lod) => {
    const { model } = await build(ship, { lod }, "Kestrel trawler");
    const { end } = motion(model, "haul", "derrick0");
    const line = "vessel.derrick0.hoist";
    const base = interval(model, line, [], 1),
      pulled = interval(model, line, end, 1);
    expect(pulled[1]).toBeCloseTo(base[1], 5);
    expect(pulled[0]).toBeGreaterThan(base[0]);
    expect(interval(model, "vessel.derrick1.hoist", end, 1)).toEqual(
      interval(model, "vessel.derrick1.hoist", [], 1),
    );
    const { model: wherry } = await build(ship, { lod }, "River wherry");
    const raised = motion(wherry, "raise");
    expect(raised.control.outputs).toHaveLength(4);
    for (const oar of raised.control.outputs) {
      expect(interval(wherry, oar.part, raised.end, 1)[0]).toBeGreaterThan(
        interval(wherry, oar.part, [], 1)[0],
      );
      expect(interval(wherry, oar.part, raised.end, 2)).toEqual(interval(wherry, oar.part, [], 2));
    }
  },
);

it("does not invent fittings for an unequipped hull", async () => {
  const { model } = await build(ship, {
    lod: "near",
    lights: false,
    cranes: 0,
    oars: 0,
    paddle: false,
  });
  expect(model.mechanisms).toBeUndefined();
  expect(model.lightControls).toBeUndefined();
});

it.each(["near", "mid"])(
  "ship %s: mixed oars and floats cannot sweep through each other",
  async (lod) => {
    const { model } = await build(ship, { lod, oars: 13 }, "Delta paddle saloon");
    expect(model.lightControls).toHaveLength(2);
    expect(
      model.mechanisms?.controls.some(({ id }) => id === "turn" || id === "raise") ?? false,
    ).toBe(false);
  },
);
