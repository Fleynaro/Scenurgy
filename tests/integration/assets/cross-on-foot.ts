import type { Scene } from "@babylonjs/core/scene";
import { expect } from "vitest";
import type { SiteGeometry, SitePlan, Cell } from "@scenurgy/settlement-pack";
import { enableNativePhysics } from "../../../apps/client/physics/native-scene";
import type { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";

/** Exercise the same shifted live viewport as the spectator. A new raycast
 * or reset at a remote target would conceal an input pause or omitted arm. */
export async function crossOnFoot(
  north: boolean,
  scene: Scene,
  plan: SitePlan,
  original: SiteGeometry,
  status: HTMLElement,
  window: Awaited<ReturnType<typeof openFrontier>>,
  signal: AbortSignal,
) {
  scene.useRightHandedSystem = true;
  if (!(await enableNativePhysics(scene, () => true))) throw Error("Missing survey scene");
  const surfaces = await readSiteSurfaces(original, plan, signal);
  if (!surfaces) throw Error("No local surface");
  const local = await installSiteGround(scene, plan, surfaces, signal);
  if (!local) throw Error("Local solver rejected");
  const spawn = enterSiteGround(plan, local);
  const start = local.controller.snapshot();
  if (!spawn || !start) throw Error("Missing standing pose");
  status.dataset.collisionReady = "true";
  const standby = { position: [0, 12, 0] as const, yaw: 0, pitch: 0 };
  const observer = window.expand(standby);
  await expect.poll(() => observer.status(), { timeout: 12000 }).toBe("streaming");
  observer.close(standby);
  const bookmark = window.viewpoint();
  expect(bookmark?.centre).toEqual(standby.position);
  // An earlier turn cancelled during preparation can neither activate
  // afterwards nor take ownership of this unrelated spectator bookmark.
  const cancelled = window.walk(local, spawn.yaw, 0);
  expect(cancelled?.leave()).toBe(true);
  expect(cancelled?.depart()).toBe(false);
  const walk = window.walk(local, spawn.yaw, 0);
  if (!walk) throw Error("Did not open");
  const axis = north ? 2 : 0,
    out: Cell = north ? [0, -1] : [-1, 0],
    back: Cell = [-out[0], -out[1]];
  const sample = () => {
    const p = walk.sample()?.logical;
    if (!p) throw Error("No supported pose");
    return p;
  };
  const wait = async () => {
    const at = performance.now();
    while (["preparing", "waiting"].includes(walk.stage())) {
      if (performance.now() - at > 15000) throw Error("Stalled worker window");
      await new Promise((r) => setTimeout(r, 1));
    }
    if (["limited", "refused"].includes(walk.stage())) throw Error(walk.reason() ?? "Refused");
  };
  try {
    expect(walk.stage()).toBe("preparing");
    expect(walk.depart()).toBe(false);
    expect(() => window.expand(standby)).toThrow(/Occupied/);
    expect(walk.advance(out)).toMatchObject({ kind: "Incomplete", reason: "coverage" });
    expect(sample().centre).toEqual(start.centre);
    await wait();
    expect(walk.stage()).toBe("ready");
    expect(walk.advance(out)).toMatchObject({ kind: "Incomplete", reason: "coverage" });
    expect(sample().centre[axis]).toBeCloseTo(start.centre[axis], 9);
    expect(walk.depart()).toBe(true);
    expect(walk.depart()).toBe(false);
    let pauses = 0;
    const go = async (axes: Cell) => {
      const prior = sample();
      let r = walk.advance(axes);
      if (walk.stage() === "waiting") {
        pauses++;
        expect(r).toMatchObject({ kind: "Incomplete", reason: "coverage" });
        // Outstanding work cannot be mistaken for idle camera frames,
        // nor accumulated into a jump when a slow worker finally returns.
        for (let i = 0; i < 124; i++) expect(walk.advance(axes)?.kind).toBe("Incomplete");
        expect(sample().centre).toEqual(prior.centre);
        await wait();
        expect(sample().centre[axis]).toBeCloseTo(prior.centre[axis], 9);
        expect(sample().support).toBe(prior.support);
        r = walk.advance(axes);
      }
      expect(r).toMatchObject({ kind: "Moved" });
      expect(sample().centre[axis] - prior.centre[axis]).toBeCloseTo(
        siteWalker.stepMetres * (north ? axes[1] : axes[0]),
        10,
      );
    };
    const distance = Math.round((4.2 * plan.cellSize) / siteWalker.stepMetres);
    for (let i = 0; i < distance; i++) await go(out);
    expect(pauses).toBeGreaterThan(0);
    const signed = sample();
    expect(signed.support).toBe(north ? "frontier:1:-1" : "frontier:-1:0");
    expect(walk.leave()).toBe(false);
    expect(sample()).toEqual(signed);
    expect(Number(status.dataset.frontierWindows)).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < distance - 9; i++) await go(back);
    expect(pauses).toBeGreaterThan(1);
    expect(sample().support).toBe(start.support);
    const end = sample();
    expect(walk.leave()).toBe(true);
    expect(walk.stage()).toBe("survey");
    expect(status.dataset.frontierActive).toBeUndefined();
    expect(status.dataset.collisionReady).toBe("true");
    expect(local.controller.snapshot()?.centre[axis]).toBeCloseTo(end.centre[axis], 9);
    expect(walk.advance(back)).toMatchObject({ kind: "Incomplete", reason: "stale" });
    expect(window.viewpoint()).toEqual(bookmark);
  } finally {
    walk.dispose();
    local.dispose();
  }
}
