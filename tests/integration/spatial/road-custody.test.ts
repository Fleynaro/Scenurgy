import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { expect, it, onTestFinished, vi } from "vitest";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { PhysicsBody } from "@babylonjs/core/Physics/v2/physicsBody";
import type { Cell, SiteBatch, SiteMaterial } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import { geometryBytes } from "../../../apps/client/compute/site/packet";
import { upload } from "../../../apps/client/rendering/site/batch-upload";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { prepareRoadCustody } from "../../../apps/client/rendering/site/transport/custody";
import type { RoadDisplayHost } from "../../../apps/client/rendering/site/transport/display";
import { sheetBytes } from "../../../apps/client/rendering/site/transport/streams";
import { native } from "../physics/static-contact-scene";
import { id, read } from "./frontier-road-source";
import { withPairedScene } from "./road-frame-pages";
import { roadHost } from "./road-stage-fixture";

const cases = [
  { seed: 83519907, yaw: 0, alternate: true, axial: [-1, 0], failure: "quarantine" },
  { seed: 318602709, yaw: 3, alternate: false, axial: [0, 1], failure: "withdrawal" },
] as const;
const slots: readonly SiteMaterial[] = [
  "earth",
  "stone",
  "roof",
  "metal",
  "wood",
  "glass",
  "water",
  "cloth",
  "leaf",
  "light",
];
const sum = (values: readonly number[]) => values.reduce((n, v) => n + v, 0);
type Source = Awaited<ReturnType<typeof roadHost>>;
type Custody = Awaited<ReturnType<typeof prepareRoadCustody>>;

/** @param group - Preexisting recovery, outside the two-window ledger.
 * @returns Actual four retained typed streams and issued SDK payload sizes.
 * Spend the four metered test-only copies only AFTER the last assertion;
 * no active lease or replay decision depends on these observations. */
function borrowed({ source, stock }: Source["group"]) {
  const sheets = [source.owner, source.landId].flatMap((key) =>
    (["ground", "path"] as const).map((part) => {
      const row = source.surface(key, part);
      return row.kind === "Surface" ? sheetBytes(row) : row.reason;
    }),
  );
  const raw = sum(
    stock.map(
      ({ geometry: g, collision: c }) =>
        g.positions.byteLength +
        g.normals.byteLength +
        g.indices.byteLength +
        c.positions.byteLength +
        c.indices.byteLength,
    ),
  );
  return { sheets, raw };
}

/** @param source - Independently cold restored journal.
 * @param paid - Two hidden demands. @param neighbor - Incoming leases.
 * @param wire - Measured transferred reply buffers from successful requests.
 * @param hidden - Actual Babylon uploads in the prior optical basis.
 * Rebuild the native input cost from indexed solids and private stock,
 * not paid-page totals or estimates of triangle density. */
async function checkCosts(
  source: Source,
  paid: Custody,
  neighbor: Custody["prior"],
  wire: number,
  hidden: readonly Mesh[],
) {
  const {
    anchor: { field, cell },
    group,
    plan,
    owner,
    original,
  } = source;
  const { prior } = paid;
  expect(prior.units).toHaveLength(25);
  expect(neighbor.units).toHaveLength(25);
  const previous = new Set(prior.units.map((u) => u.cost));
  const newUnits = neighbor.units.filter((u) => !previous.has(u.cost));
  expect(newUnits).toHaveLength(5);
  const union = [...prior.units, ...newUnits];
  expect(new Set(union.map((u) => u.cell?.join(":"))).size).toBe(30);
  const { signed, retained, residentBytes, units, leases, chargedBytes, transportLimit } =
    paid.stats();
  expect(transportLimit).toBe(source.worker.pool.byteLimit);
  expect([units, leases]).toEqual([30, 2]);
  expect(signed.transfer).toBe(wire);
  expect(residentBytes).toBe(chargedBytes);
  expect(signed.bytes).toBe(sum(union.map((u) => u.cost.bytes)));
  expect(signed.bytes).toBe(residentBytes);
  expect(signed.bytes).toBe(signed.optics + signed.native + signed.headers + signed.reference);
  expect(retained.bytes).toBe(
    retained.native + retained.optics + retained.headers + retained.reference,
  );
  expect(retained.bytes).toBeLessThanOrEqual(5 * 1024 * 1024);
  expect(retained.reference).toBe(geometryBytes(original.batches));
  const origin = frontierOrigin(plan, cell);
  let contact = sum(
    group.stock.map(({ collision: c }) => c.positions.byteLength + c.indices.byteLength),
  );
  const stock = sum(
    group.stock.map(
      ({ geometry: g }) => g.positions.byteLength + g.indices.byteLength + g.normals.byteLength,
    ),
  );
  let refs = stock;
  for (const unit of union) {
    const at = unit.cell;
    if (!at) throw Error("Missing signed address");
    expect(unit.cost.bytes).toBeLessThanOrEqual(3 * 1024 * 1024);
    const block = buildFrontierBlock(field, at);
    if (!block.geometry) {
      expect(unit.cost.native).toBe(0);
      continue;
    }
    const geo = block.geometry;
    refs += geometryBytes(geo.batches);
    const surfaces = await readSiteSurfaces(
      geo,
      { size: frontierSide, cellSize: plan.cellSize, placed: [] },
      owner.signal,
    );
    if (!surfaces) throw Error("Missing physical oracle");
    contact += sum(surfaces.contacts.map((s) => s.positions.byteLength + s.indices.byteLength));
    const [x, z] = frontierOrigin(plan, at);
    const draws = hidden.filter((m) => m.position.equalsToFloats(x - origin[0], 0, z - origin[1]));
    for (const b of geo.batches)
      expect(
        draws.some((m) => {
          const p = m.getVerticesData("position");
          const idx = m.getIndices();
          return (
            p &&
            p.length === b.positions.length &&
            idx &&
            idx.length === b.indices.length &&
            b.positions.every((v, i) => Object.is(v, p[i])) &&
            b.indices.every((v, i) => v === idx[i])
          );
        }),
      ).toBe(true);
  }
  expect(signed.native).toBe(2 * contact);
  expect(signed.reference).toBe(refs);
}

it.each(cases)(
  "holds one fixed-basis charged road pair without admission: $failure yaw $yaw",
  async (sample) => {
    const source = await roadHost(sample, true);
    const { anchor, original, kit, plan, journal, head, worker } = source;
    const { cell } = anchor;
    const next: Cell = [cell[0] + sample.axial[0], cell[1] + sample.axial[1]];
    try {
      const old = await read(journal, sample, 0.125, kit);
      await native((scene) =>
        withPairedScene(source, scene, async (regional, local, physics, finite) => {
          const plugin = physics.getPhysicsPlugin();
          const finishes = new Map(
            slots.map((slot) => [slot, new PBRMaterial(slot, scene)] as const),
          );
          const batches = new Map<Mesh, SiteBatch>();
          for (const b of original.batches) {
            const material = finishes.get(b.material);
            if (!material) throw Error("No material");
            const mesh = new Mesh(b.material, scene);
            upload(mesh, b, material);
            batches.set(mesh, b);
          }
          let alive = true;
          const host: RoadDisplayHost = {
            scene,
            native: regional,
            local,
            journal,
            plan,
            kit,
            stock: kit.stock,
            original,
            batches,
            finishes,
            pool: worker.pool,
            catalog: head.catalog,
            request: source.request,
            telemetry: source.log,
            trace: source.trace,
            current: () => alive,
          };
          const start = local.controller.snapshot();
          if (!start) throw Error("Missing survey walker");
          const [x, , z] = old.at(0, 0.125, 0);
          const out = old.mouth.out,
            [dx, dz] = out;
          const origin = frontierOrigin(plan, cell);
          const travel =
            ((x + origin[0] - start.centre[0]) * dx + (z + origin[1] - start.centre[2]) * dz) /
            siteWalker.stepMetres;
          for (let i = 0; i < Math.round(travel) - 60; i++) {
            local.advance();
            expect(local.controller.step(local.current(), out).kind).toBe("Moved");
          }
          const priorPose = local.controller.snapshot();
          const stamp = local.current();
          const untouched = () => {
            expect(local.controller.snapshot()).toBe(priorPose);
            expect(local.current()).toMatchObject({
              tick: stamp.tick,
              epoch: stamp.epoch,
              covered: stamp.covered,
            });
            expect(
              scene.meshes.every((m) => m.isEnabled() === (m instanceof Mesh && batches.has(m))),
            ).toBe(true);
            expect(
              [...batches].every(([m, b]) => !m.isDisposed() && m.getIndices() === b.indices),
            ).toBe(true);
            expect(journal.head()).toBe(head);
          };
          const setup = new AbortController();
          const open = (at = next, view = host) =>
            prepareRoadCustody(view, anchor, at, setup.signal);
          const jobs = worker.sent.length;
          await expect(open([cell[0] + 1, cell[1] - 1])).rejects.toThrow();
          await expect(open(next, { ...host, plan: { ...plan } })).rejects.toThrow();
          await expect(
            open(next, { ...host, journal: journal.fork(id("foreign-custody")) }),
          ).rejects.toThrow();
          await expect(
            prepareRoadCustody(host, anchor, next, setup.signal, { retained: 100 }),
          ).rejects.toThrow();
          expect(worker.sent).toHaveLength(jobs);
          const calls = worker.packets.length;
          const paid = await open();
          try {
            const { prior } = paid;
            const first = worker.packets.slice(calls);
            expect(first).toHaveLength(25);
            expect(paid.stats()).toMatchObject({
              residentBytes: paid.stats().signed.bytes,
              retained: { native: 3 * finite },
              leases: 1,
              units: 25,
              providerCalls: 25,
            });
            expect(prior.current()).toBe(true);
            await expect(open()).rejects.toThrow();
            const resident = new Set(scene.meshes);
            const held = prior.review();
            if (!held) throw Error("Missing supported first trial");
            expect(held.pose.support).toBe(priorPose?.support);
            setup.abort();
            const bodies = [...physics.getBodies()];
            const initial = () => {
              untouched();
              expect(held.current()).toBe(true);
              expect(prior.current()).toBe(true);
              expect(bodies).toHaveLength(held.bodies);
              expect(physics.getBodies()).toHaveLength(bodies.length);
              expect(bodies.every((b, i) => physics.getBodies()[i] === b && !b.isDisposed)).toBe(
                true,
              );
            };
            initial();

            // Throw after an actual upload on the private new edge. None
            // of the first 25 holders may be moved, released or recooked.
            let struck = false;
            const descriptor: TypedPropertyDescriptor<Mesh["setIndices"]> | undefined =
              Object.getOwnPropertyDescriptor(Mesh.prototype, "setIndices");
            const set = descriptor?.value;
            if (!set) throw Error("Missing index setter");
            const stop = vi.spyOn(Mesh.prototype, "setIndices").mockImplementation(function (
              this: Mesh,
              ...args
            ) {
              const result = set.apply(this, args);
              if (
                !struck &&
                this.getScene() === scene &&
                !this.isEnabled() &&
                !resident.has(this)
              ) {
                struck = true;
                throw Error("Interrupted incoming draw");
              }
              return result;
            });
            try {
              await expect(paid.adjacent(new AbortController().signal)).rejects.toThrow();
            } finally {
              stop.mockRestore();
            }
            expect(struck).toBe(true);
            await vi.waitFor(() => {
              expect(paid.stats().running).toBe(0);
            });
            expect(paid.stats().units).toBe(25);
            expect(scene.meshes).toHaveLength(resident.size);
            expect(scene.meshes.every((m) => resident.has(m))).toBe(true);
            initial();
            const at = worker.packets.length;
            const get = new AbortController();
            const candidate = await paid.adjacent(get.signal);
            const additional = worker.packets.slice(at);
            expect(additional).toHaveLength(5);
            await expect(paid.adjacent(get.signal)).rejects.toThrow();
            initial();
            const hidden = scene.meshes.filter(
              (m): m is Mesh => m instanceof Mesh && !m.isEnabled(),
            );
            await checkCosts(source, paid, candidate, sum(first) + sum(additional), hidden);
            // The JSON reporter gets measured values, not golden payload
            // sizes. A new supplier can legitimately change every count.
            const charged = paid.stats();
            expect(candidate.review()).toBeUndefined();
            expect(held.discard()).toBe(true);
            const review = candidate.review();
            if (!review) throw Error("Missing adjacent custody");
            get.abort();
            expect(candidate.discard()).toBe(false);
            expect(review.current()).toBe(true);
            expect(review.pose.support).toBe(priorPose?.support);
            expect(review.origin).toEqual(frontierOrigin(plan, next));
            expect(review.bodies).toBeGreaterThan(0);
            const row = hidden.find((m) => !resident.has(m));
            const normal = row?.getVerticesData("normal");
            if (!normal?.length) throw Error("No new perimeter normal");
            const n = Number(normal[0]);
            normal[0] = n === 0.75 ? 0.25 : 0.75;
            expect(review.current()).toBe(false);
            expect(physics.getBodies()).toHaveLength(0);
            expect(candidate.current()).toBe(false);
            expect(prior.current()).toBe(true);
            normal[0] = n;
            expect(review.discard()).toBe(false);
            expect(candidate.discard()).toBe(true);
            expect(candidate.current()).toBe(false);
            expect(candidate.review()).toBeUndefined();
            expect(scene.meshes).toHaveLength(resident.size);
            expect(scene.meshes.every((m) => resident.has(m))).toBe(true);
            untouched();

            const last = prior.review();
            if (!last) throw Error("Stale prior proof");
            const late = worker.holdNext();
            const abort = new AbortController();
            const pending = paid.adjacent(abort.signal);
            const send = await Promise.race([
              late,
              pending.then(() => {
                throw Error("Unexpected completed demand");
              }),
            ]);
            expect(paid.stats().units).toBe(30);
            expect(paid.stats().running).toBe(1);
            abort.abort();
            send();
            await expect(pending).rejects.toThrow();
            await vi.waitFor(() => {
              expect(paid.stats().units).toBe(25);
            });
            expect(last.current()).toBe(true);
            expect(physics.getBodies()).toHaveLength(last.bodies);
            expect(prior.current()).toBe(true);
            expect(scene.meshes).toHaveLength(resident.size);
            expect(scene.meshes.every((m) => resident.has(m))).toBe(true);
            untouched();

            if (sample.failure === "quarantine") {
              let ghost: PhysicsBody | undefined;
              const remove = plugin.removeBody.bind(plugin);
              const lateRemoval = vi.spyOn(plugin, "removeBody").mockImplementation((body) => {
                if (!ghost && !physics.getBodies().length) {
                  ghost = body;
                  throw Error("Interrupted native removal");
                }
                remove(body);
              });
              try {
                expect(last.discard()).toBe(false);
                expect(physics.getBodies()).toHaveLength(0);
                expect(ghost?.isDisposed).toBe(false);
                expect(paid.stats().pendingTeardown).toBe(26);
                expect(prior.review()).toBeUndefined();
                expect(await paid.close()).toBe(false);
                expect(paid.stats().units).toBe(25);
                expect(scene.meshes).toHaveLength(resident.size);
                expect(scene.meshes.every((m) => resident.has(m))).toBe(true);
              } finally {
                lateRemoval.mockRestore();
                ghost?.dispose();
                regional.dispose();
              }
            } else {
              alive = false;
              expect(last.current()).toBe(false);
              expect(prior.current()).toBe(false);
              expect(physics.getBodies()).toHaveLength(0);
            }
            expect(await paid.close()).toBe(true);
            expect(paid.stats()).toMatchObject({
              units: 0,
              chargedBytes: 0,
              leases: 0,
              pendingTeardown: 0,
            });
            expect(scene.meshes).toHaveLength(batches.size);
            expect(worker.detached()).toBe(true);
            untouched();
            const sourceLease = borrowed(source.group);
            onTestFinished(({ task }) => {
              Object.assign(task.meta, { charged, sourceLease });
            });
          } finally {
            await paid.close();
          }
        }),
      );
    } finally {
      source.dispose();
    }
  },
  30000,
);
