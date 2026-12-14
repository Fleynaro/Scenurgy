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
  stream: { holdNext(): Promise<() => void>; readonly sent: readonly number[] },
  pinActive: () => () => void,
) {
  scene.useRightHandedSystem = true;
  if (!(await enableNativePhysics(scene, () => true))) throw Error("Missing survey scene");
  const surfaces = await readSiteSurfaces(original, plan, signal);
  if (!surfaces) throw Error("No local surface");
  const nativeBytes = surfaces.contacts.reduce(
    (n, s) => n + s.positions.byteLength + s.indices.byteLength,
    0,
  );
  expect(
    await readSiteSurfaces(original, plan, signal, undefined, nativeBytes - 1),
  ).toBeUndefined();
  expect(await readSiteSurfaces(original, plan, signal, undefined, nativeBytes)).toBeDefined();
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
  const withheld = stream.holdNext();
  const cancelled = window.walk(local, spawn.yaw, 0);
  const resume = await withheld;
  const sent = stream.sent.length;
  expect(status.dataset.frontierPeakRunning).toBe("3");
  expect(cancelled?.leave()).toBe(true);
  expect(cancelled?.depart()).toBe(false);
  const walk = window.walk(local, spawn.yaw, 0);
  if (!walk) throw Error("Did not open");
  // A stale transferred but not yet received page must still own both
  // charges. Restarting immediately cannot open another source through
  // the pending slot, activate old contacts or move the original walker.
  try {
    await new Promise((r) => setTimeout(r, 5));
    expect(status.dataset.frontierStage).toBe("draining");
    expect(status.dataset.frontierActive).toBeUndefined();
    expect(stream.sent.length).toBe(sent);
    expect(walk.installed()).toBe(false);
    expect(walk.sample()?.logical).toEqual(start);
  } finally {
    resume();
  }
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
    expect(status.dataset.frontierForecasts).toBe("0");
    expect(status.dataset.frontierPeakRunning).toBe("3");
    expect(Number(status.dataset.frontierPeakChargedBytes)).toBe(25 * 3 * 1024 * 1024);
    expect(Number(status.dataset.frontierReservationCeiling)).toBe((25 * 3 + 8) * 1024 * 1024);
    expect(walk.advance(out)).toMatchObject({ kind: "Incomplete", reason: "coverage" });
    expect(sample().centre[axis]).toBeCloseTo(start.centre[axis], 9);
    expect(walk.depart()).toBe(true);
    expect(walk.depart()).toBe(false);
    // Retire a real *transferred* shoulder window, then pulse both
    // directions much faster than that delayed worker can acknowledge.
    // The first window cannot publish; no loaded-but-inactive floor may
    // contribute a step or a second worker credit.
    const delayed = stream.holdNext();
    const beforeTurn = sample();
    const windows = status.dataset.frontierWindows;
    const side: Cell = north ? [1, 0] : [0, 1];
    const opposite: Cell = [-side[0], -side[1]];
    expect(walk.advance(side)).toMatchObject({ kind: "Incomplete", reason: "coverage" });
    const deliver = await delayed;
    const work = stream.sent.length;
    try {
      for (let i = 0; i < 37; i++)
        expect(walk.advance(i % 2 === 0 ? opposite : side)?.kind).toBe("Incomplete");
      expect(walk.advance(out)?.kind).toBe("Incomplete");
      await new Promise((r) => setTimeout(r, 10));
      expect(status.dataset.frontierWindows).toBe(windows);
      expect(status.dataset.frontierForecasts).toBe("0");
      expect(stream.sent.length).toBe(work);
      expect(Number(status.dataset.frontierChargedUnits)).toBeGreaterThan(25);
      expect(Number(status.dataset.frontierChargedUnits)).toBeLessThanOrEqual(51);
      expect(Number(status.dataset.frontierReservationCeiling)).toBeLessThanOrEqual(
        161 * 1024 * 1024,
      );
      expect(walk.stage()).toBe("waiting");
      expect(sample()).toEqual(beforeTurn);
    } finally {
      deliver();
    }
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
    await go(out);
    const verifyCurrent = pinActive(),
      covered = status.dataset.frontierWindows;
    const held = stream.holdNext();
    const leadAt = Math.ceil(plan.cellSize / siteWalker.stepMetres) + 4;
    for (let i = 1; i < leadAt; i++) await go(out);
    await expect.poll(() => status.dataset.frontierForecasts, { timeout: 8000 }).toBe("1");
    const release = await held;
    try {
      expect(walk.stage()).toBe("walking");
      expect(status.dataset.frontierWindows).toBe(covered);
      // While an actual transferred receipt is being withheld, this movement
      // still uses the *old* verified bodies. No speculative coverage needed.
      await go(out);
      verifyCurrent();
    } finally {
      release();
    }
    await expect.poll(() => status.dataset.frontierParked, { timeout: 8000 }).toBe("5");
    expect(status.dataset.frontierForecastHits).toBe("0");
    expect(status.dataset.frontierWindows).toBe(covered);
    expect(status.dataset.frontierStage).toBe("active");
    expect(status.dataset.frontierPending).toBe("0");
    verifyCurrent();
    for (let i = leadAt + 1; i < distance; i++) await go(out);
    expect(pauses).toBeGreaterThan(0);
    const signed = sample();
    expect(signed.support).toBe(north ? "frontier:1:-1" : "frontier:-1:0");
    expect(walk.leave()).toBe(false);
    expect(sample()).toEqual(signed);
    expect(Number(status.dataset.frontierWindows)).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < distance - 9; i++) await go(back);
    expect(pauses).toBeGreaterThan(1);
    expect(Number(status.dataset.frontierPeakChargedBytes)).toBeLessThanOrEqual(
      51 * 3 * 1024 * 1024,
    );
    expect(Number(status.dataset.frontierReservationCeiling)).toBeLessThanOrEqual(
      (51 * 3 + 8) * 1024 * 1024,
    );
    expect(sample().support).toBe(start.support);
    const end = sample();
    expect(status.dataset.frontierForecasts).toBe("2");
    expect(status.dataset.frontierForecastHits).toBe("2");
    const trips = Number(status.dataset.frontierTrips);
    expect(trips).toBe(stream.sent.length - sent);
    expect(trips).toBeLessThan(Number(status.dataset.frontierLoads) - 5);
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
