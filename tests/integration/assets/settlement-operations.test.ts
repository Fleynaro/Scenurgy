import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import gallery from "@scenurgy/settlement-pack/gallery";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { contextHost } from "../../../apps/client/gallery/rendering/context";
import { first, interval } from "./live-geometry";

/** @param id - Installed, isolated stock card, not a survey.
 * @param options - Crossed scale, era and pitch choices.
 * @returns A real worker-bound projection, not a test-only manifest. */
async function build(id: string, options: Record<string, string | number>) {
  const card = gallery.find((c) => c.id === "site-" + id);
  if (!card) throw Error("Missing stock " + id);
  return bindMechanisms(await card.build({ ...card.presets[0]?.values, ...options }));
}

it.each([50, 85, 100, 125])(
  "tent at %d%% draws each leaf toward its own diagonal seam",
  async (scale) => {
    const model = await build("tent", { scale, hue: 217, richness: 0.65 });
    const manifest = model.mechanisms;
    validateMechanismManifest(manifest);
    const [left, right] = manifest.controls;
    if (!left || !right) throw Error("Both entrance leaves required");
    expect(manifest.controls).toHaveLength(2);
    const state = createMechanismState(manifest),
      other = createMechanismState(manifest);
    const unit = scale / 100;
    const ray = (side: number, tick: number) =>
      first(model, state.poses(tick), 2, side * 0.18 * unit, 0.41 * unit);
    expect(ray(-1, 0)).toBe("tent / left-leaf");
    expect(ray(1, 0)).toBe("tent / right-leaf");
    state.setTarget(left, 1, 0);
    expect(ray(-1, 48)).toBe("tent / end-panel");
    expect(ray(1, 48)).toBe("tent / right-leaf");
    expect(other.read(left, 48).current).toBe(0);
    state.setTarget(right, 1, 48);
    expect(ray(1, 96)).toBe("tent / end-panel");
    for (const side of ["left", "right"]) {
      const part = "tent / " + side + "-leaf";
      const fixed = interval(model, part, [], 1);
      const gathered = interval(model, part, state.poses(96), 1);
      expect(gathered[0]).toBeCloseTo(fixed[0], 6);
      expect(gathered[1]).toBeCloseTo(fixed[1], 6);
    }
    state.setTarget(left, 0, 96);
    expect(ray(-1, 144)).toBe("tent / left-leaf");
    expect(ray(1, 144)).toBe("tent / end-panel");
  },
);

for (const detail of ["near", "far"]) {
  it.each([50, 105, 125])(
    "well " + detail + " reels a taut tangent line through reversal at %d%%",
    async (scale) => {
      const u = scale / 100;
      for (const richness of [0, 1]) {
        const model = await build("well", { scale, detail, richness });
        const m = model.mechanisms;
        validateMechanismManifest(m);
        const control = m.controls[0];
        if (!control || m.controls.length !== 1) throw Error("Single windlass required");
        const state = createMechanismState(m);
        const span = (part: string, tick: number, axis: 0 | 1 | 2 = 1) =>
          interval(model, "well / " + part, state.poses(tick), axis);
        expect(span("pail", 0)[0]).toBeLessThan(span("water", 0)[1]);
        state.setTarget(control, 1, 0);
        const drum = span("drum", 0, 2);
        const line = span("rope", 0, 2);
        expect(line[0]).toBeCloseTo(drum[1], 6);
        const pitch = (line[1] + line[0]) / 2;
        const bottom = span("pail", 0)[0],
          height = span("pail", 0)[1] - bottom;
        const knot = span("bail", 0)[1] - span("rope", 0)[0];
        const top = span("rope", 0)[1];
        expect(knot).toBeGreaterThanOrEqual(0);
        expect(knot).toBeLessThan(0.012 * u);
        for (const tick of [0, 9, 27, 42, 54, 81, 107, 108]) {
          const [lo, hi] = span("pail", tick);
          // The spindle must stay strictly inside the post faces throughout
          // the cycle; the square survey proxy surfaced through them in HD.
          const [back, front] = span("upright", tick, 2);
          const [shaftBack, shaftFront] = span("windlass", tick, 2);
          expect(shaftBack).toBeGreaterThan(back + 0.014 * u);
          expect(shaftFront).toBeLessThan(front - 0.014 * u);
          expect(hi - lo).toBeCloseTo(height, 6);
          expect(lo - bottom).toBeCloseTo((tick / 108) * 2 * Math.PI * pitch, 6);
          expect(span("rope", tick)[1]).toBeCloseTo(top, 6);
          expect(span("bail", tick)[1] - span("rope", tick)[0]).toBeCloseTo(knot, 6);
          expect(span("bail", tick)[0]).toBeLessThan(hi);
          expect(span("bail", tick)[1]).toBeLessThan(span("drum", tick)[0]);
          expect(span("coping", tick)).toEqual(span("coping", 0));
        }
        expect(span("grip", 27, 2)[0]).toBeGreaterThan(0.15 * u);
        expect(span("grip", 81, 2)[1]).toBeLessThan(-0.15 * u);
        expect(span("pail", 108)[0]).toBeGreaterThan(span("coping", 108)[1]);
        state.setTarget(control, 0, 108);
        state.stop(control, 135);
        const held = span("pail", 135);
        expect(span("pail", 180)).toEqual(held);
        const restored = createMechanismState(m, state.snapshot());
        expect(restored.poses(180)).toEqual(state.poses(180));
        state.setTarget(control, 1, 180);
        expect(span("pail", 207)[0]).toBeCloseTo(bottom + 2 * Math.PI * pitch, 6);
      }
    },
  );

  it.each([0.1, 0.38, 0.39, 0.94])(
    "lamp " + detail + " switches its measured lens only at period %d",
    async (period) => {
      const engine = new NullEngine(),
        scene = new Scene(engine);
      try {
        const key = new DirectionalLight("key", Vector3.Down(), scene);
        const host = contextHost(scene, key);
        for (const scale of [50, 125]) {
          const model = await build("lamp", { scale, detail, period });
          const control = model.lightControls?.[0],
            stage = model.stage;
          const configured = stage?.lights?.[0];
          if (!control || !stage || !configured) throw Error("Missing lens circuit");
          expect(model.lightControls).toHaveLength(1);
          expect(model.mechanisms).toBeUndefined();
          expect(control.lens).toBe("lamp / lens");
          expect(model.meshes.filter((m) => m.emission).map((m) => m.part)).toEqual([control.lens]);
          expect(configured.color).toBe(period > 0.67 ? 0xadf0df : 0xffdf99);
          for (const axis of [0, 1, 2] as const) {
            const [a, b] = interval(model, control.lens, [], axis);
            expect(configured.at[axis]).toBeCloseTo((a + b) / 2, 6);
          }
          expect(configured.at[0] > 0).toBe(period > 0.38);
          const stock = model.meshes.filter((m) => m.part !== control.lens);
          expect(stock.some((m) => m.part === "lamp / lantern-cap")).toBe(true);
          const original = stock.map((m) => m.positions.slice());
          host.resetPracticalPower();
          host.apply(stage, false);
          host.light(1);
          const physical = scene.lights.filter((l) => l instanceof PointLight);
          expect(physical).toHaveLength(1);
          const lamp = physical[0];
          if (!lamp) throw Error("Missing point");
          const keyLevel = key.intensity;
          const player = createInteractionPlayer(
            undefined,
            [],
            () => {},
            undefined,
            model.lightControls,
            (c, v) => {
              host.setPracticalPower(c.light, v);
            },
          );
          const live = player.controls[0];
          if (!live) throw Error("Missing switch");
          for (const fraction of [0, 1, 0, 1]) {
            player.target(live, fraction);
            player.advance(1);
            expect(lamp.intensity).toBe(configured.intensity * fraction);
            expect(key.intensity).toBe(keyLevel);
            expect(scene.lights.filter((l) => l instanceof PointLight)).toEqual(physical);
          }
          stock.forEach((m, i) => {
            expect(m.positions).toEqual(original[i]);
          });
          player.dispose();
        }
      } finally {
        scene.dispose();
        engine.dispose();
      }
    },
  );
}
it("does not turn the shared stall roof or unrelated site stock into a control", async () => {
  for (const id of ["stall", "house", "shelf"]) {
    const model = await build(id, {});
    expect(model.mechanisms).toBeUndefined();
    expect(model.lightControls).toBeUndefined();
  }
});
