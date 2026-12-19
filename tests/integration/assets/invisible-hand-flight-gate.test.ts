import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { describe, expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { buildContactShell } from "../../../apps/client/games/space/contact-shell";
import { Hull, sweep } from "../../../apps/client/games/space/contacts";

describe("Invisible Hand flight collision uses the installed Levels gate", () => {
  it.each([0, 100])(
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
      const fighter = new Hull({
        id: "test-craft",
        position: new Vector3((x ?? 0) + 22, y, z),
        half: new Vector3(3.2, 1.5, 6),
        rotation: Quaternion.RotationAxis(Vector3.Up(), -Math.PI / 2),
        velocity: new Vector3(-15, 0, 0),
      });
      const hit = sweep(fighter, hull, 2);
      expect(gate.open).toBe(bayOpening === 100);
      if (gate.open) expect(hit).toBeUndefined();
      else expect(hit?.time).toBeLessThan(2);
    },
    30_000,
  );
});
