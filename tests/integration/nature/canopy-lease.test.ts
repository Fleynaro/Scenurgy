import { expect, it } from "vitest";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { Vec3 } from "@scenurgy/contracts";
import { range, settle, start } from "./flight-fixture";
import {
  fullCanopyTriangles,
  compactCanopyTriangles,
} from "../../../apps/client/terrain/rendering/canopy-plan";

it.each(["full", "compact"] as const)(
  "stages a bounded %s grove, picks an actual signed root over rebase, then refuses a damaged transfer",
  async (quality) => {
    const a = await range(quality);
    try {
      expect(await settle(a.flight)).toBe("streaming");
      const first = a.active(),
        origin = a.host.visibleOrigin;
      if (!origin) throw Error("Missing origin");
      const sum = () =>
        a.active().reduce((n, m) => n + (m.thinInstanceCount * m.getTotalIndices()) / 3, 0);
      expect(sum()).toBe(Number(a.dataset["canopyTriangles"]));
      expect(sum()).toBeGreaterThan(0);
      expect(sum()).toBeLessThanOrEqual(
        quality === "compact" ? compactCanopyTriangles : fullCanopyTriangles,
      );
      expect(first).toHaveLength(Number(a.dataset["canopyDraws"]));
      expect(new Set(a.displayed())).toEqual(new Set(first));
      expect(a.displayed()).toHaveLength(first.length);
      expect(first.length).toBeLessThanOrEqual(quality === "compact" ? 3 : 9);
      const all = a.scene.meshes.filter(
        (m): m is Mesh => m instanceof Mesh && m.name.startsWith("flight-tree:"),
      );
      expect(new Set(all.map((m) => m.geometry)).size).toBe(all.length);
      expect(new Set(all.map((m) => m.material)).size).toBe(1);
      expect(a.stock.every((k) => k.endsWith(quality === "compact" ? "/2" : "/0"))).toBe(true);
      const m = first.find((m) => m.name.split(":")[2] === (quality === "compact" ? "2" : "0"));
      const root = m?.thinInstanceGetWorldMatrices()[0]?.getTranslation();
      if (!m || !root) throw Error("Missing actual matrix");
      const place: Vec3 = [root.x + 64 * origin.x, root.y, root.z + 64 * origin.z];
      const before = a.hit(place, origin);
      expect(before["Feature"]).toBeTruthy();
      expect(before["Species"]).toBe(m.name.split(":")[1]);
      expect(before["Maturity"]).toMatch(/%$/u);
      // Move one owner while keeping the old stand inside both windows.
      const dx = place[0] < origin.x * 64 ? -1 : 1;
      a.flight.project([224, 30, 32], [dx, 0]);
      expect(await settle(a.flight)).toBe("streaming");
      const second = a.host.visibleOrigin;
      if (!second || second.x === origin.x) throw Error("Missed rebase");
      expect(first.every((mesh) => !a.host.inspection.accepts(mesh))).toBe(true);
      expect(a.hit(place, second)).toMatchObject({
        Feature: before["Feature"],
        Species: before["Species"],
        Maturity: before["Maturity"],
        Vigour: before["Vigour"],
      });
      expect(Number(a.dataset["flightBytes"])).toBeLessThan(25 * 512 * 1024);
      expect(new Set(a.stock).size).toBe(a.stock.length);
      const live = a.active(),
        old = sum();
      a.setFault("missing");
      a.flight.project([224 + dx * 64, 30, 32], [dx, 0]);
      expect(await settle(a.flight)).toBe("blocked");
      expect(a.host.visibleOrigin).toEqual(second);
      expect(a.active().every((mesh, i) => mesh === live[i])).toBe(true);
      expect(new Set(a.displayed())).toEqual(new Set(live));
      expect(sum()).toBe(old);
      expect(a.hit(place, second).Feature).toBe(before["Feature"]);
    } finally {
      await a.close();
    }
  },
  45000,
);

it.each([undefined, "full"] as const)(
  "cold-restores the actual historical edition (%s) on a fresh host",
  async (quality) => {
    const first = await range(quality);
    expect(await settle(first.flight)).toBe("streaming");
    const seen = first.dataset["flightRecipe"],
      stamp = await first.close();
    if (!stamp) throw Error("Missing checkpoint");
    const next = await range("compact", stamp);
    try {
      expect(next.flight.resume).toEqual(start);
      expect(await settle(next.flight)).toBe("streaming");
      expect(next.dataset["flightRecipe"]).toBe(seen);
      if (quality) expect(next.active().length).toBeGreaterThan(0);
      else {
        expect(next.active()).toHaveLength(0);
        expect(next.stock).toHaveLength(0);
      }
    } finally {
      await next.close();
    }
  },
  45000,
);

it.each(["stock", "owner"])(
  "does not expose a partial initial window with a stale %s",
  async (fault) => {
    const a = await range("full", undefined, fault);
    try {
      expect(await settle(a.flight)).toBe("blocked");
      expect(a.host.visibleOrigin).toBeUndefined();
      expect(a.active()).toHaveLength(0);
    } finally {
      await a.close();
    }
  },
  30000,
);
