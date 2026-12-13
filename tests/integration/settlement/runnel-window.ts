import { expect } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import {
  frontierPacketBytes,
  frontierSide,
  planSiteFrontier,
  buildFrontierBlock,
} from "@scenurgy/settlement-pack/frontier";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import { openFrontierReader } from "../../../apps/client/compute/site";
import {
  readSiteSurfaces,
  type SiteContactSource,
} from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import type { survey } from "./forest-work";
import { joins } from "./slope-range";
import { readGrooves } from "./runnel-read";
import { substrate, matchingFaces } from "./contour-measure";
import { fingerprint } from "./wet-rim";

type Trial = Awaited<ReturnType<typeof survey>>;
type Page = { mesh: SiteGeometry; offset: Cell };

/** @param fresh - New World checkpoint. @param archive - Same survey at 1.11.
 * @param minerals - Optional 1.13 observer; 1.12 then supplies the archive.
 * @returns Cold seam counts, cost and observed scar count. The paired
 * reader uses a separate installation. Never rely on a local halo owner
 * also being loaded when the next request arrives. */
export async function signedWindow(
  fresh: Trial,
  archive: Trial,
  minerals?: (
    near: Page[],
    far: Page[],
    old: SiteGeometry[],
    contacts: SiteContactSource[],
    collar: Page[],
  ) => void,
) {
  const { plan, request, kit } = fresh,
    pitch = plan.cellSize;
  const source = planSiteFrontier(request, plan, kit.stock, kit),
    old = planSiteFrontier(archive.request, archive.plan, archive.kit.stock, archive.kit);
  if (source.kind !== "Planned" || old.kind !== "Planned") throw Error("Missing remote source");
  const port = source.ports.find((p) => p.kind === "river");
  if (!port) throw Error("Missing outlet");
  const axis = port.out[0] ? 0 : 1;
  const centre = (i: 0 | 1) => Math.floor((port.at[i] + port.out[i] * 137729) / frontierSide);
  const log = new Telemetry("test.runnel", false),
    span = log.start("window"),
    service = transport(log, kit);
  const signal = new AbortController().signal;
  let ok = false,
    grooves = 0,
    peak = 0,
    added = 0;
  try {
    const read = await openFrontierReader(
      service.pool,
      request,
      source,
      log,
      log.inject(span),
      kit.metadata.lock,
    );
    const near: Page[] = [],
      far: Page[] = [],
      original: SiteGeometry[] = [],
      contacts: SiteContactSource[] = [];
    // Produce diagonally opposite arrivals first; the seam proof itself
    // consumes row-major pages, not the actual delivery order.
    for (let k = 0; k < 25; k++) {
      const slot = k % 2 ? 24 - Math.floor(k / 2) : k / 2;
      const i = (slot % 5) - 2,
        j = Math.floor(slot / 5) - 2;
      const cell: Cell = [centre(0) + i, centre(1) + j],
        offset: Cell = [i * frontierSide * pitch, j * frontierSide * pitch];
      const mesh = (await read(cell, signal)).geometry,
        coarse = buildFrontierBlock(source, cell, "far").geometry,
        before = buildFrontierBlock(old, cell).geometry;
      if (!mesh || !coarse || !before) throw Error("Unreconstructed page");
      const a = substrate(before),
        b = substrate(mesh),
        c = substrate(coarse);
      const check = readGrooves(b, a, pitch);
      grooves += check.changed.length / 3;
      expect(check.minGrade).toBeGreaterThan(0.699);
      expect(check.maxGrade).toBeLessThan(4.501);
      expect(b.ground).toBe(c.ground);
      expect(b.residual).toEqual(a.residual);
      expect(b.feet).toEqual(a.feet);
      expect(b.fixed).toBe(a.fixed);
      const support = await readSiteSurfaces(
        mesh,
        { placed: [], cellSize: pitch, size: frontierSide },
        signal,
      );
      if (!support?.contacts[0]) throw Error("Missing signed contacts");
      expect(matchingFaces(c, support.contacts[0])).toBe(c.facets.length);
      peak = Math.max(
        peak,
        frontierPacketBytes(mesh) +
          support.contacts.reduce((n, p) => n + p.positions.byteLength + p.indices.byteLength, 0),
      );
      added = Math.max(added, frontierPacketBytes(mesh) - frontierPacketBytes(before));
      if (k === 24) {
        const replay = (await read([centre(0) - 2, centre(1) - 2], signal)).geometry;
        if (!replay || !near[0]) throw Error("Missing initial owner");
        expect(fingerprint(replay)).toBe(fingerprint(near[0].mesh));
      }
      if (minerals) {
        original[slot] = before;
        contacts[slot] = support.contacts[0];
      }
      near[slot] = { mesh, offset };
      far[slot] = { mesh: coarse, offset };
    }
    const seams = joins(near, axis, pitch);
    expect(joins(far, axis, pitch)).toEqual(seams);
    expect(peak).toBeLessThan(1536 * 1024);
    expect(added).toBeLessThanOrEqual(64 * 2 * 192);
    if (minerals) {
      expect(grooves).toBe(0);
      // Owner intervals run from -3.5 to +4.5 pitches. A station's
      // negative X/Z shoulder may rest on a different owner. Reconstruct
      // the two missing strips only AFTER the independent reads. These
      // are not extra prerequisites for the actual worker projection.
      const collar: Page[] = [];
      for (let i = -3; i <= 2; i++)
        for (let j = -3; j <= 2; j++) {
          if (i !== -3 && j !== -3) continue;
          const mesh = buildFrontierBlock(source, [centre(0) + i, centre(1) + j]).geometry;
          if (!mesh) throw Error("No mineral support page");
          collar.push({ mesh, offset: [i * frontierSide * pitch, j * frontierSide * pitch] });
        }
      minerals(near, far, original, contacts, collar);
    } else expect(grooves).toBeGreaterThan(100);
    expect(service.detached()).toBe(true);
    ok = true;
    return { peak, added, grooves, ...seams };
  } finally {
    service.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}
