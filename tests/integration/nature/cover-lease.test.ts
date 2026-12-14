import { expect, it } from "vitest";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { soilAttribute } from "../../../apps/client/terrain/rendering/soil-finish";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import { readCover } from "@scenurgy/nature-pack/landscape";
import { range, settle, start } from "./flight-fixture";
import {
  extensionChoice,
  publishExtensionChoice,
} from "../../../apps/client/rendering/flight/extension-choice";
import { landscapeFixture } from "./landscape-fixture";
import { decodeTreeTile } from "../../../apps/client/terrain/rendering/tree-lease";
import {
  compactCoverTriangles,
  fullCoverTriangles,
} from "../../../apps/client/terrain/rendering/cover-plan";

/** @returns Stable signed sites on the post-cut surface, obtained on a
 * second freshly admitted World without access to the renderer tables. */
async function roots() {
  const source = await landscapeFixture(),
    { land } = source;
  try {
    const cell = { x: 3, z: -1 },
      tile = await source.tile(cell, land.coverRecipe);
    const expected = land.forest(cell)?.expected(cell);
    if (!expected || !tile.cave) throw Error("Missing real signed entrance");
    const forest = decodeTreeTile(tile.forest, expected);
    const sites = readCover(tile.cover, land.landscape, {
      cell,
      forest,
      positions: tile.positions,
      indices: tile.indices,
      cave: tile.cave,
      ...(tile.water && { water: tile.water }),
    });
    return ["outcrop", "tuft", "heath"].map((form) => {
      const s = sites.find((r) => r.form === form);
      if (!s) throw Error("Missing real planted family");
      // Avoid the exactly shared pole while probing real up-facing geometry.
      const at: Vec3 = [cell.x * 64 + s.x + 0.002, s.heightMm / 1000, cell.z * 64 + s.z - 0.002];
      return { site: s, at };
    });
  } finally {
    await source.close();
  }
}

type Flight = Awaited<ReturnType<typeof range>>;
/** @param a - Live flight. @param window - Installed owner. @param low -
 * Actual client policy. Compare every draw and instance to real Babylon data
 * structures and the worker's accepted rows, not the planned population. */
function budgets(a: Flight, window: SurfaceCell, low: boolean) {
  const visible = a.understorey(),
    d = a.dataset;
  const count = visible.reduce((n, m) => n + m.thinInstanceCount, 0),
    triangles = visible.reduce((n, m) => n + (m.thinInstanceCount * m.getTotalIndices()) / 3, 0);
  let occupied = 0;
  const required = new Set<string>();
  for (let x = window.x - 2; x <= window.x + 2; x++)
    for (let z = window.z - 2; z <= window.z + 2; z++) {
      const sites = a.counts.get([x, z].join("/"));
      if (a.landscape.retained({ x, z })) expect(sites).toBeUndefined();
      else if (sites === undefined) throw Error("Missing signed owner");
      else {
        occupied += sites;
        required.add(["flight", "Terrain surface", x, z].join(":"));
      }
    }
  expect(count).toBe(occupied);
  expect(count).toBeGreaterThan(100);
  expect(count).toBeLessThanOrEqual(3200);
  expect(triangles).toBeGreaterThan(0);
  expect(triangles).toBeLessThanOrEqual(low ? compactCoverTriangles : fullCoverTriangles);
  expect(visible.length).toBeLessThanOrEqual(low ? 4 : 12);
  expect(visible.some((m) => m.name.split(":")[2] === (low ? "2" : "0"))).toBe(true);
  expect(visible.every((m) => !a.allDisplayed().includes(m))).toBe(true);
  expect(new Set(a.groundStock).size).toBe(a.groundStock.length);
  expect(a.groundStock.every((k) => k.endsWith(low ? "/2" : "/0"))).toBe(true);
  const all = a.scene.meshes.filter(
    (m): m is Mesh => m instanceof Mesh && m.name.startsWith("flight-cover:"),
  );
  expect(new Set(all.map((m) => m.geometry)).size).toBe(all.length);
  expect(new Set(all.map((m) => m.material)).size).toBe(1);
  expect(all.length).toBeLessThanOrEqual(low ? 8 : 24);
  expect(d["coverDraws"]).toBe(String(visible.length));
  expect(d["coverInstances"]).toBe(String(count));
  expect(d["coverTriangles"]).toBe(String(triangles));
  expect(Number(d["flightBytes"])).toBeLessThanOrEqual(25 * 512 * 1024);
  const banks = a.scene.meshes.filter(
    (m): m is Mesh => m instanceof Mesh && m.isEnabled() && m.isVerticesDataPresent(soilAttribute),
  );
  expect(banks).toHaveLength(required.size);
  expect(new Set(banks.map((m) => m.name))).toEqual(required);
  expect(new Set(banks.map((m) => m.material)).size).toBe(1);
  for (const bank of banks) {
    expect(bank.name).toMatch(/^flight:Terrain surface:/);
    expect(bank.receiveShadows).toBe(true);
    expect(bank.getVertexBuffer(soilAttribute)).toMatchObject({ byteStride: 4, normalized: true });
  }
}

it.each(["full", "compact"] as const)(
  "reads actual %s on-bank rays across handoff and keeps the visible origin on refusal",
  async (quality) => {
    const targets = await roots();
    const a = await range(quality, undefined, undefined, true);
    try {
      expect(await settle(a.flight)).toBe("streaming");
      const origin = a.host.visibleOrigin;
      if (!origin) throw Error("Missing real origin");
      budgets(a, origin, quality === "compact");
      const before = a.understorey();
      const probe = (at: SurfaceCell) =>
        targets.map(({ site, at: position }) => {
          const r = a.hit(position, at, 1.5);
          expect(r).toMatchObject({
            Feature: site.key,
            Form: site.form,
            Cell: "3, -1",
            "Bank triangle": String(site.face),
          });
          expect(r["Part"]).toBeTruthy();
          expect(r["Material"]).toBeTruthy();
          return { key: r["Feature"], position: r["Placement"] };
        });
      const hits = probe(origin);
      a.flight.project([224, 30, 32], [1, 0]);
      expect(await settle(a.flight)).toBe("streaming");
      const next = a.host.visibleOrigin;
      if (!next || next.x === origin.x) throw Error("Missed rebase");
      expect(before.every((mesh) => !a.host.inspection.accepts(mesh))).toBe(true);
      budgets(a, next, quality === "compact");
      expect(probe(next)).toEqual(hits);
      const live = a.understorey(),
        trees = a.active();
      a.setFault("tamper");
      a.flight.project([288, 30, 32], [1, 0]);
      expect(await settle(a.flight)).toBe("blocked");
      expect(a.host.visibleOrigin).toEqual(next);
      expect(a.understorey().every((m, i) => m === live[i])).toBe(true);
      expect(a.active().every((m, i) => m === trees[i])).toBe(true);
      expect(probe(next)).toEqual(hits);
    } finally {
      await a.close();
    }
  },
  45000,
);

it.each([2, 3, 4])(
  "preserves exact v%i World camera and populations on a different host budget",
  async (edition) => {
    const a = await range(edition === 2 ? undefined : "full", undefined, undefined, edition === 4);
    expect(await settle(a.flight)).toBe("streaming");
    const d = a.dataset,
      recipe = d["flightRecipe"],
      count = d["coverInstances"],
      trees = d["treeInstances"];
    const saved = await a.close();
    expect(d["coverInstances"]).toBeUndefined();
    if (!saved) throw Error("Missing camera");
    const b = await range("compact", saved, undefined, edition !== 4);
    try {
      expect(await settle(b.flight)).toBe("streaming");
      expect(b.flight.resume).toEqual(start);
      expect(b.dataset["flightRecipe"]).toBe(recipe);
      expect(b.dataset["treeInstances"]).toBe(trees);
      expect(b.dataset["coverInstances"]).toBe(count);
      expect(b.counts.size > 0).toBe(edition === 4);
      expect(b.understorey().length > 0).toBe(edition === 4);
      expect(b.groundStock.length > 0).toBe(edition === 4);
      expect(b.scene.materials.some((m) => m.name === "upland-soil")).toBe(edition === 4);
      expect(b.scene.meshes.some((m) => m.isVerticesDataPresent(soilAttribute))).toBe(
        edition === 4,
      );
      expect(b.active().length > 0).toBe(edition !== 2);
    } finally {
      await b.close();
    }
  },
  45000,
);

it("scopes a real preflight choice to one free camera and refuses rebinding on handoff", async () => {
  const a = await range("compact");
  const { choice } = a.host,
    view = {};
  try {
    const old = publishExtensionChoice(view, choice);
    const current = publishExtensionChoice(view, choice);
    old();
    expect(extensionChoice(view)).toBe(choice);
    expect(extensionChoice({})).toBeUndefined();
    expect(choice.set(true)).toBeUndefined();
    expect(await settle(a.flight)).toBe("streaming");
    expect(choice.read()).toBeUndefined();
    expect(choice.set(true)).toBeUndefined();
    expect(a.understorey()).toHaveLength(0);
    // A reset discards this fresh session's camera. Only then can it
    // acquire a different range. A remembered camera cannot be rebound.
    a.flight.close();
    expect(choice.read()).toBe(false);
    expect(choice.set(true)).toBe(true);
    const next = a.host.expand(start);
    try {
      expect(choice.set(false)).toBeUndefined();
      expect(await settle(next)).toBe("streaming");
      expect(a.dataset["flightRecipe"]).toBe(a.landscape.coverRecipe);
      expect(a.understorey().length).toBeGreaterThan(0);
    } finally {
      next.close(start);
    }
    expect(choice.set(false)).toBeUndefined();
    expect(a.host.viewpoint()?.witness).toBe(a.landscape.coverRecipe);
    current();
    expect(extensionChoice(view)).toBeUndefined();
  } finally {
    await a.close();
  }
}, 45000);

it.each(["ledger", "ground", "soil"])(
  "keeps a missing or forged %s invisible",
  async (fault) => {
    const a = await range("compact", undefined, fault, true);
    try {
      expect(await settle(a.flight)).toBe("blocked");
      expect(a.host.visibleOrigin).toBeUndefined();
      expect(a.understorey()).toHaveLength(0);
      expect(a.active()).toHaveLength(0);
    } finally {
      await a.close();
    }
  },
  30000,
);
