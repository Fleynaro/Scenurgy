import { auditBankBakes } from "./tributary-bakes";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { buildSiteGeometry, type Cell, type SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide as side,
  supportsTributary,
} from "@scenurgy/settlement-pack/frontier";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { frontierReply, geometryBytes } from "../../../apps/client/compute/site/packet";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { bankFaces } from "./tributary-earth";
import { coldSpring, blindSprings, type SpringFixture } from "./tributary-fixture";
import { signedPage, wetPages, type Basin } from "./tributary-worker";

const local = (s: number, i: number, pitch: number) => (s + 0.5 - (i + 0.5) * side) * pitch;

/** @param basin - Host survey. @param page - Independently requested
 * block. @param mesh - Worker output. @returns A shifted midpoint between
 * two correct wet stations; the endpoint-only gate cannot detect it. */
function breakGrade(basin: Basin, page: Cell, mesh: SiteGeometry) {
  const altered = structuredClone(mesh),
    pitch = basin.plan.cellSize;
  for (const [i, b] of basin.run.cells.entries()) {
    const a = basin.run.cells[i - 1];
    if (!a || i < 2) continue;
    const x = local((a[0] + b[0]) / 2, page[0], pitch),
      z = local((a[1] + b[1]) / 2, page[1], pitch);
    let edits = 0;
    for (const batch of altered.batches) {
      if (batch.material !== "water") continue;
      const v = batch.positions;
      for (let j = 0; j < v.length; j += 3)
        if (v[j] === x && v[j + 2] === z) {
          v[j + 1] = Number(v[j + 1]) + 0.027;
          edits++;
        }
    }
    if (edits) return altered;
  }
  return;
}

async function measure(transpose: boolean, variant?: SpringFixture) {
  const basin = await coldSpring(transpose, variant),
    { kit, field, run, plan } = basin;
  const pages = wetPages(basin);
  expect(pages.length).toBeGreaterThan(1);
  const received = new Map<string, SiteGeometry>();
  for (const cell of pages.slice().reverse()) {
    const { geometry } = await signedPage(basin, cell);
    if (!geometry) throw Error("Missing signed surface");
    expect(geometryBytes(geometry.batches)).toBeLessThan(1024 * 1024);
    expect(geometry).toEqual(buildFrontierBlock(field, cell).geometry);
    const far = buildFrontierBlock(field, cell, "far").geometry;
    expect(far && supportsTributary(field, cell, far)).toBe(true);
    received.set(cell.join(":"), geometry);
  }
  const first = pages[0];
  if (!first) throw Error("No cold signed pages");
  expect((await signedPage(basin, first)).geometry).toEqual(received.get(first.join(":")));
  const body = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const life = new AbortController(),
    blocks: FrontierSolids[] = [];
  try {
    expect(
      scene.enablePhysics(
        Vector3.Zero(),
        new HavokPlugin(false, await HavokPhysics({ wasmBinary: new Uint8Array(body).buffer })),
      ),
    ).toBe(true);
    const mid = run.cells[Math.floor(run.cells.length / 2)];
    if (!mid) throw Error("No ordered middle station");
    const centre: Cell = [Math.floor(mid[0] / side), Math.floor(mid[1] / side)];
    const base = await prepareFrontierSolids(
      scene,
      field,
      buildSiteGeometry(field.plan, "near", 0, plan.size, undefined, kit.stock),
      life.signal,
    );
    const rig = frontierContacts(scene, field, base, () => !life.signal.aborted);
    let damaged = 0,
      reused = 0,
      bankCount = 0,
      affected = 0;
    try {
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const cell: Cell = [centre[0] + i, centre[1] + j];
          const worker = received.get(cell.join(":"));
          if (worker) reused++;
          const geometry = worker ?? buildFrontierBlock(field, cell).geometry;
          if (geometry) received.set(cell.join(":"), geometry);
          const live = await prepareFrontierSolids(scene, field, geometry, life.signal, cell);
          blocks.push(live);
          if (geometry) {
            const count = await auditBankBakes(field, cell, geometry, live, life.signal);
            bankCount += count;
            affected += Number(count > 0);
          }
          if (!worker) continue;
          const altered = breakGrade(basin, cell, worker);
          if (!altered) continue;
          expect(() => frontierReply({ cell, geometry: altered }, field, cell)).toThrow(
            "Broken signed tributary",
          );
          await expect(
            prepareFrontierSolids(scene, field, altered, life.signal, cell),
          ).rejects.toThrow("Broken signed tributary");
          expect(supportsTributary({ ...field }, cell, worker)).toBe(false);
          damaged++;
        }
      expect(reused).toBe(pages.length);
      expect(damaged).toBeGreaterThan(0);
      expect(rig.admit(centre, blocks), rig.rejection).toBe(true);
      const ready = rig.ready;
      if (!ready) throw Error("No physically admitted spring");
      expect(ready.water).toBeGreaterThanOrEqual(run.cells.length);
      const ray = createSolidRayQuery(
        scene,
        () => ready.ground.current(),
        1,
        siteWalker.endpointError,
      );
      const at = (p: Cell, height: number) => {
        const x = local(p[0], centre[0], plan.cellSize) + ready.shift[0];
        const z = local(p[1], centre[1], plan.cellSize) + ready.shift[1];
        return ray({
          ...ready.ground.current(),
          from: [x, height + 0.04, z],
          to: [x, height - 0.04, z],
        });
      };
      // Probe actual spans, not just station vertices admitted by the
      // resident. Also prove live native land next to both bank sides.
      const dry = new Set<string>();
      let peak = 0;
      for (const [i, p] of run.cells.entries()) {
        const a = run.cells[i - 1];
        if (!a) continue;
        const level = (field.sample(...p).y + field.sample(...a).y) / 2;
        expect(at([(a[0] + p[0]) / 2, (a[1] + p[1]) / 2], level).kind).toBe("Miss");
        for (const sign of [-1, 1]) {
          const q: Cell = [p[0] + sign * (p[1] - a[1]), p[1] - sign * (p[0] - a[0])];
          const t = field.sample(...q);
          if (t.water) continue;
          const hit = at(q, t.y);
          expect(hit.kind).toBe("Hit");
          if (hit.kind === "Hit") {
            const raw = bankFaces(q, plan.cellSize, received);
            expect(raw.length).toBeGreaterThan(0);
            for (const h of raw) expect(Math.abs(h.y - t.y)).toBeLessThan(0.00001);
            // At a shared page cut either incident face can legally own a
            // tied ray. A neighbouring owner without an actual face cannot.
            expect(raw.map((h) => h.owner)).toContain(hit.owner);
            const delta = Math.abs(hit.position[1] - t.y);
            peak = Math.max(peak, delta);
            expect(delta, JSON.stringify({ i, p, q, raw, hit })).toBeLessThan(0.004);
            expect(hit.position[1]).toBeGreaterThan(level);
          }
          dry.add(q.join(":"));
        }
      }
      expect(peak).toBeLessThan(0.004);
      const signed = blocks.reduce((s, b) => s + b.solids.length, 0);
      expect(affected).toBeGreaterThan(1);
      expect(bankCount).toBeGreaterThanOrEqual(affected);
      expect(blocks).toHaveLength(25);
      expect(signed).toBeLessThanOrEqual(25 * 5);
      expect(blocks.every((b) => b.solids.length <= 5 && b.bytes <= 1572864)).toBe(true);
      expect(dry.size).toBeGreaterThan(4);
    } finally {
      rig.dispose();
      for (const b of blocks) b.dispose();
      base.dispose();
      const physics = scene.getPhysicsEngine();
      expect(physics instanceof PhysicsEngine && physics.getBodies()).toHaveLength(0);
    }
  } finally {
    life.abort();
    scene.dispose();
    engine.dispose();
  }
}

it.each([false, true])(
  "admits all indexed wet half-spans through a real signed native window; rejects false lips (transpose %s)",
  async (transpose) => measure(transpose),
  30000,
);
it.each(blindSprings)(
  "compares native and indexed support on two fresh signed banks ($seed)",
  async (frame) => measure(frame.transpose, frame),
  30000,
);
