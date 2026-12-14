import { rotateVector } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { buildGeneralsQuarters } from "@scenurgy/star-wars-pack/levels/invisible-hand/generals-quarters";
import { expect, it } from "vitest";
import { blocked } from "./triangle-contact-fixture";

it.each([0, 1, 2] as const)(
  "keeps both fitted console mouths physically and optically open at LOD %i",
  async (lod) => {
    const room = await buildGeneralsQuarters(lod);
    const contact = [{ positions: room.contact }];
    for (const name of ["leftConsole", "rightConsole"] as const) {
      const { at, port } = room.plan.deck.mounts[name];
      const f = rotateVector([0, 0, 1], port.pose.rotation);
      const sides = rotateVector([1, 0, 0], port.pose.rotation);
      const probe = (ahead: number, across: number, y: number): Vec3 => [
        at[0] + f[0] * ahead + sides[0] * across,
        at[1] + y,
        at[2] + f[2] * ahead + sides[2] * across,
      ];
      const found = room.complete.filter((m) => m.part.startsWith("object." + name + "."));
      expect(found.length).toBeGreaterThan(0);
      for (const across of [-0.41, 0, 0.41]) {
        for (const y of [0.42, 0.84, 1.48]) {
          const mid = probe(0.51, across, y);
          expect(blocked(found, mid, f, 0.47), name + " visible entrance").toBe(false);
          expect(blocked(contact, mid, f, 0.47), name + " physically clear entrance").toBe(false);
        }
      }
      expect(blocked(contact, probe(0, 0, 0.88), [0, 1, 0], 0.87), name + " standing space").toBe(
        false,
      );
      expect(blocked(contact, probe(0, 0, 0), [0, 1, 0], 0.019), name + " real floor").toBe(true);
      // Scan across the old recessed moat at Y≥0, rather than accepting the
      // old lower well floor as evidence of entry. Sample both sides of the
      // walking lane before the standing space itself.
      const rampDistance = room.plan.deck.recess + 0.1;
      for (const fraction of [0.2, 0.45, 0.63, 0.78, 0.9, 0.98])
        for (const across of [-0.31, 0, 0.31])
          expect(
            blocked(
              contact,
              probe(fraction * rampDistance, across, -at[1] * 0.5),
              [0, 1, 0],
              at[1] * 0.5 + 0.01,
            ),
            name + " approach dropped into the moat",
          ).toBe(true);

      // The protected side must not be falsely reported as empty when removing
      // the old drum or optimizing the far optical representation.
      expect(blocked(contact, probe(-0.64, 0.21, 0.64), f, 0.52), name + " furniture barrier").toBe(
        true,
      );
    }
  },
);
