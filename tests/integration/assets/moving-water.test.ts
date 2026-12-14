import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/public-space-pack/gallery";
import rural from "@scenurgy/rural-stock-pack/gallery";
import nature from "@scenurgy/nature-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";
import { WaterBank } from "../../../apps/client/gallery/rendering/water";

/** @param edits - Production recipe controls; no mocked hydrology or actuator. */
async function fountain(edits: GalleryValues = {}) {
  const card = cards.find((c) => c.id === "fountain");
  if (!card) throw Error("Missing fountain survey");
  return bindMechanisms(await card.build({ ...card.presets[0]?.values, ...edits }));
}
function install(
  m: GalleryModel,
  previous?: ReturnType<ReturnType<typeof createInteractionPlayer>["checkpoint"]>,
) {
  const player = createInteractionPlayer(
    m.mechanisms,
    [],
    () => {},
    previous,
    m.lightControls,
    undefined,
    m,
  );
  const bank = new WaterBank();
  bank.install(m);
  bank.bind(m, player);
  const clock = bank.clock(0);
  const pump = player.controlForPart("jet0.stream");
  const ring = player.controlForPart("jet0.orifice");
  if (!pump || !ring) throw Error("Missing pump or distributor");
  const marks = new Map<never, never>();
  function run(frames: number) {
    for (let i = 0; i < frames; i++) {
      player.advance(1 / 60);
      bank.step(1 / 60, marks);
    }
  }
  return { player, bank, clock, pump, ring, run };
}
it.each(["near", "mid", "far"])(
  "retains complete domains, independently advances pressure and azimuth at %s",
  async (lod) => {
    const m = await fountain({ lod, jets: 7, phase: 37 });
    const { player, bank, clock, pump, ring, run } = install(m);
    const independent = install(m);
    expect(m.water?.[0]?.spray?.parts).toHaveLength(7);
    expect(pump.id).toBe("pump");
    expect(ring.id).toBe("distributor");
    for (const mesh of m.meshes) {
      const owners = mesh.surfaces?.map((s) => s.part) ?? [mesh.part];
      expect(new Set(owners.map((p) => bank.domain(p))).size).toBe(1);
    }
    const rev = player.revision();
    run(15);
    expect(clock.phase).toBeCloseTo(0.25);
    expect(player.revision()).toBe(rev);
    player.target(pump, 0);
    run(28);
    expect(clock.pressure[0]).toBe(0);
    expect(clock.pressure[7]).toBeGreaterThan(0.2);
    expect(independent.clock.pressure[0]).toBe(1);
    run(160);
    expect(bank.moving).toBe(false);
    expect(clock.pressure.every((v) => v === 0)).toBe(true);
    expect(bank.domain("basin.water")).toBe(0);
    const restored = install(
      await fountain({ lod: "mid", jets: 7, phase: 37 }),
      player.checkpoint(),
    );
    restored.run(1);
    expect(restored.bank.moving).toBe(false);
    player.target(ring, 0.25);
    player.target(pump, 0.42);
    run(160);
    expect(clock.pressure[7]).toBeCloseTo(0.42);
    expect(clock.azimuth).toBeCloseTo(0.25);
    player.initial();
    run(160);
    expect(clock.pressure[7]).toBe(1);
    expect(clock.azimuth).toBeCloseTo(37 / 360);
    bank.clear();
    expect(bank.moving).toBe(false);
    expect(bank.domain("jet0.stream")).toBeUndefined();
  },
);
it("does not animate a dry pool, invent a pump at zero outlets, or allow stale drive addresses", async () => {
  expect((await fountain({ fill: 0 })).water).toBeUndefined();
  const pool = await fountain({ jets: 0 });
  expect(pool.water?.[0]?.spray).toBeUndefined();
  expect(pool.water?.[0]?.surfaces).toContain("basin.water");
  const m = await fountain(),
    field = m.water?.[0];
  if (!field?.spray) throw Error("Missing spray");
  const spray = field.spray;
  for (const patch of [
    { id: "distributor" },
    { travel: NaN },
    { parts: ["absent"] },
    { parts: ["basin.water"] },
    { distributor: { id: "stale" } },
  ])
    expect(() =>
      bindMechanisms({ ...m, water: [{ ...field, spray: { ...spray, ...patch } }] }),
    ).toThrow(/water/);
});
it("transports only genuine water in the declared downhill direction; no pump on standing water", async () => {
  const trough = rural.find((c) => c.id === "stock-trough");
  if (!trough) throw Error("No trough");
  for (const fill of [0, 0.8]) {
    const model = bindMechanisms(
      await trough.build({ ...trough.presets[0]?.values, fill, plumbing: false }),
    );
    expect(!!model.water).toBe(fill > 0);
    expect(model.water?.[0]?.spray).toBeUndefined();
  }
  const river = nature.find((c) => c.id === "river-reach");
  const lake = nature.find((c) => c.id === "lake-surface");
  if (!lake || !river || !lake.presets[0]) throw Error("Missing water survey");
  for (const preset of river.presets) {
    const model = bindMechanisms(await river.build(preset.values));
    const flow = model.water?.[0]?.current;
    expect(flow?.[preset.values.axis === "x" ? 0 : 1]).toBeGreaterThan(0);
    expect(flow?.[preset.values.axis === "x" ? 1 : 0]).toBe(0);
  }
  const standing = bindMechanisms(await lake.build(lake.presets[0].values));
  expect(standing.water?.[0]?.surfaces).toEqual(["lake"]);
  expect(standing.water?.[0]?.spray).toBeUndefined();
});
