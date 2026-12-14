import { expect } from "vitest";
import {
  buildFrontierBlock,
  frontierHalo,
  frontierSide,
  frontierPacketBytes,
  frontierContactBytes,
  frontierDisplayKeyBytes,
  densePageBytes,
  verifyFrontierStock,
  supportsFrontierArms,
  supportsDryApproaches,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { occupiedPages } from "./street-seams";

// Account for all vertices and all triangle corners of this signed owner,
// including non-solid detail. Only the physical *index width* may change.
// These are the actual rendered indices, not any of the writer's estimates.
function words(mesh: SiteGeometry, id: string) {
  let points = 0,
    corners = 0;
  for (const b of mesh.batches) {
    const indices = new Set<number>();
    for (const p of b.parts) {
      if (p.owner !== id) continue;
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const n = b.indices[i];
        if (n === undefined) throw Error("Missing native contact index");
        indices.add(n);
        corners++;
      }
    }
    points += indices.size;
  }
  expect(points).toBeGreaterThan(0);
  expect(points).toBeLessThanOrEqual(corners);
  expect(corners).toBeLessThanOrEqual(65535);
  return { points, corners };
}

/** @param field - Old or new cold materialization. @param cell - The charged
 * address, never an inferred orientation. @returns Digest of the actual
 * near/far ordered typed arrays, dimensions, owners and attributed runs. */
export async function pageHash(field: SiteFrontier, cell: Cell) {
  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256");
  for (const detail of ["near", "far"] as const) {
    const mesh = buildFrontierBlock(field, cell, detail).geometry;
    if (!mesh) throw Error("Empty archived street page");
    hash.update(JSON.stringify([mesh.owners, mesh.coverage, mesh.detail]));
    for (const b of mesh.batches) {
      hash.update(JSON.stringify([b.material, b.parts, b.indices.BYTES_PER_ELEMENT]));
      for (const a of [b.positions, b.colors, b.normals, b.indices]) hash.update(a);
    }
  }
  return hash.digest("hex");
}

/** @param field - Independently restored dense writer, normal physical
 * delivery. @param scope - Keep the paired 16-bit proof separate from
 * a full near-support survey, where a plot may be split over two pages.
 * @returns Whole-page charges including all collateral halos,
 * not a count of meshes on the two changed landings. */
export async function contactCensus(field: SiteFrontier, scope: "pair" | "survey" = "pair") {
  const pages = new Map<string, Cell>();
  for (const { item } of field.plan.districts ?? []) {
    const [x, z] = item.at,
      dx = frontierHalo + (1 + (item.turn % 2 ? item.depth : item.width)) / 2,
      dz = frontierHalo + (1 + (item.turn % 2 ? item.width : item.depth)) / 2;
    for (let i = Math.floor((x - dx) / frontierSide); i <= Math.floor((x + dx) / frontierSide); i++)
      for (
        let j = Math.floor((z - dz) / frontierSide);
        j <= Math.floor((z + dz) / frontierSide);
        j++
      )
        pages.set([i, j].join(":"), [i, j]);
  }
  const peak = { near: 0, far: 0 };
  let observed = false;
  const signal = new AbortController().signal;
  for (const page of pages.values()) {
    const roster = field.growth?.plots(page) ?? [];
    const plan = {
      size: frontierSide,
      cellSize: field.plan.cellSize,
      placed: roster.map((p) => p.item),
    };
    const grades = new Map(roster.map((p) => [p.item.id, p.item.y]));
    for (const detail of ["near", "far"] as const) {
      const g = buildFrontierBlock(field, page, detail).geometry;
      if (!g) throw Error("Missing occupied frontage or halo");
      expect(verifyFrontierStock(field, page, g)).toBe(true);
      const bytes = frontierContactBytes(g, grades);
      if (bytes === undefined) throw Error("Unmeasured contact");
      const total = frontierPacketBytes(g) + bytes + frontierDisplayKeyBytes(g);
      expect(total).toBeLessThanOrEqual(densePageBytes);
      peak[detail] = Math.max(peak[detail], total);
      if (scope === "survey") {
        if (detail === "near") {
          expect(roster.length).toBeLessThanOrEqual(2);
          expect(supportsFrontierArms(field, page, g)).toBe(true);
          const surfaces = await readSiteSurfaces(g, plan, signal, undefined, bytes);
          const ground = surfaces?.contacts.find((c) => c.owner === null);
          if (!ground) throw Error("Missing street support on survey page");
          expect(supportsDryApproaches(field, g, ground, page)).toBe(true);
          observed = true;
        }
        continue;
      }
      // Far detail never authorizes a live contact; on the paired page
      // both submitted owner streams have to obey the same upper bound.
      if (page[0] !== 3 || page[1] !== -3) continue;
      expect(roster).toHaveLength(2);
      let old = 0,
        proposed = 0;
      for (const p of roster) {
        expect(occupiedPages(p.item)).toEqual([page]);
        const { points, corners } = words(g, p.item.id);
        old += points * 52 + 8 * corners;
        proposed += points * 52 + 6 * corners;
      }
      expect(old).toBe(1581784);
      expect(proposed).toBe(1529044);
      expect(proposed).toBeLessThanOrEqual(1536 * 1024);
      if (detail === "far") continue;
      const surfaces = await readSiteSurfaces(g, plan, signal, undefined, bytes);
      if (!surfaces) throw Error("No native release");
      expect(
        surfaces.contacts.reduce((n, s) => n + s.positions.byteLength + s.indices.byteLength, 0),
      ).toBe(bytes);
      expect(await readSiteSurfaces(g, plan, signal, undefined, bytes - 1)).toBeUndefined();
      expect(supportsFrontierArms(field, page, g)).toBe(true);
      const ground = surfaces.contacts.find((c) => c.owner === null);
      if (!ground) throw Error("Missing original street contact");
      expect(supportsDryApproaches(field, g, ground, page)).toBe(true);
      for (const owner of roster) {
        const item = surfaces.contacts.find((s) => s.owner === owner.item.id);
        expect(item?.indices).toBeInstanceOf(Uint16Array);
        if (!item) throw Error("Unreleased owner");
        expect(item.positions.length / 3).toBeLessThanOrEqual(words(g, owner.item.id).points);
      }
      observed = true;
      if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
        console.log("BOOK", JSON.stringify({ old, proposed, total, bytes }));
    }
  }
  expect(observed).toBe(true);
  return { peak, pages: pages.size };
}
