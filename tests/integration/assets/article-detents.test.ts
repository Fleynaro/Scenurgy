import { expect, it } from "vitest";
import { first, interval } from "./live-geometry";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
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

it.each([
  "abacus",
  "rotary-phone",
  "typewriter",
  "pen",
  "bench-vise",
  "sewing-machine",
  "toaster",
  "pliers",
  "notebook",
  "scissors",
  "tape-measure",
  "hand-drill",
  "camera",
  "computer",
  "monitor",
  "radio",
  "headphones",
  "table-fan",
  "coffee-maker",
  "hair-dryer",
  "smartphone",
  "calculator",
  "keyboard",
  "mouse",
  "iron",
  "loudspeaker",
])("restores the exact initial pose and retains the static native recipe: %s", (id) => {
  const b = article(id);
  for (const lod of lods)
    for (const { values } of b.presets) {
      expect(b.buildNative(values, lod).mechanisms).toBeUndefined();
      const { mechanisms } = bindMechanisms(b.build({ ...values, lod }));
      if (
        (id === "rotary-phone" && lod === 2) ||
        (id === "calculator" && lod !== 0) ||
        (id === "iron" && lod === 2) ||
        (id === "pen" && values.cap === 0) ||
        (id === "computer" && values.bays === 0 && lod === 2) ||
        (id === "headphones" && values.boom === 0) ||
        (id === "radio" && lod === 2 && values.aerial === 0)
      ) {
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
});

it.each(lods)("opens the real cover only once the elastic clears the leaves at LOD %d", (lod) => {
  for (const strap of [0, 25]) {
    const {
      model,
      first: control,
      state,
    } = bind("notebook", lod, { width: 75, loops: strap ? 14 : 0, strap, pages: 500, cover: 8 });
    const stock = state.poses(0);
    expect(first(model, stock, 1, 0.001, 0.002)).toBe("book.board1");
    state.setTarget(control, 1, 0);
    const after = state.poses(17);
    if (strap) {
      expect(interval(model, "elastic.cross1", after)[0]).toBeGreaterThan(
        interval(model, "book.board1", after)[1],
      );
      expect(interval(model, "book.board1", after)).toEqual(interval(model, "book.board1", []));
    }
    const opened = state.poses(80);
    expect(first(model, opened, 1, 0.001, 0.002)).toBe("book.leaves");
    expect(opened.length).toBe(strap ? 5 : 1);
    state.setTarget(control, 0, 81);
    expect(state.poses(160)).toEqual(stock);
  }
});
it.each(lods)(
  "uses a fixed pin, mirrored half-strokes and only fitted jaw hardware, LOD %d",
  (lod) => {
    for (const id of ["scissors", "pliers"]) {
      const pliers = id === "pliers";
      const {
        model,
        first: control,
        state,
      } = pliers
        ? bind(id, lod, { teeth: 13, gap: 12 })
        : bind(id, lod, { spread: 27, handle: 93, loopWidth: 23, fingerRatio: 1.77 });
      const stock = state.poses(0),
        tip = pliers ? "jaw.tip" : "arms.end",
        grip = pliers ? "grip.sleeve" : "grip.ring";
      state.setTarget(control, 0, 0);
      const closed = state.poses(50);
      state.setTarget(control, 1, 51);
      const opened = state.poses(110);
      expect(opened.some((p) => p.part.startsWith(pliers ? "pivot." : "joint."))).toBe(false);
      const gap = (pose: typeof opened) =>
        interval(model, tip + "1", pose, 2)[0] - interval(model, tip + "-1", pose, 2)[1];
      expect(gap(opened)).toBeGreaterThan(gap(closed) + 0.02);
      expect(interval(model, grip + "1", opened, 2)[1]).toBeLessThan(
        interval(model, grip + "1", closed, 2)[1],
      );
      if (pliers)
        expect(opened.filter((p) => p.part.includes("ridge"))).toHaveLength(lod === 0 ? 26 : 0);
      state.setTarget(control, control.initial, 111);
      expect(state.poses(165)).toEqual(stock);
    }
  },
);
it.each(lods)(
  "pays out actual constant-pitch graduations without stretching the hook, LOD %d",
  (lod) => {
    for (const extension of [18, 107, 365]) {
      const size = 1.3,
        r = 26;
      const {
        model,
        state,
        first: control,
      } = bind("tape-measure", lod, { size, extension, radius: r, spacing: 3, major: 3 });
      expect(model.meshes.length).toBeLessThan(75);
      for (const [i, t] of [1, 0, 0.53, control.initial].entries()) {
        state.setTarget(control, t, i * 100);
        const moved = state.poses(i * 100 + 90);
        const length = 18 + 347 * t;
        const end = (r + length) * 0.001 * size;
        expect(interval(model, "tape.scale", moved)[1]).toBeCloseTo(end, 6);
        const [a, b] = interval(model, "tape.hook", moved);
        expect((a + b) / 2).toBeCloseTo(end, 6);
        expect(b - a).toBeCloseTo(0.002 * size, 6);
        for (const p of moved) {
          if (!p.part.startsWith("scale.mark")) continue;
          const n = Number(p.part.slice("scale.mark".length));
          const [lo, hi] = interval(model, p.part, moved);
          if (n * 3 <= length) expect((lo + hi) / 2).toBeCloseTo(end - n * 0.003 * size, 6);
          else expect((lo + hi) / 2).toBeLessThanOrEqual(r * 0.001 * size + 1e-7);
        }
      }
    }
  },
);

it.each(lods)("telescopes an extreme short lens without swallowing a collar, LOD %d", (lod) => {
  const {
    model,
    state,
    first: control,
  } = bind("camera", lod, { extension: 22, depth: 36, rings: 6, size: 1.9 });
  for (const [i, f] of [0, 1, 0.25, 0.75, 0.5].entries()) {
    state.setTarget(control, f, i * 60);
    const poses = state.poses(i * 60 + 59),
      start = 0.018 * 1.9,
      end = start + (0.75 + 0.5 * f) * 0.022 * 1.9;
    const [base, tip] = interval(model, "lens.housing", poses, 2);
    expect(base).toBeCloseTo(start, 7);
    expect(tip).toBeCloseTo(end, 7);
    const [glass, edge] = interval(model, "lens.face", poses, 2);
    expect(glass).toBeCloseTo(tip, 7);
    expect(edge - glass).toBeCloseTo(0.002 * 1.9, 7);
    if (lod === 2) {
      expect(poses).toHaveLength(2);
      continue;
    }
    let last = base;
    for (let k = 0; k < 6; k++) {
      const [lo, hi] = interval(model, "lens.ring" + String(k), poses, 2);
      expect(lo).toBeGreaterThan(last);
      expect(hi - lo).toBeCloseTo((0.022 * 1.9 * 0.37) / 6, 7);
      last = hi;
    }
    expect(last).toBeLessThan(tip);
  }
});

it.each(lods)("lifts the panel with the spine and leaves a fixed foot, LOD %d", (lod) => {
  for (const lift of [28, 93, 250]) {
    const { model, state, first: control } = bind("monitor", lod, { size: 0.7, lift });
    for (const [i, f] of [0, 1, control.initial].entries()) {
      state.setTarget(control, f, i * 80);
      const poses = state.poses(i * 80 + 72);
      const [lo, hi] = interval(model, "stand.spine", poses, 1);
      expect(lo).toBeCloseTo(0.006 * 0.7, 7);
      const [base] = interval(model, "display.frame", poses, 1);
      expect(base).toBeCloseTo((0.028 + f * 0.222) * 0.7, 7);
      expect(hi - base).toBeCloseTo(0.026 * 0.7, 7);
      expect(poses.some(({ part }) => part === "stand.foot")).toBe(false);
      for (const p of poses)
        if (p.part !== "stand.spine")
          expect(p.translation[1]).toBeCloseTo(base - 0.001 * lift * 0.7, 7);
    }
  }
});

it.each(lods)(
  "retains independent recessed tower trays and the optional ear boom, LOD %d",
  (lod) => {
    const tower = bind("computer", lod, {
      width: 150,
      height: 270,
      feet: 4,
      rail: 24,
      depth: 250,
      bays: 4,
    });
    const { model, state, manifest } = tower;
    expect(manifest.controls).toHaveLength(lod === 2 ? 4 : 5);
    expect(manifest.controls.filter((c) => c.id === "open")).toHaveLength(4);
    const top = manifest.controls.at(0);
    if (!top) throw Error("Missing upper tray");
    state.setTarget(top, 1, 0);
    const poses = state.poses(60);
    expect(first(model, [], 1, 0.001, 0.19)).toBeUndefined();
    expect(first(model, poses, 1, 0.001, 0.19)).toBe("drives.bay0.tray");
    expect(interval(model, "drives.bay0.tray", poses, 2)[0]).toBeLessThan(0.125);
    for (const p of poses)
      expect(p.translation[2]).toBeCloseTo(p.part.startsWith("drives.bay0.") ? 0.12 : 0, 7);
    for (const boom of [1, 154]) {
      const headset = bind("headphones", lod, { boom, radius: 36, arch: 140 });
      headset.state.setTarget(headset.first, 1, 0);
      const up = headset.state.poses(60);
      expect(up.map((p) => p.part).sort()).toEqual(["mic.arm", "mic.capsule", "mic.elbow"]);
      expect(interval(headset.model, "mic.capsule", up, 1)[0]).toBeGreaterThan(0.036);
      expect(interval(headset.model, "mic.arm", up)[0]).toBeGreaterThan(
        interval(headset.model, "ears.cup1.insert", [])[1],
      );
    }
  },
);

it.each(lods)("drives the needle from the tuner independently of an angled mast, LOD %d", (lod) => {
  const { model, state, manifest } = bind("radio", lod, {
    width: 310,
    height: 170,
    knobs: 5,
    aerial: 300,
  });
  const mast = manifest.controls.find((c) => c.id === "extend");
  if (!mast) throw Error("Missing installed mast");
  state.setTarget(mast, 0, 0);
  const nested = state.poses(80);
  expect(interval(model, "tuner.aerial", nested, 1)[1]).toBeCloseTo(0.218, 3);
  const dial = manifest.controls.find((c) => c.id === "tune");
  if (lod === 2) {
    expect(dial).toBeUndefined();
    return;
  }
  if (!dial) throw Error("Missing tuner");
  for (const [i, pos] of [0, 0.35, 1].entries()) {
    state.setTarget(dial, pos, 100 * (i + 1));
    const poses = state.poses(100 * (i + 1) + 82);
    const [lo, hi] = interval(model, "tuner.needle", poses);
    expect((lo + hi) / 2).toBeCloseTo(0.31 * (0.091 + 0.33 * pos), 7);
    expect(poses.find((p) => p.part === "controls.index")?.rotation).toEqual(
      poses.find((p) => p.part === "controls.dial0")?.rotation,
    );
    expect(poses.find((p) => p.part === "controls.dial1")?.rotation).toEqual([0, 0, 0, 1]);
    expect(interval(model, "tuner.aerial", poses, 1)).toEqual(
      interval(model, "tuner.aerial", nested, 1),
    );
  }
});

it.each(lods)("turns a crank and rotor about their own centres, LOD %d", (lod) => {
  const drill = bind("hand-drill", lod, { wheel: 50, offset: 0.9 });
  drill.state.setTarget(drill.first, 0.5, 0);
  const cranked = drill.state.poses(60);
  const [left, right] = interval(drill.model, "crank.knob", cranked);
  expect((left + right) / 2).toBeCloseTo(0.045, 7);
  expect(cranked.find((p) => p.part === "front.chuck")?.rotation[0]).toBeCloseTo(-Math.SQRT1_2, 7);
  expect(cranked.some((p) => p.part.startsWith("handle."))).toBe(false);
  for (const paddles of [3, 8]) {
    const fan = bind("table-fan", lod, { paddles });
    // Half a blade pitch remains observable on the complete phase dial.
    fan.state.setTarget(fan.first, 1 / (2 * paddles), 0);
    const poses = fan.state.poses(60);
    const turned = poses.filter((p) => !p.part.startsWith("switches."));
    for (const fixed of poses.filter((p) => p.part.startsWith("switches.")))
      expect(fixed.translation).toEqual([0, 0, 0]);
    expect(turned).toHaveLength(paddles + 1);
    for (const p of turned) {
      expect(p.part).toMatch(/^(rotor\.vane\d+|motor\.hub)$/u);
      expect(p.rotation[2]).toBeCloseTo(Math.sin(Math.PI / (2 * paddles)), 7);
    }
    expect(interval(fan.model, "rotor.vane0", turned)).not.toEqual(
      interval(fan.model, "rotor.vane0", []),
    );
  }
});

it.each(lods)(
  "withdraws the drip tray and clears the dryer collar before lowering, LOD %d",
  (lod) => {
    const coffee = bind("coffee-maker", lod, { depth: 400, slots: 18, heads: 3 });
    coffee.state.setTarget(coffee.first, 1, 0);
    const tray = coffee.state.poses(60);
    expect(interval(coffee.model, "tray.body", tray, 2)[0]).toBeGreaterThan(0.2);
    expect(interval(coffee.model, "tray.body", tray, 1)[0]).toBeCloseTo(0, 7);
    for (const p of tray) {
      if (p.part === "gauge.needle" || p.part.startsWith("control.key")) {
        expect(p.translation).toEqual([0, 0, 0]);
        expect(p.rotation).toEqual([0, 0, 0, 1]);
        continue;
      }
      expect(p.part).toMatch(/^tray\./u);
      expect(p.translation[2]).toBeCloseTo(0.18, 7);
    }
    for (const outlet of [0.25, 0.85]) {
      const dryer = bind("hair-dryer", lod, {
        outlet,
        handle: 85,
        sweep: 60,
        length: 135,
        radius: 78,
      });
      dryer.state.setTarget(dryer.first, 1, 0);
      const clear = dryer.state.poses(29);
      expect(interval(dryer.model, "nozzle.cone", clear)[0]).toBeGreaterThan(
        interval(dryer.model, "motor.outlet", [])[1],
      );
      expect(interval(dryer.model, "nozzle.cone", clear, 1)).toEqual(
        interval(dryer.model, "nozzle.cone", [], 1),
      );
      expect(interval(dryer.model, "nozzle.cone", dryer.state.poses(60), 1)[0]).toBeCloseTo(0, 7);
    }
  },
);

it.each(lods)("extracts the real SIM card from a side pocket, LOD %d", (lod) => {
  for (const [thickness, width, length] of [
    [5, 51, 95],
    [23, 108, 204],
  ] as const) {
    const phone = bind("smartphone", lod, { thickness, width, length, cameras: 4, buttons: 4 });
    const { model, state } = phone;
    const x = -0.0005 * width,
      z = length * 0.00014;
    state.setTarget(phone.first, 1, 0);
    const poses = state.poses(60),
      [lo, hi] = interval(model, "subscriber.card", poses);
    expect(hi).toBeLessThan(x);
    expect(interval(model, "subscriber.rail", poses)[1]).toBeGreaterThan(x);
    expect(
      poses.filter((p) => p.translation[0] !== 0).every((p) => p.part.startsWith("subscriber.")),
    ).toBe(true);
    for (const key of poses.filter((p) => p.part.startsWith("controls.")))
      expect(key.translation).toEqual([0, 0, 0]);
    expect(first(model, poses, 1, (lo + hi) / 2, z)).toBe("subscriber.card");
    expect(first(model, [], 1, (lo + hi) / 2, z)).toBeUndefined();
    expect(poses.filter((p) => p.part.includes("contact"))).toHaveLength(lod === 2 ? 0 : 6);
  }
});

it.each(lods)("compresses marked switches without displacing neighbouring keys, LOD %d", (lod) => {
  const key = bind("keyboard", lod, { travel: 2, rise: 0, rows: 7, columns: 16, padColumns: 5 });
  expect(key.manifest.controls).toHaveLength(3);
  expect(key.model.meshes.length).toBeLessThan(13);
  const space = key.manifest.controls.find((c) => c.label === "Space key");
  if (!space) throw Error("Missing long cap");
  key.state.setTarget(space, 1, 0);
  const down = key.state.poses(11);
  expect(interval(key.model, "keys.r6.c3.cap", down, 1)[1]).toBeCloseTo(0.0155, 7);
  for (const p of down) if (p.part !== "keys.r6.c3.cap") expect(p.translation[1]).toBe(0);

  const mouse = bind("mouse", lod, { length: 140, rise: 50, split: 6 });
  mouse.state.setTarget(mouse.first, 1, 0);
  const pressed = mouse.state.poses(10);
  expect(pressed.filter((p) => p.part.startsWith("switches."))).toHaveLength(2);
  for (const p of pressed)
    if (!p.part.startsWith("switches.")) {
      expect(p.translation).toEqual([0, 0, 0]);
      expect(p.rotation).toEqual([0, 0, 0, 1]);
    }
  expect(interval(mouse.model, "switches.key1", pressed, 1)).toEqual(
    interval(mouse.model, "switches.key1", [], 1),
  );
  expect(interval(mouse.model, "switches.key-1", pressed, 1)[1]).toBeLessThan(
    interval(mouse.model, "switches.key-1", [], 1)[1],
  );
});

it.each(lods)(
  "moves one suspended cone and cap but not its baffle or neighbour at LOD %d",
  (lod) => {
    const speaker = bind("loudspeaker", lod, { woofers: 4, height: 900, fill: 0.86 });
    const { model, state } = speaker;
    expect(speaker.manifest.controls).toHaveLength(4);
    for (const [i, pos] of [0, 1].entries()) {
      state.setTarget(speaker.first, pos, 25 * i);
      const poses = state.poses(25 * i + 20);
      const [back, front] = interval(model, "drivers.woofer0.cone", poses, 2);
      expect(back).toBeCloseTo(interval(model, "drivers.woofer0.cone", [], 2)[0], 7);
      expect(front - back).toBeCloseTo(pos ? 0.012 : 0.006, 7);
      expect(poses.some((p) => p.part.endsWith(".surround"))).toBe(false);
      expect(interval(model, "drivers.woofer1.cone", poses, 2)).toEqual(
        interval(model, "drivers.woofer1.cone", [], 2),
      );
      if (lod !== 2) {
        const [a, b] = interval(model, "drivers.woofer0.dustCap", poses, 2);
        expect((a + b) / 2 - front).toBeCloseTo(-0.001, 7);
      }
    }
  },
);

it.each([0, 1] as const)(
  "indexes the iron pointer against stationary flank marks, LOD %d",
  (lod) => {
    const {
      model,
      state,
      first: control,
    } = bind("iron", lod, { length: 222, dial: 25, width: 110 });
    for (const [step, f] of [0, 0.25, 0.5, 0.75, 1].entries()) {
      state.setTarget(control, f, step * 40);
      const poses = state.poses(step * 40 + 35);
      expect(poses.map((p) => p.part)).toEqual(["controls.dial", "controls.pointer"]);
      const [x0, x1] = interval(model, "controls.pointer", poses),
        [z0, z1] = interval(model, "controls.pointer", poses, 2);
      const a = (f - 0.5) * Math.PI * 0.8;
      expect((x0 + x1) / 2).toBeCloseTo(0.025 * Math.cos(a), 7);
      expect((z0 + z1) / 2).toBeCloseTo(-0.222 * 0.16 - 0.025 * Math.sin(a), 7);
    }
  },
);

it("edits twelve real digit places, including leading blanks, by testing visible bars", () => {
  const calc = bind("calculator", 0, {
    digits: 12,
    width: 90,
    length: 108,
    entry: 1700253,
    columns: 4,
    rows: 4,
  });
  const { model, state, manifest } = calc;
  expect(manifest.controls).toHaveLength(12);
  expect(model.meshes.length).toBeLessThan(95);
  // Named segments in visual order: top, upper sides, middle, lower sides,
  // bottom. Probe actual emitted geometry, not an echoed input value.
  const expected = [
    "abcefg",
    "cf",
    "acdeg",
    "acdfg",
    "bcdf",
    "abdfg",
    "abdefg",
    "acf",
    "abcdefg",
    "abcdfg",
    "",
  ];
  for (const [step, digit] of [8, 1, 4, 10, 2, 7, 0, 5, 9, 6, 3].entries()) {
    state.setTarget(calc.first, digit / 10, 50 * step);
    const poses = state.poses(50 * step + 45);
    let glyph = "";
    for (const [j, ch] of ["a", "b", "c", "d", "e", "f", "g"].entries()) {
      const owner = "display.digit0bar" + String(j);
      const [a, b] = interval(model, owner, poses),
        [c, d] = interval(model, owner, poses, 2);
      const hit = first(model, poses, 1, (a + b) / 2, (c + d) / 2);
      if (hit === owner) glyph += ch;
      else expect(hit).toEqual("display.glass");
    }
    expect(glyph).toBe(expected[digit]);
    expect(
      poses
        .filter((p) => !p.part.startsWith("display.digit0bar"))
        .every((p) => p.translation[1] === 0),
    ).toBe(true);
  }
  const high = manifest.controls[11];
  if (!high) throw Error("Absent leading slot");
  expect(high.initial).toBe(1);
  state.setTarget(high, 0.8, 600);
  expect(interval(model, "display.digit11bar4", state.poses(650), 1)[1]).toBeGreaterThan(
    interval(model, "display.glass", [], 1)[1],
  );
});
