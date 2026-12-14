import { surveyPigment } from "../settlement/survey-pigment";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { assert, expect, it, vi } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import {
  readGenerationPreset,
  exportGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { rootedHabitatCatalog } from "../../../apps/client/composition/site/rooted-habitat.edition";
import { thicketTrailCatalog } from "../../../apps/client/composition/site/thicket-trail.edition";
import {
  resolvePlayerCatalog,
  authoringTools,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { enableNativePhysics } from "../../../apps/client/physics/native-scene";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { continueSaved } from "../spatial/signed-companion-continue";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { projection as terrain } from "../settlement/slope-evidence";
import { pickSkirt } from "../settlement/shoulder-pick";
import {
  wantsWorldPreview,
  emitWorldPreview,
  encodeWorldPreviewPng,
} from "./world-preview-artifact";
import { obliquePreview } from "./oblique-preview";
import { census } from "./nature-census";
import { flightEnvironment, projection } from "./site-flight-observer";
import input from "../../../apps/client/player/examples/thicket-trail.json?raw";
import brook from "../../../apps/client/player/examples/highland-brook.json?raw";

const signal = new AbortController().signal;
const report = process.env.SCENURGY_REPORT_SETTLEMENT === "1";

/** Exercise the editable preset entry, not the survey harness. A sketch
 * can describe a field and path, but cannot name or grant a reader.
 * @returns A recovered child timeline selected by ordinary Continue. */
async function publish() {
  const preset = readGenerationPreset(input);
  expect(preset.lock).toBe(thicketTrailCatalog);
  const { request, capability } = await rebindPlayerPreset(input);
  const recipient = await resolvePlayerCatalog(preset.lock, request);
  expect(recipient.capability).toBe(capability);
  expect(authoringTools(capability)).toBeUndefined();
  const { metadata, authority } = await capability.admission(request);
  expect(metadata.packPin("habitat")?.version).toMatch(/^1\.18\.0-/u);
  const review = await capability.review(request, request.command);
  await expect(site.review(request, request.command)).rejects.toThrow();

  const fields = await capability.editFields?.recover(review);
  assert(fields);
  const sketch = JSON.parse(fields.get("sketch") ?? "null") as SiteSketch;
  const suffix = request.identity.world.slice("player:world-".length);
  const restored = await capability.author(preset.seed, suffix, fields);
  expect(JSON.parse(await exportGenerationPreset(restored.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );
  const edit = new Map(fields);
  edit.set("sketch", canonicalJson({ ...sketch, vegetation: 0.38 }));
  const revised = await capability.author(preset.seed, suffix, edit);
  const expected = JSON.parse(input) as {
    intent: { constraints: { op: string; args: unknown[] }[] };
  };
  const land = expected.intent.constraints.find((c) => c.op === "site:land");
  assert(land);
  land.args[1] = 0.38;
  expect(JSON.parse(await exportGenerationPreset(revised.command, metadata, authority))).toEqual(
    expected,
  );
  expect((await capability.author(preset.seed, suffix, fields)).hash).toBe(restored.hash);
  const world = new WorldJournal(recipient.genesis);
  const host = await installedWorldGeneration();
  const result = await host.handle(world, review.command, signal);
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1, hash: review.hash } });
  const cold = await continueSaved(world.captureRootCheckpoint());
  expect(cold.capability).toBe(capability);
  expect(cold.journal.head().parent?.revision).toBe(1);
  return cold.journal;
}

type Display = Awaited<ReturnType<typeof projection>>;
/** @param display - Cold page received in one Worker reply.
 * The leaf in the diagnostic section must still be pickable in the live
 * packet. Check its actual indexed tip against the independently read
 * earth. A successful load or a matching material alone is not enough. */
function visitShrub({ original, plan }: Display) {
  const plants = census(original, plan);
  expect(plants.stations.size).toBe(457);
  expect(plants.stations.get(7 + 6 * plan.size)).toBe("shrub");
  const blade = "plant:7:6:shrub:cane-2-leaf-0";
  pickSkirt(original, blade);
  const ground = terrain([{ mesh: original, offset: [0, 0] }], plan.cellSize);
  let tip = -Infinity,
    clearance = -Infinity,
    corners = 0;
  for (const batch of original.batches)
    for (const run of batch.parts) {
      if (run.part !== blade) continue;
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
        const k = Number(batch.indices[i]) * 3;
        const point = ground(Number(batch.positions[k]), Number(batch.positions[k + 2]));
        assert(point?.part === "ground");
        const y = Number(batch.positions[k + 1]);
        expect(y - point.y).toBeGreaterThan(0.61);
        if (y > tip) {
          tip = y;
          clearance = y - point.y;
        }
        corners++;
      }
    }
  expect(corners).toBe(9);
  expect(clearance).toBeCloseTo(0.692919, 5);
  expect(surveyPigment(original)).toBe(
    "2fd0385d6e5137b37636b8b696ea13154e6c54ff9400a494e9e65e9f43b2e7c0:661501ddf9f000c68897cd7d905e609c6c0ada8aa2341fc9edc9574a96986277",
  );
}

/** @param display - Real working set reopened by the cold recipient.
 * The authored road remains inside the retained survey. Do not grant a
 * regional crossing, summon a bridge or reset the walker on a waypoint. */
async function walk(display: Display) {
  const { scene, plan, original } = display;
  const n = plan.size,
    pitch = plan.cellSize;
  expect(plan.placed).toHaveLength(0);
  expect(plan.lakes).toHaveLength(1);
  expect(plan.patches?.find((p) => p.id === "grove")?.cells).toHaveLength(35);
  expect(plan.patches?.find((p) => p.id === "spine")?.cells).toHaveLength(23);
  expect(plan.tiles.filter((t) => t.road)).toHaveLength(12);
  for (let j = 8; j <= 19; j++)
    expect(plan.tiles[j * n + 10]).toMatchObject({ road: true, water: false });
  const wet = plan.tiles[20 * n + 10];
  assert(wet?.water && !wet.road);
  visitShrub(display);
  scene.useRightHandedSystem = true;
  assert(await enableNativePhysics(scene, () => !scene.isDisposed));
  const surfaces = await readSiteSurfaces(original, plan, signal);
  assert(surfaces);
  const ground = await installSiteGround(scene, plan, surfaces, signal);
  assert(ground);
  try {
    const entry = enterSiteGround(plan, ground);
    assert(entry);
    const [x, y, z] = entry.pose.centre;
    expect([x, z]).toEqual([-3 * pitch, 0]);
    expect(entry.yaw).toBe(0);
    let ticks = 0,
      low = y,
      high = y;
    // The controller owns translation and vertical support. Only supply
    // strafe directions: with yaw zero A is -Z, D is +Z.
    const hold = (sign: -1 | 1, count: number) => {
      for (let k = 0; k < count; k++) {
        ground.advance();
        const result = ground.controller.step(ground.current(), [0, sign]);
        assert(result.kind === "Moved" && result.pose.support === "survey:land");
        low = Math.min(low, result.pose.centre[1]);
        high = Math.max(high, result.pose.centre[1]);
        ticks++;
      }
      const pose = ground.controller.snapshot();
      assert(pose);
      expect(pose.centre[0]).toBeCloseTo(x, 5);
      return pose.centre;
    };
    const north = Math.round((5 * pitch) / siteWalker.stepMetres),
      south = Math.round((6 * pitch) / siteWalker.stepMetres);
    const ridge = hold(-1, north);
    expect(ridge[2]).toBeCloseTo(-north * siteWalker.stepMetres, 5);
    const shore = hold(1, north + south);
    expect(shore[2]).toBeCloseTo(south * siteWalker.stepMetres, 5);
    const floor = surfaces.inspect(shore, [0, -1, 0], 2);
    const point = 7 * pitch;
    const water = surfaces.inspect([x, wet.y + 0.08, point], [0, -1, 0], 0.16);
    const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
    const probe = ray({
      ...ground.current(),
      from: [x, wet.y + 0.08, point],
      to: [x, wet.y - 0.08, point],
    });
    expect(floor).toMatchObject({ owner: null, part: "path" });
    expect(water).toMatchObject({ owner: null, part: "shallows" });
    expect(probe.kind).toBe("Miss");
    const end = hold(-1, south);
    expect(high - low).toBeCloseTo(4.52734, 4);
    if (report)
      console.info(
        "VISIT",
        JSON.stringify({
          floor,
          water,
          probe: probe.kind,
          wet: wet.y,
          ticks,
          low,
          high,
          entry: [x, y, z],
          ridge,
          shore,
          end,
        }),
      );
    expect(Math.hypot(end[0] - x, end[1] - y, end[2] - z)).toBeLessThan(0.005);
    expect(ticks).toBe(798);
  } finally {
    ground.dispose();
  }
}

it("keeps existing readers separate and rejects an unknown draft lock", async () => {
  const previous = await rebindPlayerPreset(brook);
  expect((await previous.capability.admission(previous.request)).metadata.lock).toBe(
    rootedHabitatCatalog,
  );
  expect((await siteForLock(rootedHabitatCatalog)).metadata.packPin("habitat")?.version).toMatch(
    /^1\.14\.0-/u,
  );
  expect((await bundledSite()).metadata.lock).not.toBe(thicketTrailCatalog);
  const broken = input.replace(thicketTrailCatalog, "0".repeat(64));
  await expect(rebindPlayerPreset(broken)).rejects.toThrow();
});

it("rebinds the trail and walks from the restored ridge to the lake and back", async () => {
  const journal = await publish(),
    head = journal.head();
  await flightEnvironment();
  const telemetry = new Telemetry("test.thicket.player", false),
    worker = companionWorkerTransport(1, () => {});
  let view: Display | undefined;
  try {
    view = await projection(journal, telemetry, worker);
    await walk(view);
    expect(journal.head()).toBe(head);
    const record = worker.report();
    if (report) console.info("RUN", JSON.stringify(record));
    expect(record.workers).toBe(1);
    expect(record.jobs["geometry"]).toBeGreaterThan(0);
    expect(record.jobs["plan"] ?? 0).toBe(0);
    // Reuse the exact measured packet after cold Continue and the
    // round-trip walk. Nothing is regenerated from the draft for cover art.
    if (wantsWorldPreview("thicket-trail")) {
      const { rgb, width, height, faces, empty } = obliquePreview([{ mesh: view.original }], {
        target: [-12.3, 1, 20.9],
        widthM: 41,
        azimuth: 63,
        elevation: 50,
        lightAzimuth: 0,
        lightElevation: 48,
      });
      expect(empty).toBe(0);
      expect(faces).toBe(58393);
      await emitWorldPreview({
        id: "thicket-trail",
        input,
        lock: head.catalog,
        seed: String(head.seed),
        bytes: encodeWorldPreviewPng(
          width,
          height,
          rgb,
          "CPU render | Thicket trail | restored near geometry | seed " + String(head.seed),
        ),
      });
    }
  } finally {
    view?.dispose();
    worker.pool.dispose();
    vi.unstubAllGlobals();
  }
}, 60000);
