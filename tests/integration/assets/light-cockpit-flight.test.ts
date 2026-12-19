import { expect, it } from "vitest";
import { buildFlight } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { panelDraws } from "../../../apps/client/games/space/instruments/panel-geometry";

for (const model of ["a-wing", "naboo-n1-starfighter"]) {
  it(
    model + " installs cockpit data only in the default occupied Near build",
    async () => {
      const installed = await buildFlight(model, { lod: "near", occupiedCockpit: true });
      const clear = await buildFlight(model, { lod: "near" });
      const override = await buildFlight(model, {
        lod: "near",
        occupiedCockpit: true,
        values: { detailedCockpit: false },
      });
      const far = await buildFlight(model, { lod: "far", occupiedCockpit: true });
      const channels = (a: typeof installed) =>
        a.model.meshes.flatMap((m) =>
          panelDraws(m).flatMap(({ binding }) => (binding ? [binding] : [])),
        );
      expect(new Set(channels(installed))).toEqual(
        new Set([
          "screen.radar",
          "screen.systems",
          "screen.energy",
          ...(model === "a-wing"
            ? ["screen.target", "lamp.brake", "lamp.fire", "lamp.power", "lamp.contact"]
            : []),
          "lamp.threat",
          "lamp.damage",
          "lamp.boost",
          "stick",
          "throttle",
        ]),
      );
      expect(channels(clear)).toEqual([]);
      expect(channels(override)).toEqual([]);
      expect(channels(far)).toEqual([]);
      expect(installed.pilot).toEqual(clear.pilot);
      expect(installed.half).toEqual(clear.half);
      expect(installed.center).toEqual(clear.center);
      expect(installed.hits).toEqual(clear.hits);
    },
    45000,
  );
}
