import { createHash } from "node:crypto";
import { assert, expect, it, vi } from "vitest";
import { Scene } from "@babylonjs/core/scene";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { buildSiteGeometry, type SiteGeometry, type Cell } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import {
  planSiteFrontier,
  buildFrontierBlock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { bendSettlementCatalog } from "../../../apps/client/composition/site/bend-settlement.edition";
import { residentRoomsCatalog } from "../../../apps/client/composition/site/resident-rooms.edition";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import input from "../../../apps/client/player/examples/upland-crossing.json?raw";
import { continueSaved } from "../spatial/signed-companion-continue";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { route, front, excursion, pavedFront } from "../settlement/site-footpath";
import { fingerprint } from "../settlement/wet-rim";
import { census } from "./nature-census";
import { flightEnvironment, projection, waitForFlight } from "./site-flight-observer";

const signal = new AbortController().signal;
type Active = Awaited<ReturnType<typeof projection>>;

/** One editable survey, issued twice through the real writer. The old
 * authority authors its own draft; it cannot simply accept the new bytes. */
async function publish() {
  const { capability, request } = await rebindPlayerPreset(input);
  expect(authoringTools(capability)).toBeUndefined();
  const accepted = await capability.review(request, request.command);
  const fields = await capability.editFields?.recover(accepted);
  assert(fields);
  const old = (await resolvePlayerCatalog(residentRoomsCatalog, request)).capability;
  for (const wrong of [site, old])
    await expect(wrong.review(request, request.command)).rejects.toThrow();
  const writer = await installedWorldGeneration();
  async function issue(player: typeof capability, nonce: string) {
    assert(fields);
    const draft = await player.author(accepted.seed, nonce, fields);
    const { metadata, authority } = await player.admission(draft);
    const journal = new WorldJournal(await player.genesis(draft));
    if (player === capability) {
      expect(metadata.lock).toBe(bendSettlementCatalog);
      expect(metadata.packPin("habitat")?.version).toMatch(/^1\.16\.0-/u);
      expect(JSON.parse(await exportGenerationPreset(draft.command, metadata, authority))).toEqual(
        JSON.parse(input),
      );
    } else expect(metadata.packPin("habitat")?.version).toMatch(/^1\.14\.0-/u);
    const result = await writer.handle(journal, draft.command, signal);
    assert(result.kind === "Committed", canonicalJson(result).slice(0, 320));
    const cold = await continueSaved(journal.captureRootCheckpoint());
    expect(cold.capability).toBe(player);
    expect(cold.journal.head().parent?.revision).toBe(1);
    return cold.journal;
  }
  const prior = await issue(old, "576885cc-4125-4b4e-8586-4eb03dffcdc3");
  const latest = await issue(capability, "1abf7365-7019-4247-8479-575c7131c4df");
  const kit = await siteForLock(residentRoomsCatalog);
  await expect(restoreSite(latest, undefined, kit)).rejects.toThrow("Unsupported site edition");
  return { latest, old: { kit, ...(await restoreSite(prior, undefined, kit)) } };
}
type Prior = Awaited<ReturnType<typeof publish>>["old"];

/** Near and far: compare every addressed indexed corner of the old survey
 * except the explicitly revised 1.15 mineral bodies. Index numbers alone
 * need not agree across changed mineral batches. */
function fixed(mesh: SiteGeometry) {
  const hash = createHash("sha256");
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (!p.owner && p.part.startsWith("outcrop:")) continue;
      hash
        .update(b.material)
        .update(p.owner ?? "")
        .update(p.part);
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const v = Number(b.indices[i]);
        hash
          .update(b.positions.subarray(v * 3, v * 3 + 3))
          .update(b.normals.subarray(v * 3, v * 3 + 3))
          .update(b.colors.subarray(v * 4, v * 4 + 4));
      }
    }
  return hash.digest("hex");
}

/** Walk on transferred room and shop aprons, not a generated list of
 * centres. Reconstruct the road from cold tile ownership, and require
 * the true deck beneath the same body on both traversals. */
async function walk({ plan, original }: Active) {
  const wing = plan.placed.find((p) => p.form === "rooms:Wing"),
    shop = plan.placed.find((p) => p.form === "built:Shop");
  assert(wing && shop);
  expect(shop.at).toEqual([6, 14]);
  expect(plan.placed.filter((p) => p.form === "built:Dwelling")).toHaveLength(2);
  expect(plan.placed.some((p) => p.form === "street-fixtures:WaitingSeats")).toBe(true);
  expect(plan.placed.find((p) => p.form === "furnish:SpindleChair")?.bay?.owner).toBe(wing.id);
  expect(plan.tiles.filter((t) => t.road)).toHaveLength(36);
  expect(plan.tiles.filter((t) => t.bridge)).toHaveLength(1);
  const planted = census(original, plan).stations.size;
  expect(planted).toBe(522);
  const surfaces = await readSiteSurfaces(original, plan, signal);
  assert(surfaces);
  const start = front(wing),
    path = [start, ...route(plan, start, front(shop))];
  const ticks = await excursion(plan, surfaces, signal, start, 0, ({ point, move, pose }) => {
    const leg = (stations: readonly Cell[]) => {
      let decks = 0;
      for (const p of stations) {
        move(point(p));
        if (!plan.tiles[p[0] + p[1] * plan.size]?.water) continue;
        expect(surfaces.inspect(pose().centre, [0, -1, 0], 1)?.part).toBe("bridge-deck");
        decks++;
      }
      expect(decks).toBe(1);
    };
    move(pavedFront(original, wing.id, "link.entry.approach"));
    leg(path);
    move(pavedFront(original, shop.id));
    leg([...path].reverse());
  });
  expect(ticks).toBeGreaterThan(1400);
  return { planted, ticks };
}

/** Recompare the same signed packet, not just a provider's height sample. */
function sheet(field: SiteFrontier) {
  const mesh = buildFrontierBlock(field, [1, -1]).geometry;
  assert(mesh);
  const water = mesh.batches.filter((b) => b.material === "water");
  assert(water.length);
  return fingerprint({ ...mesh, batches: water });
}

async function fly(live: Active, old: Prior, physics: readonly unknown[]) {
  const { request, plan, kit, extension, status } = live;
  expect(plan).toEqual(old.plan);
  for (const tier of ["near", "far"] as const) {
    const digest = (k: typeof kit) =>
      fixed(buildSiteGeometry(plan, tier, 0, plan.size, undefined, k.stock));
    expect(digest(kit)).toBe(digest(old.kit));
  }
  const field = planSiteFrontier(request, plan, kit.stock, kit),
    prior = planSiteFrontier(old.request, old.plan, old.kit.stock, old.kit);
  assert(field.kind === "Planned" && prior.kind === "Planned");
  expect(field.ports).toEqual(prior.ports);
  const wetDigest = sheet(prior);
  const inlet = field.ports.find((p) => p.kind === "river" && p.out[1] === -1);
  assert(inlet && inlet.y > 7);
  const metres = (v: number) => (v + 0.5 - plan.size / 2) * plan.cellSize;
  const range = extension.expand({
    position: [metres(inlet.at[0]), 40, metres(1)],
    yaw: Math.PI,
    pitch: -0.38,
  });
  try {
    await waitForFlight(range, status);
    expect(status.dataset).toMatchObject({ frontierBlocks: "25", collisionReady: "true" });
    expect(Number(status.dataset.frontierWater)).toBeGreaterThan(0);
    // Verify the uploaded Worker batch itself: a local height comparison
    // alone would miss a retained reader or renderer selecting another kit.
    const batches = [...live.batches]
      .filter(([m]) => m.name === "region:1:-1:water")
      .map(([m, b]) => {
        assert(
          m.isEnabled() &&
            m.getIndices() === b.indices &&
            m.getVerticesData("position") === b.positions,
        );
        return b;
      });
    assert(batches.length);
    expect(fingerprint({ ...live.original, batches })).toBe(wetDigest);
    const scene = physics.at(-1);
    assert(scene instanceof Scene);
    const engine = scene.getPhysicsEngine();
    assert(engine instanceof PhysicsEngine);
    const [dx, dz] = extension.origin;
    const q: Cell = [10, -6],
      after = field.sample(...q),
      before = prior.sample(...q);
    assert(!after.water && !before.water);
    const ray = ([x, z]: Cell, h: number) =>
      engine.raycast(
        new Vector3(metres(x) - dx, h + 0.04, metres(z) - dz),
        new Vector3(metres(x) - dx, h - 0.04, metres(z) - dz),
      );
    const hit = ray(q, after.y);
    assert(hit.hasHit);
    expect(Math.abs(hit.hitPointWorld.y - after.y)).toBeLessThan(0.004);
    expect(ray(q, before.y).hasHit).toBe(false);
    const wet = (
      [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ] as const
    )
      .map(([x, z]): Cell => [q[0] + x, q[1] + z])
      .find((p) => field.sample(...p).water);
    assert(wet);
    const water = field.sample(...wet);
    expect(water).toEqual(prior.sample(...wet));
    expect(ray(wet, water.y).hasHit).toBe(false);
    expect(after.y - water.y).toBeCloseTo(0.07, 8);
    expect(after.y - before.y).toBeGreaterThan(0.4);
    return { rise: after.y - before.y, wet, head: inlet.y };
  } finally {
    range.close();
  }
}

it("walks a recovered upland crossing and verifies its upstream bank on the real Worker and Havok", async () => {
  const { latest, old } = await publish();
  const head = latest.head();
  const stream = companionWorkerTransport(1, () => {});
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  let active: Active | undefined;
  try {
    await flightEnvironment();
    active = await projection(latest, new Telemetry("test.bend", false), stream);
    const ground = await walk(active);
    physics.mockClear();
    const bank = await fly(active, old, physics.mock.contexts);
    const report = stream.report();
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") console.info({ ground, bank, report });
    expect(report.workers).toBe(1);
    expect(report.jobs["frontier"]).toBe(1);
    expect(report.jobs["frontier.read"]).toBe(24);
    expect(report.jobs["geometry"]).toBeGreaterThan(0);
    expect(latest.head()).toBe(head);
  } finally {
    active?.dispose();
    stream.pool.dispose();
    physics.mockRestore();
    vi.unstubAllGlobals();
  }
}, 60_000);
