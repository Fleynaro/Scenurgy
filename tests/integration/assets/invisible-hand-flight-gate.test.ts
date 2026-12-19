import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { describe, expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { handHangarFrame } from "@scenurgy/star-wars-pack/spacecraft/invisible-hand/hangar-frame";
import { buildContactShell } from "../../../apps/client/games/space/contact-shell";
import { Hull, sweep } from "../../../apps/client/games/space/contacts";

describe("Invisible Hand flight collision uses the installed Levels gate", () => {
  it.each([0, 50, 100])(
    "resolves the same approach against %s%% shutter opening",
    async (bayOpening) => {
      const ship = await buildFlight("invisible-hand", {
        lod: "far",
        geometry: "eco",
        values: { bayOpening },
      });
      const meshes = ship.model.meshes;
      expect(meshes.filter((m) => m.nonSolid).length).toBeGreaterThan(0);
      const gate = ship.boarding?.find((g) => g.outward[0] > 0);
      if (!gate) throw Error("Provider did not issue an admission frame.");
      const [x, y, z] = gate.threshold.map((v, i) => v - (ship.center[i] ?? 0));
      const hull = new Hull({
        id: "invisible-hand",
        position: Vector3.Zero(),
        half: Vector3.FromArray(ship.half),
        contactShell: buildContactShell(
          meshes.filter((m) => !m.nonSolid),
          ship.center,
          ship.half,
        ),
      });
      const fighter = (along: number) =>
        new Hull({
          id: "test-craft",
          position: new Vector3((x ?? 0) + 22, y, along),
          half: new Vector3(3.2, 1.5, 6),
          rotation: Quaternion.RotationAxis(Vector3.Up(), -Math.PI / 2),
          velocity: new Vector3(-15, 0, 0),
        });
      const hit = sweep(fighter(z ?? 0), hull, 2);
      expect(gate.open).toBe(bayOpening !== 0);
      if (gate.open) expect(hit).toBeUndefined();
      else expect(hit?.time).toBeLessThan(2);
      if (bayOpening === 50) {
        const fullyOpen = handHangarFrame({ length: 1088, beam: 100, bayOpening: 100 }, 1);
        // The middle of the half-open gap travels toward the bow, while the
        // earlier aft lane now meets solid doors rather than empty field.
        expect(gate.threshold[2]).toBeGreaterThan(fullyOpen.threshold[2] + 25);
        const aft = fullyOpen.threshold[2] - 25 - ship.center[2];
        expect(sweep(fighter(aft), hull, 2)?.time).toBeLessThan(2);
      }
    },
    30_000,
  );
});

it("SpaceSim gets both installed bridges regardless of the Models inspection camera", async () => {
  const settings = { lod: "far", geometry: "eco", preset: "Embedded decks" } as const;
  const [outside, fromBridge] = await Promise.all([
    buildFlight("invisible-hand", { ...settings, values: { interiorView: "exterior" } }),
    buildFlight("invisible-hand", { ...settings, values: { interiorView: "dooku-bow" } }),
  ]);
  const tally = (ship: typeof outside) =>
    ship.model.meshes.map((m) => [m.part, m.material, m.indices.length, m.positions.length]);
  expect(tally(fromBridge)).toEqual(tally(outside));
  for (const room of ["grievous", "dooku", "escape"])
    expect(outside.model.meshes.some(m => m.part.startsWith("interior." + room + "."))).toBe(true);
  expect(fromBridge.center).toEqual(outside.center);
  expect(fromBridge.boarding).toEqual(outside.boarding);
}, 30_000);
