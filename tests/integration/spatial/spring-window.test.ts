import { expect, it } from "vitest";
import type { Cell } from "@scenurgy/settlement-pack";
import { openFrontier } from "../../../apps/client/rendering/site/frontier-range";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { springRoute } from "./spring-trade-route";
import { springWindow } from "./spring-window";

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

it("retires a pending issue after both transfers without publishing the stale spring", async () => {
  await springWindow(async (view) => {
    const { host, stream, source, eye } = view;
    const extension = await openFrontier(host);
    const sent = stream.sent.length,
      received = stream.packets.length;
    const gate = stream.holdNext();
    const receipt = { held: false };
    void gate.then(() => {
      receipt.held = true;
    });
    const range = extension.expand(eye);
    try {
      const start = performance.now();
      while (!receipt.held) {
        if (range.status() === "blocked" || performance.now() - start > 15000)
          throw Error(range.reason?.() ?? "No signed receipt");
        await tick();
      }
      const release = await gate;
      try {
        expect(stream.sent).toHaveLength(sent + 1);
        expect(stream.packets).toHaveLength(received + 1);
        expect(stream.packets.at(-1)).toBeGreaterThan(0);
        expect(stream.detached()).toBe(true);
        expect(range.status()).toBe("loading");
        source.dispose();
        expect(host.current()).toBe(true);
      } finally {
        release();
      }
      await tick();
      expect(range.status()).toBe("blocked");
      expect(view.shown).toBe(0);
      expect(view.uploads).toBe(0);
      expect(host.batches.size).toBe(0);
      expect(stream.sent).toHaveLength(sent + 1);
      expect(host.status.dataset.frontierActive).toBeUndefined();
      expect(host.status.dataset.collisionReady).toBe("false");
    } finally {
      range.close();
    }
  });
}, 40000);

it("displays real cold spring geometry and hands the exact near owner to the signed walker", async () => {
  await springWindow(async (view) => {
    const { host, stream, receiver, eye, trade, metre, signal } = view;
    const { plan, original, status, batches, scene } = host;
    const extension = await openFrontier(host);
    const observer = extension.expand(eye);
    try {
      const start = performance.now();
      while (observer.status() === "loading" && performance.now() - start < 30000) await tick();
      expect(observer.status(), observer.reason?.()).toBe("streaming");
      expect(view.shown).toBe(1);
      expect(status.dataset).toMatchObject({
        frontierBlocks: "25",
        frontierActive: "true",
        collisionReady: "true",
      });
      expect(Number(status.dataset.frontierBodies)).toBeGreaterThan(0);
      // This survey pitch is dyadic. Compare all nine stations with real
      // indexed vertices *after* rebase, not a projected AABB or label.
      const missing = new Set(
        trade.run.cells.map(([x, z]) =>
          [metre(x), Math.fround(trade.field.sample(x, z).y), metre(z)].join(":"),
        ),
      );
      expect(missing.size).toBe(9);
      const [x, z] = extension.origin;
      for (const [mesh, batch] of batches) {
        if (batch.material !== "water") continue;
        expect(mesh.isEnabled()).toBe(true);
        expect(mesh.getIndices()).toBe(batch.indices);
        expect(mesh.getVerticesData("position")).toBe(batch.positions);
        const v = batch.positions;
        for (const i of batch.indices)
          missing.delete(
            [
              Number(v[3 * i]) + mesh.position.x + x,
              v[3 * i + 1],
              Number(v[3 * i + 2]) + mesh.position.z + z,
            ].join(":"),
          );
      }
      expect(missing).toEqual(new Set());
    } finally {
      observer.close();
    }

    const surfaces = await readSiteSurfaces(original, plan, signal);
    if (!surfaces) throw Error("Missing source surfaces");
    const local = await installSiteGround(scene, plan, surfaces, signal);
    if (!local) throw Error("Missing native owner");
    try {
      const spawn = enterSiteGround(plan, local);
      if (!spawn) throw Error("Missing survey actor");
      const { way } = springRoute(trade);
      const start = spawn.pose;
      const i = way.findIndex(
        ([x, z]) => metre(x) === start.centre[0] && metre(z) === start.centre[2],
      );
      const a = way[i],
        b = way[i + 1] ?? way[i - 1];
      if (!a || !b) throw Error("Spawn outside approved road");
      const d: Cell = [b[0] - a[0], b[1] - a[1]];
      const walk = extension.walk(local, Math.atan2(d[1], d[0]), 0);
      if (!walk) throw Error("Unlicensed walk");
      try {
        const began = performance.now();
        while (walk.stage() === "preparing" && performance.now() - began < 30000) await tick();
        expect(walk.stage(), walk.reason()).toBe("ready");
        expect(walk.installed()).toBe(true);
        expect(walk.depart()).toBe(true);
        expect(view.shown).toBe(2);
        const steps = 8;
        for (let k = 1; k <= steps; k++) {
          expect(walk.advance(d)).toMatchObject({ kind: "Moved" });
          expect(walk.sample()?.logical).toMatchObject({ tick: k, support: start.support });
        }
        const signed = walk.sample()?.logical;
        if (!signed) throw Error("Lost signed owner");
        expect(signed.frame).not.toBe(start.frame);
        expect(local.controller.snapshot()?.centre).toEqual(start.centre);
        expect(walk.leave()).toBe(true);
        const end = local.controller.snapshot();
        if (!end) throw Error("No measured return");
        expect(end).toMatchObject({ tick: start.tick, frame: start.frame, support: start.support });
        for (const axis of [0, 2] as const) {
          const distance = steps * siteWalker.stepMetres * d[axis === 0 ? 0 : 1];
          expect(end.centre[axis]).toBeCloseTo(start.centre[axis] + distance, 7);
          expect(end.centre[axis]).toBeCloseTo(signed.centre[axis], 7);
        }
        expect(Math.abs(end.centre[1] - signed.centre[1])).toBeLessThanOrEqual(
          siteWalker.endpointError,
        );
      } finally {
        walk.dispose();
      }
    } finally {
      local.dispose();
    }

    const prior = stream.sent.length;
    expect(prior).toBeGreaterThan(50);
    expect(stream.detached()).toBe(true);
    expect(receiver.metadata.lock).toBe(host.catalog);
    for (const changed of [
      { ...host, plan: trade.plan },
      { ...host, request: trade.request },
      { ...host, kit: receiver, stock: receiver.stock },
      { ...host, stock: receiver.stock },
    ])
      await expect(openFrontier(changed)).rejects.toThrow(/spring/i);
    expect(stream.sent).toHaveLength(prior);
    expect(trade.cold.captureRootCheckpoint()).toEqual(trade.saved);
  });
}, 80000);
