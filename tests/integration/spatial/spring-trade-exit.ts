import { expect } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import { siteWalker, type SiteGround } from "../../../apps/client/rendering/site/native-ground";
import type { northLease } from "./north-lease";
import type { northMotion } from "./north-motion";

/** @param motion - Actual continuous signed steps, including the complete out-and-back walk.
 * @param lease - Live signed bank. @param local - Dormant bounded survey walker.
 * @param origin - Real spawn. @param next - The first road step of the same walk.
 * Exit one full station away so a stale local pose cannot satisfy a round trip.
 * A physical tick is a frame's observation stamp, not a global odometer. */
export function inspectExit(
  motion: ReturnType<typeof northMotion>,
  lease: Awaited<ReturnType<typeof northLease>>,
  local: SiteGround,
  origin: Cell,
  next: Cell,
) {
  const live = lease.contacts.ready;
  const sleeping = local.controller.snapshot();
  if (!live || !sleeping) throw Error("Missing exit authorities");
  const dormant = local.current();
  expect(dormant.tick).toBe(sleeping.tick);
  const ticks = motion.ticks;
  motion.check(live, origin);
  motion.road(live, origin, next);
  const n = motion.ticks - ticks;
  const signed = live.ground.current();
  const p = motion.here(live);
  expect(signed.tick).toBe(ticks + n);
  expect(signed.frame).not.toBe(dormant.frame);
  expect(local.controller.snapshot()).toBe(sleeping);
  expect(lease.contacts.returnToSurvey()).toBe(true);
  expect(live.ground.current().covered).toBeUndefined();
  expect(lease.contacts.ready).toBeUndefined();
  const end = local.controller.snapshot();
  if (!end) throw Error("No adopted pose");
  expect(end).toMatchObject({
    support: p.support,
    frame: dormant.frame,
    epoch: dormant.epoch,
    tick: dormant.tick,
  });
  for (const i of [0, 2] as const) expect(end.centre[i]).toBeCloseTo(p.centre[i], 7);
  expect(Math.abs(end.centre[1] - p.centre[1])).toBeLessThanOrEqual(siteWalker.endpointError);
  const dx = sleeping.centre[0] - end.centre[0],
    dz = sleeping.centre[2] - end.centre[2];
  const d = Math.hypot(dx, dz);
  expect(d).toBeGreaterThan(1);
  expect(n).toBe(Math.ceil(d / siteWalker.stepMetres));
  const stick: Cell = [dx / (n * siteWalker.stepMetres), dz / (n * siteWalker.stepMetres)];
  expect(local.controller.step(signed, stick)).toMatchObject({
    kind: "Incomplete",
    reason: "stale",
  });
  expect(local.controller.snapshot()).toBe(end);
  for (let j = 1; j <= n; j++) {
    local.advance();
    const move = local.controller.step(local.current(), stick);
    if (move.kind !== "Moved") throw Error(JSON.stringify({ j, move }));
    expect(move.pose).toMatchObject({
      frame: dormant.frame,
      epoch: dormant.epoch,
      tick: dormant.tick + j,
      support: sleeping.support,
    });
    expect(move.pose.centre[0]).toBeCloseTo(end.centre[0] + (dx * j) / n, 7);
    expect(move.pose.centre[2]).toBeCloseTo(end.centre[2] + (dz * j) / n, 7);
  }
  const returned = local.controller.snapshot();
  if (!returned) throw Error("Lost local actor");
  for (const i of [0, 2] as const) expect(returned.centre[i]).toBeCloseTo(sleeping.centre[i], 7);
  expect(Math.abs(returned.centre[1] - sleeping.centre[1])).toBeLessThanOrEqual(
    siteWalker.endpointError,
  );
  return { n, signed: signed.tick, prior: dormant.tick, local: returned.tick, d };
}
