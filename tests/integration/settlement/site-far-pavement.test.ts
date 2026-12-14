import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  siteRoot,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { frontierOrigin, frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { openFrontierReader } from "../../../apps/client/compute/site";
import { frontierPacketBytes } from "../../../apps/client/compute/site/packet";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
} from "../../../apps/client/rendering/site/frontier-contact";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { roadOutletCell } from "../../../apps/client/rendering/site/transport/origin";
import { openRoadSource } from "../../../apps/client/rendering/site/transport/source";
import {
  localPavementPoint,
  readPavementPort,
} from "../../../apps/client/rendering/site/transport/pavement-port";
import { transport } from "../assets/site-transport";
import { native } from "../physics/static-contact-scene";

const id = (name: string) => parseDurableId("test-far-pavement:" + name, "");
const key = ([x, z]: Cell) => [x, z].join(":");
const terrainOwner = (cell: Cell) => ["frontier", ...cell].join(":");

it("seals an owned dry 6,392 km pavement throat and recooks neither half during a neighboring-window rebase", async () => {
  const life = new AbortController(),
    signal = life.signal;
  const kit = await bundledSite();
  const root = {
    world: id("road"),
    timeline: id("main"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(38471),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const sketch: SiteSketch = {
    size: 24,
    cellSize: 6.25,
    relief: 0.65,
    vegetation: 0,
    lakes: 0,
    rivers: 0,
    samples: [],
    items: [],
    links: [],
    style: { hue: 74, richness: 0.63, period: 0.44 },
    // Two intentional authored lanes leave one station of separation. The
    // existing frontier field therefore extends them without lateral wandering.
    courses: [
      {
        id: "left",
        layer: "road",
        vertices: [
          [0, 7],
          [11, 7],
        ],
      },
      {
        id: "right",
        layer: "road",
        vertices: [
          [0, 9],
          [11, 9],
        ],
      },
    ],
  };
  const world = new WorldJournal(root);
  const coordinator = await installedWorldGeneration();
  const born = await coordinator.handle(world, canonicalJson(siteDraft(root, sketch)), signal);
  assert(born.kind === "Committed", JSON.stringify(born));
  const saved = world.captureRootCheckpoint();
  const [carrier] = world.read().byType(siteRoot, undefined, 2);
  assert(carrier);
  const { request, plan } = await restoreSite(world, undefined, kit);
  const checked = planSiteFrontier(request, plan, kit.stock, kit);
  assert(checked.kind === "Planned");
  const port = checked.ports.find(
    ({ kind, at, out }) => kind === "road" && at[1] === 7 && out[0] === -1,
  );
  assert(port);
  const twin = checked.ports.find(
    ({ kind, at, out }) => kind === "road" && at[1] === 9 && out[0] === -1,
  );
  assert(twin);
  expect(port.swing).toBe(0);
  const scope = {
    world: root.world,
    timeline: root.timeline,
    catalog: root.catalog,
    sourceRevision: 1,
    owner: carrier.id,
    cell: roadOutletCell(port),
    port: port.id,
  };
  const far = { upper: [-1_022_720, 7] as Cell, halfWidthMm: 1000 };
  const near = { ...far, upper: [-16, 7] as Cell };
  const telemetry = new Telemetry("test.far-pavement", false),
    span = telemetry.start("far.pavement");
  const stream = transport(telemetry),
    reopened = transport(telemetry);
  const binding = (via: ReturnType<typeof transport>) => ({
    pool: via.pool,
    telemetry,
    trace: telemetry.inject(span),
  });
  try {
    await expect(
      readPavementPort(world, kit, scope, { ...far, halfWidthMm: 1000.5 }, binding(stream), signal),
    ).resolves.toEqual({ kind: "Rejected", reason: "Scope" });
    const otherLane = { ...scope, port: twin.id, cell: roadOutletCell(twin) };
    await expect(openRoadSource(world, kit, otherLane, signal)).resolves.toMatchObject({
      kind: "Ready",
    });
    await expect(
      readPavementPort(world, kit, otherLane, far, binding(stream), signal),
    ).resolves.toEqual({ kind: "Rejected", reason: "Source" });
    await expect(
      readPavementPort(world, kit, { ...scope, cell: [-127_840, 0] }, far, binding(stream), signal),
    ).resolves.toEqual({ kind: "Rejected", reason: "Source" });
    expect(stream.packets).toEqual([]);

    const local = await readPavementPort(world, kit, scope, near, binding(stream), signal);
    const measured = await readPavementPort(world, kit, scope, far, binding(stream), signal);
    assert(
      local.kind === "Measured" && measured.kind === "Measured",
      JSON.stringify({
        local: local.kind === "Rejected" && local,
        measured: measured.kind === "Rejected" && measured,
      }),
    );
    const { receipt, field } = measured;
    const [low, high] = receipt.pages;
    const restored = WorldJournal.recover(root, structuredClone(saved));
    const replay = await readPavementPort(restored, kit, scope, far, binding(reopened), signal);
    assert(replay.kind === "Measured", JSON.stringify(replay));
    expect(replay.receipt).toEqual(receipt);
    expect(receipt.outlet).toBe(local.receipt.outlet);
    expect(receipt.sourceRecipe).toBe(local.receipt.sourceRecipe);
    expect(receipt.owner).toBe(carrier.id);
    expect(receipt.frame).toBe(siteFrame);
    expect(receipt.id).not.toBe(local.receipt.id);
    expect(receipt.worldMm).toEqual([-6_392_075_000, -28125]);
    expect(receipt.bytes).toBeLessThan(2 * 1_500_000);
    // The receiver independently maps a received page back to the exact
    // recipe. Merely changing one still-finite path vertex is not authorized.
    let changed = false;
    const tainted = transport(telemetry, undefined, (value) => {
      if (changed || typeof value !== "object" || value === null || !("value" in value)) return;
      const raw = value.value as { readonly geometry?: SiteGeometry } | undefined;
      for (const batch of raw?.geometry?.batches ?? []) {
        const range = batch.parts.find(({ part }) => part === "path");
        if (!range) continue;
        const y = Number(batch.indices[range.firstFace * 3]) * 3 + 1;
        batch.positions[y] = Number(batch.positions[y]) - 0.01;
        changed = true;
        break;
      }
    });
    try {
      await expect(
        readPavementPort(world, kit, scope, far, binding(tainted), signal),
      ).resolves.toEqual({ kind: "Rejected", reason: "Physical" });
      expect(changed).toBe(true);
    } finally {
      tainted.pool.dispose();
    }
    expect(localPavementPoint({ ...receipt }, low, 120, 0)).toBeUndefined();
    expect(localPavementPoint(receipt, [high[0] + 1, high[1]], 120, 0)).toBeUndefined();
    expect(localPavementPoint(receipt, low, 120.5, 0)).toBeUndefined();
    expect(localPavementPoint(receipt, low, 120, 1001)).toBeUndefined();

    // Early global Float32 narrowing destroys a deliberate 6 cm difference.
    // Both native frames must receive the distinct local positions instead.
    const absolute = receipt.worldMm[0] / 1000;
    expect(Math.fround(absolute + 0.5) - Math.fround(absolute)).toBe(0.5);
    expect(Math.fround(absolute + 0.12)).toBe(Math.fround(absolute + 0.18));
    const nominal = ([x, z]: Cell) => frontierOrigin(plan, [x, z]);
    const examined: (readonly [string, number, number])[][] = [];
    for (const arrival of [local, measured]) {
      // Independently query both actual page-local optical packets. A copied
      // construction declaration cannot substitute for the pavement part.
      for (const { cell, geometry } of arrival.pages) {
        const sign = key(cell) === key(arrival.receipt.pages[0]) ? -1 : 1;
        const [x, z] = nominal(cell);
        const surface = await readSiteSurfaces(
          geometry,
          { size: frontierSide, cellSize: plan.cellSize, placed: [] },
          signal,
        );
        assert(surface);
        for (const d of [120, 180])
          expect(
            surface.inspect(
              [
                (arrival.receipt.worldMm[0] - x * 1000 + sign * d) / 1000,
                arrival.receipt.topM + 0.03,
                (arrival.receipt.worldMm[1] - z * 1000) / 1000,
              ],
              [0, -1, 0],
              0.06,
            )?.part,
          ).toBe("path");
      }
    }

    const read = await openFrontierReader(
      stream.pool,
      request,
      field,
      telemetry,
      telemetry.inject(span),
      kit.metadata.lock,
    );
    await native(async (scene, physics) => {
      const cached = new Map<string, FrontierSolids>();
      const packets = new Map<string, SiteGeometry>(
        measured.pages.map(({ cell, geometry }) => [key(cell), geometry]),
      );
      const initial = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
      const base = await prepareFrontierSolids(scene, field, initial, signal);
      const savedHead = world.head();
      const contacts = frontierContacts(
        scene,
        field,
        base,
        () => world.head() === savedHead && !signal.aborted,
      );
      async function window(centre: Cell) {
        const blocks: FrontierSolids[] = [];
        for (let dz = -2; dz <= 2; dz++)
          for (let dx = -2; dx <= 2; dx++) {
            const cell: Cell = [centre[0] + dx, centre[1] + dz],
              address = key(cell);
            let lease = cached.get(address);
            if (!lease) {
              const geometry = packets.get(address) ?? (await read(cell, signal)).geometry;
              assert(geometry);
              lease = await prepareFrontierSolids(
                scene,
                field,
                geometry,
                signal,
                cell,
                undefined,
                1_500_000 - frontierPacketBytes(geometry),
              );
              cached.set(address, lease);
            }
            blocks.push(lease);
          }
        return blocks;
      }
      try {
        for (const centre of [low, high]) {
          expect(contacts.admit(centre, await window(centre)), contacts.rejection).toBe(true);
          const ready = contacts.ready;
          assert(ready);
          expect(ready.roads).toBeGreaterThan(20);
          expect(ready.premises).toBe(0);
          const domain = () => ready.ground.current();
          const ray = createSolidRayQuery(scene, domain, 0.2, siteWalker.endpointError);
          const pair = [
            localPavementPoint(receipt, centre, 120, 0),
            localPavementPoint(receipt, centre, 180, 0),
          ];
          assert(pair[0] && pair[1]);
          expect(pair[1][0] - pair[0][0]).toBeCloseTo(0.06, 12);
          const results: (readonly [string, number, number])[] = [];
          for (const d of [-180, -120, 120, 180])
            for (const j of [-600, 0, 600]) {
              const p = localPavementPoint(receipt, centre, d, j);
              assert(p);
              const hit = ray({
                ...domain(),
                from: [p[0], p[1] + 0.03, p[2]],
                to: [p[0], p[1] - 0.03, p[2]],
              });
              assert(hit.kind === "Hit", JSON.stringify(hit));
              expect(hit.owner).toBe(terrainOwner(d < 0 ? low : high));
              expect(Math.abs(hit.position[1] - receipt.topM)).toBeLessThan(0.004);
              expect(hit.normal[1]).toBeGreaterThan(0.9);
              const x = Math.round(hit.position[0] * 1000) + ready.origin[0] * 1000,
                z = Math.round(hit.position[2] * 1000) + ready.origin[1] * 1000;
              expect([x, z]).toEqual([receipt.worldMm[0] + d, receipt.worldMm[1] + j]);
              results.push([hit.owner, x, z]);
            }
          examined.push(results);
        }
        expect(cached.size).toBe(30);
        expect(examined[1]).toEqual(examined[0]);
        expect(physics.getBodies()).toHaveLength(25);
      } finally {
        contacts.dispose();
        for (const lease of cached.values()) lease.dispose();
        base.dispose();
      }
      expect(physics.getBodies()).toHaveLength(0);
    });
    expect(stream.packets.filter((n) => n > 0)).toHaveLength(32);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.log("signed far pavement", {
        worldMm: receipt.worldMm,
        receiptBytes: receipt.bytes,
        nativePages: 30,
        contacts: 24,
      });

    expect(reopened.packets.filter((n) => n > 0)).toHaveLength(2);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    expect(restored.captureRootCheckpoint()).toEqual(saved);
    life.abort();
    expect(localPavementPoint(receipt, low, 120, 0)).toBeUndefined();
  } finally {
    life.abort();
    stream.pool.dispose();
    reopened.pool.dispose();
    span.end();
  }
}, 35_000);
