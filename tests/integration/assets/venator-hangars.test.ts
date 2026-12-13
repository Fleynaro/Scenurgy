import { describe, expect, it } from "vitest";
import { checkedGalleryValues, rotateVector } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";
import { verifyMainHangar } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
import { planTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import {
  buildVenatorMainHangar,
  buildVenatorAftHangar,
  hangarBudget,
  planVenatorHangar,
  venatorHangarCards,
} from "@scenurgy/star-wars-pack/levels/venator/hangars";
import { blocked } from "./triangle-contact-fixture";

const builders = [buildVenatorMainHangar, buildVenatorAftHangar] as const;
const levels = [0, 1, 2] as const;
describe("Venator · modular flight decks", () => {
  it.each(venatorHangarCards)("reconstructs all $name Gallery examples", async (card) => {
    expect(card.fields.length).toBeGreaterThan(31);
    for (const preset of card.presets) {
      let faces = Infinity;
      for (const lod of levels) {
        const model = await card.build(checkedGalleryValues(card, { ...preset.values, lod }));
        const count = model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(faces);
        faces = count;
        expect(
          model.meshes.filter((m) => !m.background).every((m) => m.normals && m.surfaces?.length),
        ).toBe(true);
      }
    }
  });
  it.each(["main", "aft"] as const)(
    "preserves %s optical and physical access at every LOD",
    async (berth) => {
      const build = berth === "main" ? builders[0] : builders[1];
      const first = await build(0),
        { crew, port, z } = first;
      const taper = planTransferCorridor({ endWidth: 4.6, endProfile: "round" }, crew);
      expect(matchPassageEndpoint(crew, taper)).toBe(0);
      expect(() => matchPassageEndpoint({ ...crew, height: crew.height + 0.015 }, taper)).toThrow();
      expect(port.contract).toBe("levels:Passage");
      expect(rotateVector([1, 0, 0], port.pose.rotation)[2]).toBeCloseTo(-1);
      expect(crew.at).toEqual([0, 0, berth === "main" ? -200 : -37]);
      let previous = Infinity;
      for (const lod of levels) {
        const r = lod ? await build(lod, { cutaway: true }) : first;
        expect(r.port).toEqual(port);
        expect(r.construction.colliders).toEqual(first.construction.colliders);
        expect(Buffer.from(r.contact.buffer).equals(Buffer.from(first.contact.buffer))).toBe(true);
        const verified = await verifyMainHangar(r);
        expect(verified.triangles).toBe(r.facts.Triangles);
        expect(verified.triangles).toBeLessThan(hangarBudget.maxTriangles);
        expect(r.facts["Stock bytes"]).toBeLessThan(previous);
        previous = r.facts["Stock bytes"];
        for (const src of [r.complete, [{ positions: r.contact }]]) {
          for (const x of [-1.18, 0.13, 1.18]) {
            for (const y of [0.11, 1.4, 2.77])
              expect(blocked(src, [x, y, -z], [0, 0, 1], 1.55)).toBe(false);
            expect(blocked(src, [x, 0, -z + 0.02], [0, 1, 0], 0.05)).toBe(true);
          }
          expect(blocked(src, [1.23, 1, -z], [0, 0, 1], 1.55)).toBe(true);
          expect(blocked(src, [0, 2.85, -z], [0, 0, 1], 1.55)).toBe(true);
        }
      }
    },
  );
  it.each([0, 0.325, 1])(
    "cuts the two static red leaves to the measured separation %f",
    async (opening) => {
      const room = await buildVenatorMainHangar(1, { shutters: true, opening });
      expect(!!room.flight).toBe(opening > 0);
      expect(room.flightHalf).toBeCloseTo(20 * opening);
      for (const src of [room.complete, [{ positions: room.contact }]]) {
        for (const x of [-20.1, -19.94, -7, -6, 0.1, 6, 7, 19.94, 20.1]) {
          expect(blocked(src, [x, 24, 31], [0, 1, 0], 0.5)).toBe(Math.abs(x) > 20 * opening);
        }
      }
    },
  );
  it("a field never blocks flight or stands in for the view beyond the bay", async () => {
    const clear = await buildVenatorAftHangar(0, { atmosphere: false }),
      field = await buildVenatorAftHangar(0);
    expect(clear.construction.colliders).toEqual(field.construction.colliders);
    expect(field.construction.slots.filter((s) => s.optical.kind === "transmissive")).toHaveLength(
      1,
    );
    expect(blocked(field.complete, [0, 8, 37], [0, 0, 1], 1)).toBe(true);
    for (const src of [clear.complete, [{ positions: field.contact }]]) {
      expect(blocked(src, [0, 8, 37], [0, 0, 1], 1)).toBe(false);
      expect(blocked(src, [23.8, 1, 37], [0, 0, 1], 1)).toBe(true);
      expect(blocked(src, [24.4, 8, 37], [0, 0, 1], 1)).toBe(true);
    }
  });
  it("does not light alloy via pigment or emission when lens power changes", async () => {
    for (const build of builders) {
      const on = await build(1, { gain: 2 }),
        off = await build(1, { gain: 0 });
      expect(on.construction.colliders).toEqual(off.construction.colliders);
      expect(off.complete.every((m) => m.emission === 0)).toBe(true);
      for (const draw of on.complete.filter((d) => !d.emission)) {
        const same = off.complete.find((d) => draw.material === d.material);
        expect(same?.color).toEqual(draw.color);
        expect(same?.roughness).toBe(draw.roughness);
        expect(
          Buffer.from(same?.colors?.buffer ?? new ArrayBuffer(0)).equals(
            Buffer.from(draw.colors?.buffer ?? new ArrayBuffer(0)),
          ),
        ).toBe(true);
      }
    }
  });
  it("moves the jamb and preserves a physically clear route off the preset grid", async () => {
    for (const build of builders) {
      const r = await build(0, {
        doorShift: 0.19,
        doorWidth: 4.8,
        doorHeight: 4.3,
        width: 60,
        height: 16,
        bays: 8,
        length: 81,
        pads: 0,
        braces: 0,
        rails: 0,
        rake: 0.22,
        seed: 53,
      });
      expect(r.crew.at[0]).toBeCloseTo(11.4);
      for (const src of [r.complete, [{ positions: r.contact }]]) {
        expect(blocked(src, [11.4, 2, -40.5], [0, 0, 1], 1.4)).toBe(false);
        expect(blocked(src, [0, 2, -40.5], [0, 0, 1], 1.4)).toBe(true);
      }
      expect(r.construction.parts.some((p) => p.id.startsWith("deck.pad."))).toBe(false);
      expect((await verifyMainHangar(r)).triangles).toBe(r.facts.Triangles);
    }
  });
  it("keeps simultaneous high-repeat edits within the resident stock budget", async () => {
    for (const build of builders) {
      const r = await build(0, {
        width: 96,
        height: 32,
        length: 520,
        braces: 6,
        pads: 18,
        bays: 24,
        beacons: 8,
        lampBanks: 6,
        rails: 5,
        paired: true,
        dashRows: 5,
        repeat: 2,
        padRise: 0.16,
      });
      expect(r.facts.Aprons).toBe(36);
      expect(r.facts["Stock bytes"]).toBeLessThan(hangarBudget.maxBytes);
      expect(r.meshes.length).toBeLessThanOrEqual(hangarBudget.maxDraws);
      expect(r.construction.parts.length + r.construction.slots.length).toBeLessThan(
        hangarBudget.maxRecords,
      );
      expect(r.facts.Triangles).toBeLessThan(hangarBudget.maxTriangles);
      for (const m of r.complete)
        expect(
          m.positions.every(
            (value, n) =>
              value >= (r.limits.min[n % 3] ?? NaN) - 0.0001 &&
              value <= (r.limits.max[n % 3] ?? NaN) + 0.0001,
          ),
        ).toBe(true);
    }
  });
  it("rejects contradictory dimensions and unbounded repetition before fabrication", () => {
    for (const bad of [
      { doorWidth: 6, width: 36, doorShift: 0.28, recess: 0.2 },
      { length: 55, bays: 16 },
      { height: NaN },
      { bays: 3.4 },
      { pads: 1e9 },
      { opening: 1.002 },
    ])
      expect(() => planVenatorHangar("main", bad)).toThrow();
  });
});
