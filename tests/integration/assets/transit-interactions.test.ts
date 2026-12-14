import { expect, it } from "vitest";
import { galleryLensOwners, type GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import cards from "@scenurgy/transit-fixtures-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { rigidPoseError } from "./retained-pose-survey";

/** @param id - Installed card. @param changes - Unseen combinations.
 * @returns Real worker draw partitions, not a synthetic panel model. */
async function build(id: string, changes: GalleryValues, detailed = false) {
  const card = cards.find((entry) => entry.id === id);
  if (!card) throw Error("Uninstalled fixture");
  const values = { ...card.presets[0]?.values, ...changes };
  if (!detailed) return bindMechanisms(await card.build(values));
  if (!card.buildGeometry) throw Error("Missing close-up fixture");
  return bindMechanisms(await card.buildGeometry(values, { geometryQuality: "ultra" }));
}

it.each(["near", "mid", "far", "close"])(
  "matches every retained fare and platform surface to independent pose builds at %s",
  async (profile) => {
    const detailed = profile === "close",
      lod = detailed ? "near" : profile;
    for (const [id, dial, initial, targets, extra] of [
      [
        "fare-gate",
        "action",
        -47,
        [-90, 0, 90, -47],
        { opening: 1.23, reader: false, glazed: false },
      ],
      [
        "platform-screen",
        "travel",
        0.38,
        [0, 0.56, 1, 0.38],
        { opening: 2.47, stripes: 4, lamps: 7 },
      ],
    ] as const) {
      for (const heading of [-129, 0, 47, 90, 163]) {
        const options = { lod, heading, ...extra };
        const live = await build(id, { ...options, [dial]: initial }, detailed);
        const plan = live.mechanisms,
          control = plan?.controls[0];
        if (!plan || !control) throw Error("Missing passenger actuator");
        expect(plan.controls).toHaveLength(1);
        expect(control.outputs.some((out) => /hinge|housing|Return|lamp/u.test(out.part))).toBe(
          false,
        );
        if (detailed)
          expect(
            control.outputs.some((out) =>
              out.part.endsWith(id === "fare-gate" ? "Grip.bolt.2" : "Leaf.plate.shoe"),
            ),
          ).toBe(true);
        const state = createMechanismState(plan);
        let tick = 0;
        for (const target of targets) {
          const oracle = await build(id, { ...options, [dial]: target }, detailed);
          state.setTarget(control, dial === "action" ? (target + 90) / 180 : target, tick);
          tick += control.durationTicks;
          expect(rigidPoseError(live, state.poses(tick), oracle)).toBeLessThan(0.000002);
        }
      }
    }
  },
  25000,
);

it.each([
  ["stair-hood", { lights: 6 }, 12, 0],
  ["ticket-machine", { lines: 7, rows: 5 }, 8, 0],
  ["platform-screen", { lamps: 7 }, 7, 7],
  ["fare-gate", { reader: true }, 8, 4],
] as const)(
  "binds only visible %s emitters and toggles an independent circuit",
  async (id, options, near, far) => {
    for (const lod of ["near", "mid", "far"]) {
      const model = await build(id, { ...options, heading: -96, emission: 0, lod });
      const count = lod === "far" ? far : near;
      const controls = model.lightControls ?? [];
      expect(new Set(controls.flatMap(galleryLensOwners)).size).toBe(count);
      expect(controls.length).toBeLessThanOrEqual(2);
      if (!count) {
        expect(controls.length).toBe(0);
        continue;
      }
      const applied = new Map<string, number>();
      const player = createInteractionPlayer(
        model.mechanisms,
        [],
        () => undefined,
        undefined,
        controls,
        (c, n) => applied.set(c.light, n),
      );
      const lamp = player.controls.find((c) => "light" in c);
      if (!lamp) throw Error("Missing control");
      expect([...applied.values()].every((n) => n === 0)).toBe(true);
      player.target(lamp, 1);
      player.advance(1);
      expect(applied.get(lamp.light)).toBe(1);
      expect([...applied.values()].filter((n) => n === 1)).toHaveLength(1);
      for (const c of model.mechanisms?.controls ?? [])
        expect(player.read(c).current).toBe(c.initial);
      player.dispose();
    }
  },
);

it("publishes no fictitious controls on inert, removed or unlit stock", async () => {
  for (const [id, edits] of [
    ["wheel-stop", {}],
    ["ticket-machine", { lines: 0, rows: 0 }],
    ["stair-hood", { lights: 0 }],
    ["stair-hood", { lamp: 0 }],
  ] as const) {
    const m = await build(id, edits);
    expect(m.mechanisms).toBeUndefined();
    expect(m.lightControls).toBeUndefined();
  }
  const panel = await build("platform-screen", { lamps: 0, pull: false });
  expect(panel.lightControls).toBeUndefined();
  expect(panel.mechanisms?.controls[0]?.outputs.some((out) => out.part.includes("handle"))).toBe(
    false,
  );
});
