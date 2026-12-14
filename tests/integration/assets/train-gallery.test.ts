import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { kinds, planTrain, parameters } from "@scenurgy/vehicles-pack/trains";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";
const trains = vehicles.find((v) => v.id === "modular-train");
if (!trains) throw Error("Missing train builder");
const card = trains;
it("rebuilds all 48 gallery drafts and preserves a 64-car semantic batch", async () => {
  expect(card.presets).toHaveLength(48);
  const seen = new Set<string>(),
    geometry = new Set<string>();
  for (const item of card.presets) {
    const values = checkedValues(card, item.values);
    const { destructible, lod, seed, near, ...source } = values;
    expect(destructible).toBe(false);
    expect([lod, seed, near]).toEqual(["near", 173, expect.any(Number)]);
    const order = planTrain(parameters(source));
    for (const car of order) seen.add(car.p.kind);
    const out = await card.build(values);
    const measurements = measure(out);
    expect(out.facts?.Cars).toBe(order.length);
    expect(out.facts?.Triangles).toBe(measurements.triangles);
    const digest = createHash("sha256");
    for (const mesh of out.meshes) digest.update(mesh.positions);
    geometry.add(digest.digest("hex"));
    if (order.length === 64) {
      expect(measurements.bytes).toBeLessThan(8 * 1024 * 1024);
      expect(out.meshes.length).toBeLessThan(32);
      expect(out.facts).toMatchObject({ Near: 2, Mid: 2, Far: 60, Supports: 512 });
      expect(Number(out.facts?.Reused)).toBeGreaterThan(50);
      const owners = new Set<string>();
      for (const mesh of out.meshes)
        for (const range of mesh.surfaces ?? []) {
          const id = range.part.split(".").slice(0, 2).join(".");
          owners.add(id);
          if (!range.slot.startsWith(range.part + "."))
            throw Error("Unbound occurrence " + range.part);
        }
      expect(owners).toEqual(new Set(order.map((c) => c.id)));
      const transferred = structuredClone(out, {
        transfer: out.meshes.flatMap((m) => [
          m.positions.buffer,
          m.indices.buffer,
          ...(m.normals ? [m.normals.buffer] : []),
        ]),
      });
      expect(measure(transferred)).toEqual(measurements);
      expect(out.meshes.every((m) => m.positions.byteLength === 0)).toBe(true);
    }
  }
  expect(seen).toEqual(new Set(kinds));
  expect(geometry.size).toBe(48);
}, 180000);
