import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { it, expect, vi } from "vitest";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierOrigin } from "@scenurgy/settlement-pack/frontier";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import {
  installSiteGround,
  enterSiteGround,
  bakeSiteShape,
  siteWalker,
  type SiteGround,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { native } from "../physics/static-contact-scene";
import { read } from "./frontier-road-source";
import { cutDeck, cutRim } from "./road-bank-cut";
import { roadHost } from "./road-stage-fixture";

const cases = [
  { seed: 712432207, yaw: 0, alternate: false },
  { seed: 91972061, yaw: 3, alternate: true },
] as const;

function position(g: SiteGround, origin: Cell = [0, 0]) {
  const p = g.controller.snapshot(),
    s = g.current();
  if (!p || !s.covered) throw Error("No live traveller");
  const [x, y, z] = p.centre;
  return {
    x: x + origin[0],
    y,
    z: z + origin[1],
    support: p.support,
    tick: s.tick,
    epoch: s.epoch,
  };
}

function move(g: SiteGround, [dx, dz]: Cell, n: number) {
  for (let i = 0; i < n; i++) {
    g.advance();
    const outcome = g.controller.step(g.current(), [dx, dz]);
    if (outcome.kind !== "Moved")
      throw Error("Stopped at " + String(i) + " " + JSON.stringify(outcome));
  }
}

it.each(cases)(
  "keeps the live carried street under a restored deck through failed and successful rebases yaw $yaw",
  async (sample) => {
    const host = await roadHost(sample, true);
    const { plan, original, anchor, group, owner, journal, kit } = host;
    const { field, cell } = anchor;
    const signal = owner.signal;
    const { source } = group;
    try {
      const survey = await read(journal, sample, 0.125, kit);
      const out = survey.mouth.out;
      const [dx, dz] = out;
      const [x, , z] = survey.at(0, 0.125, 0);
      const cross = [x + source.origin[0], z + source.origin[1]] as const;
      const surfaces = await readSiteSurfaces(original, plan, signal);
      if (!surfaces) throw Error("No original survey");
      await native(async (localScene) => {
        const local = await installSiteGround(localScene, plan, surfaces, signal);
        if (!local || !enterSiteGround(plan, local)) throw Error("No ordinary retained spawn");
        try {
          const start = position(local);
          const steps = Math.round(
            ((cross[0] - start.x) * dx + (cross[1] - start.z) * dz) / siteWalker.stepMetres,
          );
          expect(steps).toBeGreaterThan(100);
          expect(steps).toBeLessThan(600);
          move(local, out, steps - 60);
          const approach = position(local);
          await native(async (scene, physics) => {
            const base = await prepareFrontierSolids(
              scene,
              field,
              original,
              signal,
              undefined,
              undefined,
              undefined,
              anchor,
            );
            const live = () => !signal.aborted;
            const service = frontierContacts(scene, field, base, live, local, anchor);
            const pages = new Map<string, FrontierSolids>();
            async function window(centre: Cell) {
              const blocks: FrontierSolids[] = [];
              for (let v = -2; v <= 2; v++)
                for (let u = -2; u <= 2; u++) {
                  const at: Cell = [centre[0] + u, centre[1] + v],
                    k = at.join(":");
                  let page = pages.get(k);
                  if (!page) {
                    const { geometry } = await host.read(at, signal);
                    page = await prepareFrontierSolids(
                      scene,
                      field,
                      geometry,
                      signal,
                      at,
                      undefined,
                      undefined,
                      anchor,
                    );
                    pages.set(k, page);
                  }
                  blocks.push(page);
                }
              return blocks;
            }
            const active = () => {
              const ready = service.ready;
              if (!ready) throw Error(service.rejection ?? "No carried bank");
              return ready;
            };
            try {
              const first = await window(cell);
              expect(service.admit(cell, first), service.rejection).toBe(true);
              const old = active();
              expect(position(old.ground, old.origin).tick).toBe(approach.tick);
              move(old.ground, out, 60);
              const prior = position(old.ground, old.origin);
              expect(prior.support).toBe(source.landId);
              expect(Math.hypot(cross[0] - prior.x, cross[1] - prior.z)).toBeLessThan(
                siteWalker.stepMetres,
              );
              const oldBodies = [...physics.getBodies()];
              const ray = createSolidRayQuery(
                scene,
                () => old.ground.current(),
                1,
                siteWalker.endpointError,
              );
              const proveOld = () => {
                expect(service.ready).toBe(old);
                expect(position(old.ground, old.origin)).toEqual(prior);
                const state = old.ground.current();
                for (const [y, target] of [
                  [0.125, source.landId],
                  [6.25, "quarry:terrace"],
                ] as const)
                  expect(
                    ray({ ...state, from: [x, y + 0.04, z], to: [x, y - 0.04, z] }),
                  ).toMatchObject({ kind: "Hit", owner: target });
              };
              const intact = () => {
                proveOld();
                expect(physics.getBodies()).toHaveLength(oldBodies.length);
                expect(
                  oldBodies.every((b, i) => physics.getBodies()[i] === b && !b.isDisposed),
                ).toBe(true);
              };
              intact();
              const next: Cell = [cell[0] - dz, cell[1] + dx];
              const incoming = await window(next);
              const selected = incoming.find((p) => p.roadBatches);
              const deck = group.stock.find((m) => m.owner === "quarry:terrace");
              if (!selected || !deck) throw Error("No original asset");
              expect(service.admit(next, incoming.slice(1))).toBe(false);
              intact();

              // A fresh genuine re-cook with a corrupted visual transfer only.
              const altered = await prepareFrontierSolids(
                scene,
                field,
                host.geometry,
                signal,
                cell,
                undefined,
                undefined,
                anchor,
              );
              try {
                const draw = altered.roadBatches?.[0];
                if (!draw) throw Error("No display");
                draw.colors[0] = Number(draw.colors[0]) + 0.125;
                expect(
                  service.admit(
                    next,
                    incoming.map((b) => (b === selected ? altered : b)),
                  ),
                ).toBe(false);
                expect(service.rejection).toMatch(/draw/);
                intact();
              } finally {
                altered.dispose();
              }

              const plugin = physics.getPhysicsPlugin();
              // Revoke only the new page between native registration and its
              // last measured placement. The old stamp remains observable.
              const abort = new AbortController();
              const expiring = await prepareFrontierSolids(
                scene,
                field,
                host.geometry,
                abort.signal,
                cell,
                undefined,
                undefined,
                anchor,
              );
              const sync = plugin.syncTransform.bind(plugin);
              const lost = vi.spyOn(plugin, "syncTransform").mockImplementation((body, node) => {
                sync(body, node);
                if (!abort.signal.aborted) {
                  abort.abort();
                  proveOld();
                }
              });
              try {
                expect(
                  service.admit(
                    next,
                    incoming.map((b) => (b === selected ? expiring : b)),
                  ),
                ).toBe(false);
                expect(abort.signal.aborted).toBe(true);
                expect(service.rejection).toMatch(/Retired native placement/);
                intact();
              } finally {
                lost.mockRestore();
                expiring.dispose();
              }
              const init = plugin.initBody.bind(plugin);
              let shifted = 0;
              const drift = vi
                .spyOn(plugin, "initBody")
                .mockImplementation((body, motion, p, q) => {
                  const position = shifted++ === 0 ? p.add(new Vector3(0.25, 0, 0)) : p;
                  init(body, motion, position, q);
                });
              try {
                expect(service.admit(next, incoming)).toBe(false);
                expect(shifted).toBeGreaterThan(0);
                expect(service.rejection).toMatch(/native placement/);
                intact();
              } finally {
                drift.mockRestore();
              }

              const [a, b] = frontierOrigin(plan, next);
              const translation = new Vector3(source.origin[0] - a, 0, source.origin[1] - b);
              for (const cut of [cutDeck(deck), cutRim(survey, source.landId, out)]) {
                const bad = bakeSiteShape(scene, cut);
                bad.filterMembershipMask = 2;
                const part = selected.solids.find((s) => s.owner === cut.owner);
                if (!part) throw Error("Missing test owner");
                const box = part.shape.getBoundingBox();
                const set = plugin.setShape.bind(plugin);
                let substitutions = 0;
                const replace = vi.spyOn(plugin, "setShape").mockImplementation((body, shape) => {
                  if (!shape) throw Error("Missing candidate slot");
                  const bounds = shape.getBoundingBox();
                  if (
                    !body.transformNode.position.equals(translation) ||
                    !bounds.minimum.equals(box.minimum) ||
                    !bounds.maximum.equals(box.maximum)
                  ) {
                    set(body, shape);
                    return;
                  }
                  // Keep the JS slot, raw transfer and its digest unmodified.
                  // Let the plugin actually install one incomplete shape.
                  set(body, bad);
                  expect(body.shape).toBe(shape);
                  proveOld();
                  const through = (v: Vector3) => {
                    const p = v.add(translation);
                    return physics.raycast(
                      p.add(new Vector3(0, 0.025, 0)),
                      p.add(new Vector3(0, -0.025, 0)),
                      { collideWith: 2 },
                    ).body;
                  };
                  expect(through(cut.hole)).toBeUndefined();
                  expect(through(cut.kept)).toBe(body);
                  substitutions++;
                });
                try {
                  expect(service.admit(next, incoming)).toBe(false);
                  expect(substitutions, service.rejection).toBe(1);
                  expect(service.rejection).toMatch(
                    cut.owner === source.landId ? /native path support/ : /native road face/,
                  );
                  intact();
                } finally {
                  replace.mockRestore();
                  bad.dispose();
                }
              }
              expect(service.returnToSurvey()).toBe(false);
              intact();
              expect(service.admit(next, incoming), service.rejection).toBe(true);
              const renewed = active();
              const carried = position(renewed.ground, renewed.origin);
              expect(carried).toMatchObject({
                epoch: prior.epoch + 1,
                tick: prior.tick,
                support: prior.support,
              });
              expect(Math.hypot(prior.x - carried.x, prior.z - carried.z)).toBeLessThan(1e-10);
              expect(Math.abs(prior.y - carried.y)).toBeLessThanOrEqual(siteWalker.endpointError);
              expect(oldBodies.every((body) => body.isDisposed)).toBe(true);
              expect(old.ground.current().covered).toBeUndefined();
              move(renewed.ground, [-dx, -dz], 60);
              // The original bank becomes usable for an actual third
              // admission. Activating it must not revive the old epoch.
              expect(service.admit(cell, first), service.rejection).toBe(true);
              expect(active().ground.current().epoch).toBe(prior.epoch + 2);
              expect(renewed.ground.current().covered).toBeUndefined();
              expect(old.ground.current().covered).toBeUndefined();
              expect(service.returnToSurvey()).toBe(true);
              const home = position(local);
              expect(home.support).toBe(approach.support);
              expect(Math.hypot(home.x - approach.x, home.z - approach.z)).toBeLessThan(1e-10);
              expect(physics.getBodies()).toHaveLength(0);
            } finally {
              service.dispose();
              for (const page of pages.values()) page.dispose();
              base.dispose();
            }
            expect(scene.transformNodes).toHaveLength(0);
          });
        } finally {
          local.dispose();
        }
      });
    } finally {
      host.dispose();
    }
  },
  30000,
);
