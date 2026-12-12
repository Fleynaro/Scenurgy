import { expect, it } from "vitest";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { native } from "../physics/static-contact-scene";
import { prepareFrontierSolids } from "../../../apps/client/rendering/site/frontier-contact";
import { buildSiteGeometry, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  dryConnection,
  frontierSide as side,
  supportsDryApproaches,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { cutShoulder } from "../settlement/dry-cuts";
import { avenueWorld, blockOf } from "./site-avenue-world";

const signal = new AbortController().signal;
/** @param c - Exact signed block address. @returns Its map key, independent of traversal order. */
const key = (c: Cell) => c.join(":");
/** @param field - Independently restored scope. @param mesh - Actual draw receipt.
 * @param cell - Signed page or absent for the retained survey. @returns The
 * ground indices that would be used for the native shape, not parcel contact. */
async function earth(field: SiteFrontier, mesh: SiteGeometry, cell?: Cell) {
  const { plan } = field,
    plot = cell && field.growth?.at(cell);
  const local = cell
    ? { size: side, cellSize: plan.cellSize, placed: plot ? [plot.item] : [] }
    : plan;
  const source = await readSiteSurfaces(mesh, local, signal);
  const contact = source?.contacts.find((c) => c.owner === null);
  if (!contact) throw Error("No independent ground contact");
  return contact;
}

it.each([false, true])(
  "reads every issued hub, split lane and both real junctions from independent streams (far %s)",
  async (far) => {
    const { plan, field, kit, avenue, districts } = await avenueWorld(far);
    const route = avenue.cells,
      first = route[0],
      bend = route[1],
      end = route.at(-1);
    if (!first || !bend || !end) throw Error("No district street");
    const main = field.sample(...first).port,
      branch = field.sample(...bend).port;
    expect(main).not.toBe(branch);
    expect(dryConnection(plan, main, branch)).toBe(true);
    expect(dryConnection(plan, branch, main)).toBe(true);
    expect(dryConnection(plan, branch, "road:not-issued")).toBe(false);
    expect(dryConnection(plan, branch, undefined)).toBe(false);
    const base = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock),
      contact = await earth(field, base);
    expect(supportsDryApproaches(field, base, contact)).toBe(true);
    const port = field.ports.find((p) => p.id === avenue.port);
    if (!port) throw Error("No surveyed mouth");
    const partial = cutShoulder(base, port.at, [-port.out[0], -port.out[1]], 0.000125);
    expect(supportsDryApproaches(field, partial, contact)).toBe(false);
    expect(supportsDryApproaches(field, base, await earth(field, partial))).toBe(false);
    const cells = new Map<string, Cell>();
    const pages = new Map<string, SiteGeometry>();
    for (const at of [...route, ...districts.map((p) => p.front)]) {
      const cell = blockOf(at);
      cells.set(key(cell), cell);
    }
    for (const [id, cell] of cells) {
      const page = buildFrontierBlock(field, cell).geometry;
      if (!page) throw Error("Missing new street");
      const ground = await earth(field, page, cell);
      expect(supportsDryApproaches(field, page, ground, cell), id).toBe(true);
      expect(supportsDryApproaches(field, page, undefined, cell)).toBe(false);
      expect(supportsDryApproaches(field, page, { ...ground, owner: "site:other" }, cell)).toBe(
        false,
      );
      pages.set(id, page);
    }
    const split = route.findIndex(
      (c, j) =>
        j > 1 && j < route.length - 1 && key(blockOf(c)) !== key(blockOf(route[j - 1] ?? c)),
    );
    expect(split).toBeGreaterThan(1);
    // Cut in both directions at each link. Seeing the arm on an adjacent
    // block or the other side of a junction must never certify the gap.
    for (const i of [1, split, route.length - 1])
      for (const step of [1, -1]) {
        const at = route[step === 1 ? i - 1 : i],
          next = route[step === 1 ? i : i - 1];
        if (!at || !next) throw Error("No link");
        const cell = blockOf(at),
          mesh = pages.get(key(cell));
        if (!mesh) throw Error("Missing page");
        const ground = await earth(field, mesh, cell);
        const missing = cutShoulder(
          mesh,
          [at[0] - cell[0] * side, at[1] - cell[1] * side],
          [next[0] - at[0], next[1] - at[1]],
          0.000125,
        );
        expect(supportsDryApproaches(field, missing, ground, cell)).toBe(false);
        expect(supportsDryApproaches(field, mesh, await earth(field, missing, cell), cell)).toBe(
          false,
        );
      }
    const cell = blockOf(bend),
      mesh = pages.get(key(cell));
    if (!mesh) throw Error("Missing first page");
    await native(async (scene, physics) => {
      const old = await prepareFrontierSolids(scene, field, base, signal);
      const candidate = await prepareFrontierSolids(scene, field, mesh, signal, cell);
      try {
        const missing = cutShoulder(
          mesh,
          [bend[0] - side * cell[0], bend[1] - side * cell[1]],
          [first[0] - bend[0], first[1] - bend[1]],
          0.000125,
        );
        await expect(prepareFrontierSolids(scene, field, partial, signal)).rejects.toThrow(
          "Missing indexed avenue support",
        );
        await expect(prepareFrontierSolids(scene, field, missing, signal, cell)).rejects.toThrow(
          "Missing indexed avenue support",
        );
        expect(candidate.solids.every((s) => s.shape.live)).toBe(true);
        expect(old.solids.every((s) => s.shape.live)).toBe(true);
        expect(physics.getBodies()).toHaveLength(0);
      } finally {
        candidate.dispose();
        old.dispose();
      }
    });
    const stale: SiteFrontier = {
      ...field,
      sample(x, z) {
        const station = field.sample(x, z);
        return x === bend[0] && z === bend[1] ? { ...station, road: false } : station;
      },
    };
    expect(supportsDryApproaches(stale, mesh, await earth(field, mesh, cell), cell)).toBe(false);
  },
  30000,
);
