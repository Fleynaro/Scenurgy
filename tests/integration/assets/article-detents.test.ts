import { expect, it } from "vitest";
import { applyPose, type GalleryModel } from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { createMechanismState, type MechanismPose } from "@scenurgy/asset-runtime/mechanisms";
import { articles } from "@scenurgy/indoor-props-pack/technical";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";

type Level = 0 | 1 | 2;
const lods = [0, 1, 2] as const;

/** @param id - Local technical article ID. @returns Its installed Gallery builder. */
function article(id: string) {
  const b = articles.find((v) => v.id === id);
  if (!b) throw Error("Absent article " + id);
  return b;
}

/** @param id - Article to bind. @param lod - Actual projection, not just a setting.
 * @param edits - Override the first recipe to exercise combinations absent from presets.
 * @returns The worker partition and its independent retained reducer. */
function bind(id: string, lod: Level, edits: Record<string, number> = {}) {
  const b = article(id);
  const values = { ...b.presets[0]?.values, ...edits, lod };
  const model = bindMechanisms(b.build(values));
  const manifest = model.mechanisms;
  validateMechanismManifest(manifest);
  const first = manifest.controls[0];
  if (!first) throw Error("Absent controller");
  return { model, manifest, first, state: createMechanismState(manifest) };
}

/** @param model - Projected stock with semantic triangle ranges.
 * @param part - Exact stock identity, never the outer proxy.
 * @param poses - Current model-space deltas. @param axis - Measurement direction.
 * @returns Actual occupied interval, including telescope scaling where applicable. */
function interval(
  model: GalleryModel,
  part: string,
  poses: readonly MechanismPose[],
  axis: 0 | 1 | 2 = 0,
) {
  const pose = poses.find((v) => v.part === part);
  let lo = Infinity,
    hi = -Infinity;
  for (const m of model.meshes)
    for (const range of m.surfaces ?? []) {
      if (range.part !== part) continue;
      for (const i of m.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount)) {
        const p = [
          m.positions[3 * i] ?? NaN,
          m.positions[3 * i + 1] ?? NaN,
          m.positions[3 * i + 2] ?? NaN,
        ] as const;
        // The only scales under test are axial X. Read real vertices also for
        // the rotary parts, where a centre and a symmetric envelope can lie.
        const value = !pose
          ? p[axis]
          : pose.linear && axis === 0
            ? p[0] * pose.linear[0] + pose.translation[0]
            : applyPose(p, { position: pose.translation, rotation: pose.rotation })[axis];
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
      }
    }
  if (!Number.isFinite(lo + hi)) throw Error("Missing or invalid geometry: " + part);
  return [lo, hi] as const;
}

it.each(lods)("keeps every bead ordered through a mid-stroke reversal at LOD %d", (lod) => {
  const size = 1.32,
    pitch = 0.007 * size,
    gap = 0.213 * size;
  const { model, manifest, first, state } = bind("abacus", lod, {
    size,
    rows: 12,
    beads: 13,
    thickness: 6,
    travel: 213,
    shift: 12,
    stride: 7,
  });
  expect(manifest.controls).toHaveLength(12);
  expect(first.stops).toHaveLength(14);
  const x = Array.from({ length: 13 }, (_, i) => interval(model, "rows.r0bead" + String(i), [])[0]);
  state.setTarget(first, 0, 0);
  for (const tick of [0, 7, 19, 41, 42, 52, 95, 160]) {
    if (tick === 42) state.setTarget(first, 1, tick);
    const pose = new Map(state.poses(tick).map((v) => [v.part, v.translation[0]]));
    let previous = -Infinity;
    for (const [i, origin] of x.entries()) {
      const id = "rows.r0bead" + String(i);
      const dx = pose.get(id);
      if (dx === undefined) throw Error("Lost bead " + id);
      if (!lod) expect(pose.get(id + "Band")).toBe(dx);
      const current = origin + dx;
      expect(current - previous).toBeGreaterThanOrEqual(pitch - 1e-7);
      expect(pose.get("rows.r1bead" + String(i))).toBe(0);
      if (tick === 160) expect(dx).toBeCloseTo(i === 12 ? -gap : 0, 7);
      previous = current;
    }
    expect(pose.has("rails.wire0")).toBe(false);
  }
  state.setTarget(first, 0, 161);
  expect(state.poses(300).find((p) => p.part === "rows.r0bead0")?.translation[0]).toBeCloseTo(
    gap,
    7,
  );
});

it.each(lods)(
  "maintains a true vise gap and telescoping stock on a scaled build at LOD %d",
  (lod) => {
    for (const opening of [0, 109, 170]) {
      const size = 1.47,
        c = 17;
      const { model, first, state } = bind("bench-vise", lod, { size, cheek: c, opening });
      for (const [n, position] of [0, 1, 0.25, opening / 170].entries()) {
        state.setTarget(first, position, 100 * n);
        const poses = state.poses(100 * n + 99);
        const gap =
          interval(model, "jaw.plate1", poses)[0] - interval(model, "jaw.plate-1", poses)[1];
        expect(gap).toBeCloseTo(position * 0.17 * size, 6);
        const left = interval(model, "jaw.plate-1", poses)[1];
        for (const [name, base, length] of [
          ["base.bridge", -1.5 * c, 2.5 * c],
          ["lead.screw", -c, 2 * c + 42],
        ] as const) {
          const [start, end] = interval(model, name, poses);
          expect(start - left).toBeCloseTo((base * size) / 1000, 6);
          expect(end - start).toBeCloseTo(((length + position * 170) * size) / 1000, 6);
        }
        expect(poses.some((v) => v.part === "base.cast")).toBe(false);
      }
    }
  },
);

it.each(lods)("stays attached to the right carriage, spindle or pen nose at LOD %d", (lod) => {
  const writer = bind("typewriter", lod, { size: 1.5, margin: 0.08, width: 400 });
  writer.state.setTarget(writer.first, 1, 0);
  const positions = writer.state.poses(70);
  expect(positions.some((v) => v.part === "carriage.platen")).toBe(true);
  for (const p of positions) {
    expect(p.part).toMatch(/^carriage\./);
    expect(p.translation[0]).toBeCloseTo(0.252, 7);
  }
  const sewing = bind("sewing-machine", lod, { size: 1.5, height: 250 });
  sewing.state.setTarget(sewing.first, 1, 0);
  const raised = sewing.state.poses(30);
  expect(
    interval(sewing.model, "head.needle", raised, 1)[0] -
      interval(sewing.model, "frame.bed", raised, 1)[1],
  ).toBeCloseTo(0.0585, 6);
  expect(raised.find((v) => v.part === "drive.wheel")?.rotation[0]).toBeCloseTo(1, 6);
  expect(raised.some((v) => v.part === "head.presser")).toBe(false);

  for (const tip of [0, 7]) {
    const { model, state, first } = bind("pen", lod, { size: 1.5, tip });
    state.setTarget(first, 0, 0);
    const nose = interval(model, "front.nose", [])[1];
    expect(interval(model, "front.point", state.poses(20))[1]).toBeLessThan(nose);
    state.setTarget(first, 1, 21);
    expect(interval(model, "front.point", state.poses(40))[1] - nose).toBeCloseTo(
      (tip || 3) * 0.0015,
      6,
    );
  }
  const pen = article("pen");
  expect(pen.build({ ...pen.presets[0]?.values, cap: 0, lod }).mechanisms).toBeUndefined();
});

it.each(lods)(
  "moves a toaster lever independently of its knob; no invisible far dials at LOD %d",
  (lod) => {
    const toaster = bind("toaster", lod, { height: 200, lever: 0.47, size: 1.2 });
    const { model, state, first, manifest } = toaster;
    expect(manifest.controls).toHaveLength(lod === 2 ? 1 : 2);
    const lever = "lever.paddle";
    state.setTarget(first, 0, 0);
    const bottom = interval(model, lever, state.poses(30), 1)[0];
    state.setTarget(first, 1, 31);
    expect(interval(model, lever, state.poses(61), 1)[0] - bottom).toBeCloseTo(0.156, 6);
    const phone = article("rotary-phone");
    if (lod === 2) {
      expect(phone.build({ ...phone.presets[0]?.values, lod }).mechanisms).toBeUndefined();
      return;
    }
    const dial = manifest.controls[1];
    if (!dial) throw Error("Missing dial");
    state.setTarget(dial, 0, 62);
    expect(interval(model, "control.line", state.poses(95))[0]).not.toBeCloseTo(
      interval(model, "control.line", [])[0],
    );
    expect(state.read(first, 95).current).toBe(1);
    const rotary = bind("rotary-phone", lod, { holes: 12 });
    rotary.state.setTarget(rotary.first, 1 / 12, 0);
    const turn = rotary.state.poses(90);
    expect(turn).toHaveLength(13);
    expect(turn.some((p) => p.part === "dial.label")).toBe(false);
    expect(interval(rotary.model, "dial.hole0", turn)[0]).not.toBeCloseTo(
      interval(rotary.model, "dial.hole0", [])[0],
    );
  },
);

it.each(["abacus", "rotary-phone", "typewriter", "pen", "bench-vise", "sewing-machine", "toaster"])(
  "restores the exact initial pose and retains the static native recipe: %s",
  (id) => {
    const b = article(id);
    for (const lod of lods)
      for (const { values } of b.presets) {
        expect(b.buildNative(values, lod).mechanisms).toBeUndefined();
        const { mechanisms } = bindMechanisms(b.build({ ...values, lod }));
        if ((id === "rotary-phone" && lod === 2) || (id === "pen" && values.cap === 0)) {
          expect(mechanisms).toBeUndefined();
          continue;
        }
        validateMechanismManifest(mechanisms);
        const state = createMechanismState(mechanisms);
        const initial = state.poses(0);
        for (const c of mechanisms.controls) state.setTarget(c, c.initial === 1 ? 0 : 1, 0);
        expect(state.poses(160)).not.toEqual(initial);
        for (const c of mechanisms.controls) state.setTarget(c, c.initial, 161);
        expect(state.poses(330)).toEqual(initial);
      }
  },
);
