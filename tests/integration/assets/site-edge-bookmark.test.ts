import { canonicalHash, parseDurableId, surfaceCellMetres } from "@scenurgy/contracts";
import {
  frontierSide,
  planSiteFrontier,
  siteFrontierVersion,
  type FrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import { expect, it } from "vitest";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { siteFlightBookmark } from "../../../apps/client/rendering/site/frontier-range";
import {
  flightCentre,
  flightWindow,
  guardFlight,
} from "../../../apps/client/terrain/generation/flight-window";
import { readGroundViewpoint } from "../../../apps/client/world/checkpoint-slot";
import { roadSurvey } from "./site-road";
import { transport } from "./site-transport";

it("recovers both complete edge windows of a cold Standard survey, never a clipped or foreign bookmark", async () => {
  const { request, plan, kit, stock, seed, catalog } = await roadSurvey(false);
  const field = planSiteFrontier(request, plan, stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  const recipe = (lock: string) => canonicalHash([siteFrontierVersion, lock, seed, request, plan]);
  const witness = await recipe(catalog),
    foreign = await recipe("0".repeat(64)),
    frame = parseDurableId("site:frontier", ""),
    width = frontierSide * plan.cellSize,
    half = (plan.size * plan.cellSize) / 2;
  const telemetry = new Telemetry("test.site.edge", false),
    span = telemetry.start("test.site.bookmark"),
    channel = transport(telemetry);
  let ok = false;
  try {
    const read = await openFrontierReader(
      channel.pool,
      request,
      field,
      telemetry,
      telemetry.inject(span),
      catalog,
    );
    let visible: readonly FrontierBlock[] = [];
    const display = flightWindow<FrontierBlock>({
      owner: parseDurableId("site:ground", ""),
      frame,
      recipe: witness,
      cellBytes: 3 * 1024 * 1024,
      current: () => true,
      async load({ x, z }, signal) {
        const value = await read([x, z], signal);
        return { value, bytes: frontierPacketBytes(value.geometry) };
      },
      show(_, blocks) {
        visible = blocks;
      },
      dispose() {},
    });
    try {
      for (const [sign, x] of [
        [-1, -2147483645],
        [1, 2147483644],
      ] as const) {
        const eye = x + 0.5 - sign;
        const focus = flightCentre([eye * surfaceCellMetres, surfaceCellMetres / 2], [sign, 0]);
        expect(focus).toEqual({ x, z: 0 });
        const position = [eye * width - half, 18, width / 2 - half] as const;
        const saved = readGroundViewpoint({
          witness,
          frame,
          focus,
          centre: position,
          yaw: (sign * Math.PI) / 2,
          pitch: 0,
        });
        if (!saved?.focus) throw Error("Lost signed checkpoint focus");
        expect(siteFlightBookmark(saved, witness, width, half)).toEqual(saved);
        expect(siteFlightBookmark(saved, foreign, width, half)).toBeUndefined();
        expect(await display.shift(saved.focus)).toBe("Ready");
        expect(visible).toHaveLength(25);
        const edge = visible.find(({ cell }) => cell[0] === x + 2 * sign && cell[1] === 0);
        if (!edge?.geometry) throw Error("Missing outer geometry");
        expect(edge.geometry.batches.some((b) => b.indices.length > 0)).toBe(true);
        if (sign < 0) {
          const repeat = await read(edge.cell, new AbortController().signal);
          expect(await fingerprint(repeat.geometry)).toBe(await fingerprint(edge.geometry));
        }
        // This same eye still fits one block farther out. Only the incomplete
        // outer ring must veto the bookmark, without replacing a ready frame.
        const clipped = { x: x + sign, z: 0 };
        const horizontal = [position[0], position[2]] as const;
        expect(guardFlight(clipped, horizontal, width, half)).toEqual(horizontal);
        expect(
          siteFlightBookmark({ ...saved, focus: clipped }, witness, width, half),
        ).toBeUndefined();
        const prior = visible;
        expect(await display.shift(clipped)).toBe("Failed");
        expect(visible).toBe(prior);
      }
      expect(display.stats().providerCalls).toBe(50);
      expect(channel.detached()).toBe(true);
      ok = true;
    } finally {
      await display.close();
    }
  } finally {
    channel.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
});
