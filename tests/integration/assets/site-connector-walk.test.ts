import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  type Cell,
  type SiteGeometry,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import { roadSection, roadSurface, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  prepareFrontierSolids,
  frontierContacts,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  installSiteGround,
  enterSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { native } from "../physics/static-contact-scene";
import { connectorTransfer } from "./connector-transfer";
import { walkStreet } from "./site-street-walk";

const signal = new AbortController().signal;

/** Reuse the SAME packet so only ownership of the verified plan differs.
 * @param field - Exact immutable verified projection.
 * @param other - Equal unowned World readback, not the field's plan.
 * @param packet - Native source also used by the actual journey. */
async function refuseOther(field: SiteFrontier, other: SitePlan, packet: SiteGeometry) {
  expect(field.plan).not.toBe(other);
  expect(canonicalJson(field.plan)).toBe(canonicalJson(other));
  const surfaces = await readSiteSurfaces(packet, other, signal);
  if (!surfaces) throw Error("Unusable comparison survey");
  await native(async (home) => {
    const actor = await installSiteGround(home, other, surfaces, signal);
    if (!actor) throw Error("Unusable comparison visitor");
    try {
      if (!enterSiteGround(other, actor)) throw Error("No legal comparison spawn");
      const before = actor.controller.snapshot();
      await native(async (scene, physics) => {
        const base = await prepareFrontierSolids(scene, field, packet, signal);
        try {
          expect(() => frontierContacts(scene, field, base, () => true, actor)).toThrow(
            "Foreign survey walker",
          );
          expect(physics.getBodies()).toHaveLength(0);
          expect(actor.controller.snapshot()).toBe(before);
          expect(actor.current().tick).toBe(0);
        } finally {
          base.dispose();
        }
      });
    } finally {
      actor.dispose();
    }
  });
}

it.each([false, true])(
  "carries the actual survey visitor over the inferred outlet and both junctions, then walks the reverse circuit (south=%s)",
  async (south) => {
    // The cold World used the compute transport. The two native scenes
    // here build from its one verified field; they do not request another
    // planner run or claim a browser's transfer and draw schedule.
    const { field, kit, plan: other } = await connectorTransfer(south, 4);
    const { plan } = field;
    const { size: n, cellSize: pitch, avenue } = plan;
    const feeder = plan.feeders?.[0];
    if (!feeder || !avenue || feeder.cells.length < 5) throw Error("Missing long paired approach");
    const steps = feeder.cells.map((i): Cell => [i % n, Math.floor(i / n)]);
    const station = steps.at(-2),
      prior = steps.at(-3);
    const port = field.ports.find((p) => p.id === feeder.port);
    if (!station || !prior || !port) throw Error("Missing measured approach");
    const original = buildSiteGeometry(plan, "near", 0, n, undefined, kit.stock);
    await refuseOther(field, other, original);
    const trip = await walkStreet(field, original, (scene, active) => {
      // Independently probe the exact penultimate inward lane. The ray
      // half-length is less than the pavement lift, even at each shoulder.
      const { ground } = active;
      const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
      const { pathHalf } = roadSection(pitch);
      const forward = (pathHalf + pitch / 2) / 2;
      const dx = prior[0] - station[0],
        dz = prior[1] - station[1];
      expect(Math.abs(dx) + Math.abs(dz)).toBe(1);
      const y = roadSurface(
        0.75 * field.sample(...station).y + 0.25 * field.sample(...prior).y,
        false,
      );
      for (const lane of [-0.85, 0, 0.85]) {
        const x =
            (station[0] + 0.5 - n / 2) * pitch +
            dx * forward +
            dz * lane * pathHalf -
            active.origin[0],
          z =
            (station[1] + 0.5 - n / 2) * pitch +
            dz * forward -
            dx * lane * pathHalf -
            active.origin[1];
        const hit = ray({ ...ground.current(), from: [x, y + 0.03, z], to: [x, y - 0.03, z] });
        if (hit.kind !== "Hit") throw Error(JSON.stringify({ station, prior, x, y, z, lane, hit }));
        expect(hit.owner).toBe("survey:land");
        expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.004);
        expect(hit.normal[1]).toBeGreaterThanOrEqual(0.85);
      }
    });
    // Freeze the first independently measured circuits. A corner or branch
    // silently dropped during regeneration must not shorten this evidence.
    expect({ ...trip.counts, approach: steps.length, spawn: trip.loop[0], tip: port.at }).toEqual(
      south
        ? {
            ticks: 13120,
            rebases: 40,
            rebuilt: 143,
            evicted: 200,
            issued: 122,
            approach: 5,
            spawn: [7, 9],
            tip: [7, 14],
          }
        : {
            ticks: 13612,
            rebases: 44,
            rebuilt: 157,
            evicted: 220,
            issued: 126,
            approach: 5,
            spawn: [5, 7],
            tip: [0, 7],
          },
    );
    expect(2 * (trip.loop.length - 1) * pitch).toBeCloseTo(south ? 1376 : 1427.6, 6);
    const outside: Cell = [port.at[0] + port.out[0], port.at[1] + port.out[1]];
    const arrival = (p: Cell) => p[0] === outside[0] && p[1] === outside[1];
    const first = trip.loop.findIndex(arrival);
    const last = trip.loop.length - 1 - [...trip.loop].reverse().findIndex(arrival);
    const approach = [...steps, outside];
    expect(first).toBeGreaterThanOrEqual(steps.length);
    expect(last).toBeGreaterThan(first);
    expect(trip.loop.slice(first - steps.length, first + 1)).toEqual(approach);
    expect(trip.loop.slice(last, last + approach.length)).toEqual(approach.reverse());
    // Every moved owner window loses one stripe, not an arbitrary teleport.
    expect(trip.counts.evicted).toBe(5 * trip.counts.rebases);
    expect(trip.counts.issued).toBe(avenue.cells.length);
    const minimum =
      2 * (2 * steps.length + avenue.cells.length - 1) * Math.ceil(pitch / siteWalker.stepMetres);
    expect(trip.counts.ticks).toBeGreaterThanOrEqual(minimum);
  },
  60000,
);
