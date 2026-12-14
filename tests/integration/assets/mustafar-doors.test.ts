import { it, expect } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { mustafarCards } from "@scenurgy/star-wars-pack/levels/mustafar";

// Only one visual gate should travel, including its inset metalwork. A
// reused leaf on the perpendicular pier must move along Z rather than X.
// The grounded walk is separately certified against the open-door survey.
it.each(["mustafar-portal", "mustafar-facility"])(
  "operates one mounted threshold at a time on %s",
  async (id) => {
    const card = mustafarCards.find((m) => m.id === id);
    const preset = card?.presets[0];
    if (!card || !preset) throw Error("Missing Mustafar gate card");
    const width = id === "mustafar-portal" ? 4.2 : 3.2;
    const model = await card.build({
      ...preset.values,
      lod: 0,
      ...(id === "mustafar-portal" ? { gateWidth: width } : {}),
    });
    const manifest = model.mechanisms;
    if (!manifest) throw Error("No retained access actions");
    const owners = new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
    const sockets = manifest.controls.map((c) => c.path?.[0] ?? "standalone").sort();
    expect(sockets).toEqual(
      id === "mustafar-portal"
        ? ["standalone"]
        : ["councilDoor", "entry", "lookoutDoor", "riverDoor"],
    );
    for (const control of manifest.controls) {
      const state = createMechanismState(manifest);
      const mount = control.path?.[0];
      const turned = mount === "lookoutDoor" || mount === "riverDoor";
      const moving = new Set(control.outputs.map((o) => o.part));
      expect(moving.size).toBeGreaterThan(2);
      state.setTarget(control, 0, 0);
      const saved = state.snapshot();
      const restored = createMechanismState(manifest, saved);
      const n = control.durationTicks;
      const closed = restored.poses(n);
      expect(closed).toEqual(state.poses(n));
      const directions = new Set<number>();
      for (const { part, translation } of closed) {
        expect(owners.has(part)).toBe(true);
        if (!moving.has(part)) {
          expect(Math.hypot(...translation)).toBeCloseTo(0, 6);
          continue;
        }
        const travel = translation[turned ? 2 : 0];
        expect(Math.abs(travel)).toBeCloseTo(width / 2 + 0.047, 6);
        expect(Math.hypot(translation[1], translation[turned ? 0 : 2])).toBeCloseTo(0, 6);
        directions.add(Math.sign(travel));
      }
      expect(directions).toEqual(new Set([-1, 1]));
      state.setTarget(control, 1, n);
      for (const p of state.poses(n * 2)) expect(Math.hypot(...p.translation)).toBeCloseTo(0, 6);
    }
  },
  30000,
);
