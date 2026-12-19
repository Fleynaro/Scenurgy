import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { describe, expect, it } from "vitest";
import {
  buildGeneralsQuarters,
  verifyGeneralsQuarters,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/generals-quarters";
import { flightDrawing } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
import { blocked } from "./triangle-contact-fixture";

const levels = [0, 1, 2] as const;
const up: Vec3 = [0, 1, 0];
const fore: Vec3 = [0, 0, 1];

/** Extract drawable ranges by actual registered part, not by mesh order. */
function owners(meshes: readonly GalleryMesh[], accept: (part: string) => boolean) {
  return meshes.flatMap((m) =>
    (m.surfaces ?? [])
      .filter((s) => accept(s.part))
      .map((s) => ({
        positions: m.positions,
        indices: m.indices.slice(s.firstIndex, s.firstIndex + s.indexCount),
        part: s.part,
        emission: m.emission ?? 0,
      })),
  );
}

describe("Dooku's fitted side galleries and exposed stairs", () => {
  it.each(levels)(
    "walks continuously along both levels and through each stair mouth at LOD %s",
    async (lod) => {
      const room = await buildGeneralsQuarters(lod, { cutaway: false });
      const deck = room.plan.deck;
      const c = room.plan.c,
        f = deck.front,
        h = c.upperHeight;
      const contact = [{ positions: room.contact }];
      const upperDraws = room.complete.filter((m) => m.part === "quarters.catwalk");
      const areas = owners(upperDraws, (part) => part === "quarters.catwalk.starboard.stock");
      const xs = areas.flatMap((m) =>
        Array.from(m.indices, (index) => m.positions[3 * index] ?? NaN),
      );
      const zs = areas.flatMap((m) =>
        Array.from(m.indices, (index) => m.positions[3 * index + 2] ?? NaN),
      );
      const inner = Math.min(...xs),
        outer = Math.max(...xs),
        end = Math.max(...zs);
      expect(Math.min(...zs)).toBeCloseTo(f, 5);
      expect(upperDraws.length).toBeGreaterThan(2);
      expect(outer - inner).toBeGreaterThan(2.5);
      expect(
        room.construction.supports.filter((s) => s.id.startsWith("quarters.catwalk.")),
      ).toHaveLength(2);
      for (const side of [-1, 1] as const) {
        const stem = "quarters.catwalk." + (side < 0 ? "port" : "starboard");
        const x = (side * (inner + outer)) / 2;
        for (const q of [f - 0.11, f + 0.11, f + 0.5 * (end - f), end - 0.23]) {
          for (const n of [-0.48, 0.0, 0.48]) {
            expect(blocked(contact, [x + n, h, q], up, 0.005), stem + " exact plane").toBe(true);
            expect(blocked(room.complete, [x + n, h, q], up, 0.005), stem + " drawable plane").toBe(
              true,
            );
          }
        }
        for (const y of [0.09, 0.88, 1.65]) {
          expect(blocked(contact, [x, h + y, f], fore, 0.36), stem + " unobstructed joint").toBe(
            false,
          );
          expect(blocked(room.complete, [x, h + y, f], fore, 0.36), stem + " optical joint").toBe(
            false,
          );
        }
        const sub = (end - f - 0.68) / 2,
          mid = f + 0.36 + sub;
        for (const w of [-0.45, 0, 0.45]) {
          expect(blocked(contact, [x + w, 0, mid], up, 0.015), stem + " lower floor").toBe(true);
          expect(blocked(contact, [x + w, 2.03, mid], fore, sub), stem + " lower passage").toBe(
            false,
          );
          expect(
            blocked(room.complete, [x + w, 2.03, mid], fore, sub),
            stem + " lower sightline",
          ).toBe(false);
        }
        expect(
          owners(upperDraws, (p) => p.startsWith(stem + ".cantilever.")).length,
        ).toBeGreaterThan(0);
        expect(
          owners(upperDraws, (p) => p.startsWith(stem + ".fascia.lamp.")).every(
            (range) => range.emission > 0,
          ),
        ).toBe(true);
        for (const edge of [inner, outer])
          expect(
            blocked(
              contact,
              [side * edge, h + Math.max(0.82, deck.c.guardHeight) - 0.029, mid],
              [side, 0, 0],
              0.075,
            ),
            stem + " open-edge guard",
          ).toBe(true);
        // The line across the side window stays above the slim handrail.
        expect(blocked(upperDraws, [x, h + 1.67, mid], [side, 0, 0], 4)).toBe(false);
        const n = deck.c.stairCount,
          dh = h / n,
          dz = deck.run / n;
        const runX = side * deck.dx;
        const flight = "flight." + (side < 0 ? "left" : "right");
        for (let i = 0; i < n; i++) {
          const rise = (i + 1) * dh,
            tip = f + deck.run - i * dz;
          const id = flight + ".step." + String(i);
          expect(blocked(contact, [runX, rise, tip - dz / 2], up, 0.008), id + " support").toBe(
            true,
          );
          expect(
            blocked(room.complete, [runX, rise, tip - dz / 2], up, 0.008),
            id + " tread face",
          ).toBe(true);
          const trim = owners(room.complete, (p) => p === id + ".light");
          expect(trim.length).toBe(1);
          expect(trim[0]?.emission).toBeGreaterThan(0);
          const gap: Vec3 = [runX, i * dh + 0.38 * dh, tip];
          expect(blocked(contact, gap, fore, 0.018), id + " controller riser").toBe(true);
          expect(blocked(room.complete, gap, fore, 0.018), id + " genuinely open tread").toBe(
            false,
          );
        }
        expect(blocked(contact, [runX, h + 1.6, f], fore, 0.23), flight + " upper approach").toBe(
          false,
        );
        expect(
          blocked(contact, [runX, 0, f + deck.run + 0.045], up, 0.008),
          flight + " lower approach",
        ).toBe(true);
      }
      await expect(verifyGeneralsQuarters(room)).resolves.toMatchObject({
        triangles: room.facts["Intact triangles"],
      });
    },
    25000,
  );

  it.each(levels)(
    "does not change any shared exterior meshes or add detached scenery at LOD %s",
    async (lod) => {
      const entry = flightDrawing("invisible-hand");
      if (!entry) throw Error("Missing registered flagship");
      const card = await entry.load();
      const base = card.presets[0]?.values;
      if (!base) throw Error("Missing default flagship values");
      const distance = (["near", "mid", "far"] as const)[lod];
      const off = await card.build({ ...base, lod: distance, embeddedLevels: false });
      const on = await card.build({ ...base, lod: distance, embeddedLevels: true });
      const shell = (model: typeof on) =>
        model.meshes.filter((m) => m.part.startsWith("bridgeShell.dooku."));
      expect(shell(on).length).toBeGreaterThan(0);
      expect(shell(on)).toEqual(shell(off));
      expect(off.meshes.some((m) => m.part.includes("quarters.catwalk"))).toBe(false);
      expect(on.meshes.some((m) => m.part === "interior.dooku.quarters.catwalk")).toBe(true);
      if (lod === 2)
        expect(on.meshes.reduce((n, m) => n + m.indices.length / 3, 0)).toBeLessThan(65536);
    },
    14000,
  );
});
