import { expect } from "vitest";
import type { Scene } from "@babylonjs/core/scene";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import type { SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import type { openFrontierReader } from "../../../apps/client/compute/site";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker, type SiteGround } from "../../../apps/client/rendering/site/native-ground";
import { blockOf } from "../assets/site-avenue-world";

export const pageLimit = 3 * 1024 * 1024;
/** @param geometry - Incoming signed packet, including possible retained holes.
 * @returns The same remaining preparation allowance as the display host:
 * charge transfer arrays plus the two-byte signature characters first. */
export const contactBudget = (geometry: SiteGeometry | undefined) =>
  pageLimit - frontierPacketBytes(geometry) - (geometry ? 64 : "retained".length) * 2;
type Page = { solids: FrontierSolids; mesh: SiteGeometry | undefined };
const key = (c: Cell) => c.join(":");

/** Retain the production 25-page footprint and transfer batches of at most
 * three. One axial move may stage five new pages before releasing five old
 * ones. Retiring a page must not lose the traveller or retain all geometry.
 * @param scene - Dedicated signed contact scene. @param field - Cold survey.
 * @param retained - Near receipt used to spawn the player.
 * @param local - That exact player's only local controller.
 * @param current - Journal identity and lifetime fence.
 * @param read - Catalog-bound signed worker. @param signal - Journey lifetime.
 * @returns Incremental lens onto a single monotonically advancing actor. */
export async function northLease(
  scene: Scene,
  field: SiteFrontier,
  retained: SiteGeometry,
  local: SiteGround,
  current: () => boolean,
  read: Awaited<ReturnType<typeof openFrontierReader>>,
  signal: AbortSignal,
) {
  const base = await prepareFrontierSolids(scene, field, retained, signal);
  const contacts = frontierContacts(scene, field, base, current, local);
  const pages = new Map<string, Page>();
  const cooks = new Set<string>();
  const evidence = { rebases: 0, rebuilt: 0, retired: 0, requests: 0 };
  async function open(at: Cell) {
    const centre = blockOf(at);
    const previous = contacts.ready;
    if (previous && key(previous.centre) === key(centre)) return previous;
    const before = (previous?.ground ?? local).controller.snapshot();
    if (!before) throw Error("No live player at window transfer");
    const window = Array.from(
      { length: 25 },
      (_, i): Cell => [centre[0] + (i % 5) - 2, centre[1] + Math.floor(i / 5) - 2],
    );
    const needed = window.filter((p) => !pages.has(key(p)));
    expect(needed.length).toBe(previous ? 5 : 25);
    for (let i = 0; i < needed.length; i += 3) {
      const group = needed.slice(i, i + 3);
      const receipts = await Promise.all(group.map((p) => read(p, signal)));
      for (const [j, { cell, geometry }] of receipts.entries()) {
        expect(cell).toEqual(group[j]);
        const solids = await prepareFrontierSolids(
          scene,
          field,
          geometry,
          signal,
          cell,
          undefined,
          contactBudget(geometry),
        );
        const id = key(cell);
        pages.set(id, { solids, mesh: geometry });
        if (cooks.has(id)) evidence.rebuilt++;
        cooks.add(id);
        evidence.requests++;
      }
    }
    expect(pages.size).toBeLessThanOrEqual(30);
    const blocks = window.map((p) => {
      const page = pages.get(key(p));
      if (!page) throw Error("Incomplete window");
      return page.solids;
    });
    if (!contacts.admit(centre, blocks))
      throw Error(JSON.stringify({ centre, at, reason: contacts.rejection, before }));
    const next = contacts.ready;
    const after = next?.ground.controller.snapshot();
    if (!next || !after) throw Error("No player after handoff");
    expect(after.tick).toBe(before.tick);
    expect(after.support).toBe(before.support);
    expect(after.centre[0] + next.origin[0]).toBeCloseTo(
      before.centre[0] + (previous?.origin[0] ?? 0),
      9,
    );
    expect(after.centre[2] + next.origin[1]).toBeCloseTo(
      before.centre[2] + (previous?.origin[1] ?? 0),
      9,
    );
    expect(Math.abs(after.centre[1] - before.centre[1])).toBeLessThanOrEqual(
      2 * siteWalker.endpointError + 1e-6,
    );
    if (previous) {
      expect(previous.ground.current().covered).toBeUndefined();
      evidence.rebases++;
    }
    const live = new Set(window.map(key));
    for (const [id, page] of pages)
      if (!live.has(id)) {
        page.solids.dispose();
        pages.delete(id);
        evidence.retired++;
      }
    expect(pages.size).toBe(25);
    return next;
  }
  return {
    open,
    contacts,
    evidence,
    /** @param at - Signed station whose unaltered visual bytes are needed.
     * @returns Its worker packet, not a regenerated substitute. */
    mesh(at: Cell) {
      const geometry = pages.get(key(blockOf(at)))?.mesh;
      if (!geometry) throw Error("No signed receiver");
      return geometry;
    },
    dispose() {
      contacts.dispose();
      for (const page of pages.values()) page.solids.dispose();
      base.dispose();
    },
  };
}
