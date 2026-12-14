import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  siteRangeBehavior,
  siteRoot,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { roadOutletCell } from "../../../apps/client/rendering/site/transport/origin";
import { openRoadSource } from "../../../apps/client/rendering/site/transport/source";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";

const bytes = 3 * 1024 * 1024;
const id = (name: string) => parseDurableId("unpainted:" + name, "");
const key = (cell: Cell) => cell.join(":");
const owner = (cell: Cell) => ["frontier", ...cell].join(":");

function page(block: { readonly geometry?: SiteGeometry }) {
  assert(block.geometry, "Expected a streamed terrain page");
  expect(block.geometry.owners).toEqual([]);
  expect(
    block.geometry.batches.every(({ parts }) => parts.every((part) => part.part !== "path")),
  ).toBe(true);
  expect(frontierPacketBytes(block.geometry)).toBeLessThan(bytes);
  return block.geometry;
}

/** @param mesh - Actual worker-transferred terrain. @param axis - Position
 * component normal to the seam. @param local - Exact page-local seam plane.
 * @returns All used ground vertices on that plane, independent of face order,
 * duplicated corners or rendering batches. No station metadata enters this read. */
function seam(mesh: SiteGeometry, axis: 0 | 2, local: number) {
  const rows = new Map<number, readonly number[]>();
  const tangent = axis === 0 ? 2 : 0;
  for (const { parts, indices, positions, normals } of mesh.batches)
    for (const part of parts) {
      if (part.part !== "ground") continue;
      for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i++) {
        const j = 3 * Number(indices[i]);
        if (positions[j + axis] !== Math.fround(local)) continue;
        const along = Number(positions[j + tangent]);
        const entry = [Number(positions[j + 1]), ...normals.subarray(j, j + 3)];
        const old = rows.get(along);
        if (old) expect(old).toEqual(entry);
        else rows.set(along, entry);
      }
    }
  return [...rows].sort(([a], [b]) => a - b);
}

/** @param mesh - Original indexed draw, before native cooking. @param x -
 * Block-local X. @param z - Block-local Z. @returns Highest actual solid
 * triangle at this point, including overhanging cover from either page. */
function top(mesh: SiteGeometry, x: number, z: number) {
  let height = -Infinity;
  for (const batch of mesh.batches) {
    const { indices, positions: p } = batch;
    for (const range of batch.parts) {
      if (!siteRangeBehavior(batch, range).solid) continue;
      for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i += 3) {
        const a = 3 * Number(indices[i]),
          b = 3 * Number(indices[i + 1]),
          c = 3 * Number(indices[i + 2]);
        const u = Number(p[b]) - Number(p[a]),
          v = Number(p[b + 2]) - Number(p[a + 2]),
          s = Number(p[c]) - Number(p[a]),
          t = Number(p[c + 2]) - Number(p[a + 2]);
        const det = u * t - v * s;
        if (Math.abs(det) < 1e-12) continue;
        const dx = x - Number(p[a]),
          dz = z - Number(p[a + 2]);
        const k = (dx * t - dz * s) / det,
          j = (u * dz - v * dx) / det;
        if (k < -1e-10 || j < -1e-10 || k + j > 1 + 1e-10) continue;
        height = Math.max(
          height,
          (1 - k - j) * Number(p[a + 1]) + k * Number(p[b + 1]) + j * Number(p[c + 1]),
        );
      }
    }
  }
  return height;
}

it.each([
  { seed: 561767, axis: 0 as const, pitch: 4.125, boundary: -1_152_000, lateral: 824_000 },
  { seed: 753143, axis: 2 as const, pitch: 5.375, boundary: 1_248_000, lateral: -1_024_000 },
])(
  "reads supported unpainted land without minting new road authority across axis $axis",
  async ({ seed, axis, pitch, boundary, lateral }) => {
    const life = new AbortController(),
      signal = life.signal;
    const installed = await bundledSite();
    const root = {
      world: id("survey"),
      timeline: id("original"),
      catalog: installed.metadata.lock,
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
      seed: parseWorldSeed(seed),
    };
    const at = (along: number, across: number): Cell =>
      axis === 0 ? [along, across] : [across, along];
    const site: SiteSketch = {
      size: 19,
      style: { hue: 126, richness: 0.37, period: 0.24 },
      cellSize: pitch,
      relief: 5.8,
      vegetation: 0.2,
      lakes: 0,
      rivers: 0,
      items: [],
      links: [],
      samples: [],
      // The existing outlet is a positive control. It cannot reach a new
      // corridor in the opposite corner just because that land is loaded.
      courses: [
        {
          id: "local-access",
          layer: "road",
          vertices: [at(11, 13), at(18, 13)],
        },
      ],
    };
    const writer = new WorldJournal(root);
    const gateway = await installedWorldGeneration();
    const result = await gateway.handle(writer, canonicalJson(siteDraft(root, site)), signal);
    assert(result.kind === "Committed", JSON.stringify(result));
    const archive = writer.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(archive));
    const kit = await siteForLock(cold.head().catalog);
    const { plan, request } = await restoreSite(cold, undefined, kit);
    expect(request.frontages).toBeUndefined();
    expect(plan.districts).toBeUndefined();
    expect(plan.blockStreets).toBeUndefined();
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    assert(field.kind === "Planned");
    const port = field.ports.find((p) => p.kind === "road");
    assert(port);
    const [entity] = cold.read().byType(siteRoot, undefined, 2);
    assert(entity);
    const outlet = {
      world: root.world,
      timeline: root.timeline,
      catalog: root.catalog,
      owner: entity.id,
      sourceRevision: 1,
      cell: roadOutletCell(port),
      port: port.id,
    };
    // Only a real, same-publication outlet may become a separate physical read.
    await expect(openRoadSource(cold, kit, outlet, signal)).resolves.toMatchObject({
      kind: "Ready",
    });

    // A boundary of a possible 128-station partition aligns with an actual
    // shared page edge, but this edition knows only pages, not regional grants.
    expect(Number.isInteger(boundary / 128)).toBe(true);
    const low = at(boundary / frontierSide - 1, lateral / frontierSide);
    const high = at(boundary / frontierSide, lateral / frontierSide);
    expect(Math.min(...[boundary, lateral].map((i) => Math.abs(i) * pitch))).toBeGreaterThan(
      100_000,
    );
    await expect(openRoadSource(cold, kit, { ...outlet, cell: high }, signal)).resolves.toEqual({
      kind: "Rejected",
      reason: "Port",
    });
    await expect(
      openRoadSource(cold, kit, { ...outlet, cell: high, port: "road:new-coarse-edge" }, signal),
    ).resolves.toEqual({ kind: "Rejected", reason: "Port" });

    const telemetry = new Telemetry("test.unpainted-frontier", false),
      span = telemetry.start("unpainted.frontier");
    const worker = transport(telemetry),
      reversed = transport(telemetry);
    const trace = telemetry.inject(span);
    try {
      const read = await openFrontierReader(
        worker.pool,
        request,
        field,
        telemetry,
        trace,
        root.catalog,
      );
      const a = page(await read(low, signal)),
        b = page(await read(high, signal));
      const left = (frontierSide / 2 + 0.5) * pitch,
        right = (-frontierSide / 2 + 0.5) * pitch;
      const matchingSeam = seam(a, axis, left);
      expect(matchingSeam).toHaveLength(frontierSide + 1);
      expect(seam(b, axis, right)).toEqual(matchingSeam);
      expect(new Set(matchingSeam.map(([, normal]) => normal[0])).size).toBeGreaterThan(3);

      // Fresh lease and full cold bind, first visiting the opposite side.
      const fromHigh = await openFrontierReader(
        reversed.pool,
        request,
        field,
        telemetry,
        trace,
        root.catalog,
      );
      for (const [cell, actual] of [
        [high, b],
        [low, a],
      ] as const)
        expect(await fingerprint(page(await fromHigh(cell, signal)))).toBe(
          await fingerprint(actual),
        );
      expect(worker.packets).toHaveLength(2);
      expect(reversed.packets).toHaveLength(2);
      expect(reversed.sent[0]).toBeGreaterThan(Number(reversed.sent[1]));
      expect(worker.detached() && reversed.detached()).toBe(true);

      await native(async (scene, physics) => {
        const original = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
        const base = await prepareFrontierSolids(scene, field, original, signal);
        const contacts = frontierContacts(scene, field, base, () => !signal.aborted);
        const leases: FrontierSolids[] = [];
        try {
          // Use the public 5×5 window unchanged. Repeat neither boundary read and
          // never queue a page on the route to either million-station address.
          for (let z = -2; z <= 2; z++)
            for (let x = -2; x <= 2; x++) {
              const cell: Cell = [low[0] + x, low[1] + z];
              const keyOf = key(cell);
              const geometry =
                keyOf === key(low) ? a : keyOf === key(high) ? b : page(await read(cell, signal));
              leases.push(
                await prepareFrontierSolids(
                  scene,
                  field,
                  geometry,
                  signal,
                  cell,
                  undefined,
                  bytes - frontierPacketBytes(geometry),
                ),
              );
            }
          expect(worker.packets).toHaveLength(25);
          expect(worker.sent.slice(1).every((n) => n < 500)).toBe(true);
          expect(worker.packets.every((n) => n < bytes)).toBe(true);
          expect(contacts.admit(low, leases), contacts.rejection).toBe(true);
          const active = contacts.ready;
          assert(active);
          expect(active.roads).toBe(0);
          expect(active.joined).toBe(0);
          expect(active.premises).toBe(0);
          expect(active.districtOwners).toEqual([]);
          const current = () => active.ground.current();
          const ray = createSolidRayQuery(scene, current, 2, siteWalker.endpointError);
          const point = (u: number, height: number, v: number): Vec3 =>
            axis === 0
              ? [u + active.shift[0], height, v + active.shift[1]]
              : [v + active.shift[0], height, u + active.shift[1]];
          // Compare the native first hit to a second measure of the original
          // indexed solids. A small rock on the opposite page may legitimately
          // overhang a matched land edge, so station-side alone is not ownership.
          const observed = new Set<string>();
          for (const [along] of matchingSeam.slice(1, -1))
            for (const offset of [-0.005, 0.005]) {
              const [x, z] = at(left + offset, along);
              const [dx, dz] = at(frontierSide * pitch, 0);
              const tops = new Map([
                [owner(low), top(a, x, z)],
                [owner(high), top(b, x - dx, z - dz)],
              ]);
              const y = Math.max(...tops.values());
              expect(Number.isFinite(y)).toBe(true);
              const hit = ray({
                ...current(),
                from: point(left + offset, y + 0.12, along),
                to: point(left + offset, y - 0.12, along),
              });
              assert(hit.kind === "Hit");
              expect(Math.abs(hit.position[1] - y)).toBeLessThan(0.005);
              expect(Math.abs(Number(tops.get(hit.owner)) - y)).toBeLessThan(0.005);
              observed.add(hit.owner);
            }
          expect(observed).toEqual(new Set([owner(low), owner(high)]));
        } finally {
          contacts.dispose();
          for (const lease of leases) lease.dispose();
          base.dispose();
        }
        expect(physics.getBodies()).toHaveLength(0);
      });
      expect(cold.captureRootCheckpoint()).toEqual(archive);
      expect(writer.captureRootCheckpoint()).toEqual(archive);
    } finally {
      worker.pool.dispose();
      reversed.pool.dispose();
      span.end();
      life.abort();
    }
  },
  30_000,
);
