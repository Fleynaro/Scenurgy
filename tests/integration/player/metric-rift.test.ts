import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { assert, expect, it, vi } from "vitest";
import { canonicalJson, type Vec3 } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { WorldJournal } from "@scenurgy/world";
import {
  readGenerationPreset,
  exportGenerationPreset,
} from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  loadMetricRift,
  metricRiftCatalog,
} from "../../../apps/client/composition/site/metric-rift.edition";
import { rockLedgeCatalog } from "../../../apps/client/composition/site/rock-ledge.edition";
import {
  resolvePlayerCatalog,
  authoringTools,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { enableNativePhysics } from "../../../apps/client/physics/native-scene";
import {
  enterSiteGround,
  installSiteGround,
  siteWalker,
} from "../../../apps/client/rendering/site/native-ground";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { continueSaved } from "../spatial/signed-companion-continue";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { writeRiftSection } from "./rift-section";
import { flightEnvironment, projection } from "./site-flight-observer";
import input from "../../../apps/client/player/examples/metric-rift.json?raw";
import ledge from "../../../apps/client/player/examples/rock-ledge.json?raw";

const signal = new AbortController().signal;

/** The request can be edited independently of the installation proof. The
 * requester does not supply aperture coefficients, a pose, or any geometry.
 * @returns A real saved fork, not the warm writer or the editable draft. */
async function publish() {
  const preset = readGenerationPreset(input);
  expect(preset.lock).toBe(metricRiftCatalog);
  const { request, capability } = await rebindPlayerPreset(input);
  const suffix = request.identity.world.slice("player:world-".length);
  const recipient = await resolvePlayerCatalog(preset.lock, request);
  expect(recipient.capability).toBe(capability);
  expect(authoringTools(capability)).toBeUndefined();
  const { metadata, authority } = await capability.admission(request);
  expect(metadata.packPin("rift")?.version).toMatch(
    /^1\.3\.0-4500\.205\.either\.4850\.38-[a-f0-9]{64}$/u,
  );
  const reviewed = await capability.review(request, request.command);
  const fields = await capability.editFields?.recover(reviewed);
  assert(fields);
  const sketch = JSON.parse(fields.get("sketch") ?? "null") as SiteSketch;
  const restored = await capability.author(preset.seed, suffix, fields);
  expect(JSON.parse(await exportGenerationPreset(restored.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );
  const edit = new Map(fields),
    style = { ...sketch.style, hue: sketch.style.hue + 11 };
  edit.set("sketch", canonicalJson({ ...sketch, style }));
  const changed = await capability.author(preset.seed, suffix, edit);
  const expected = JSON.parse(input) as {
    intent: { constraints: { op: string; args: unknown[] }[] };
  };
  const palette = expected.intent.constraints.find((r) => r.op === "site:palette");
  assert(palette);
  palette.args[2] = style.hue;
  expect(JSON.parse(await exportGenerationPreset(changed.command, metadata, authority))).toEqual(
    expected,
  );
  expect((await capability.author(preset.seed, suffix, fields)).hash).toBe(restored.hash);

  const world = new WorldJournal(recipient.genesis),
    host = await installedWorldGeneration();
  const result = await host.handle(world, reviewed.command, signal);
  expect(result).toMatchObject({
    kind: "Committed",
    outcome: { hash: reviewed.hash, revision: 1 },
  });
  const saved = await continueSaved(world.captureRootCheckpoint());
  expect(saved.capability).toBe(capability);
  const cold = saved.journal;
  expect(cold.head().parent?.revision).toBe(1);
  const kit = await loadMetricRift();
  expect(kit).not.toBe(await siteForLock(metricRiftCatalog));
  expect(kit.metadata.lock).toBe(cold.head().catalog);
  return cold;
}

it("does not confer the new terrain authority on Standard or the raised receiver", async () => {
  const { request, capability } = await rebindPlayerPreset(input);
  const old = await rebindPlayerPreset(ledge);
  const { metadata } = await old.capability.admission(old.request);
  expect(metadata.lock).toBe(rockLedgeCatalog);
  expect(metadata.packPin("hollow")?.version).toMatch(/^1\.2\.0-8-/u);
  await expect(old.capability.review(request, request.command)).rejects.toThrow();
  await expect(capability.review(old.request, old.request.command)).rejects.toThrow();
  expect((await bundledSite()).metadata.lock).not.toBe(metricRiftCatalog);
  await expect(site.review(request, request.command)).rejects.toThrow();
  await expect(
    rebindPlayerPreset(input.replace(metricRiftCatalog, "0" + metricRiftCatalog.slice(1))),
  ).rejects.toThrow();
}, 30000);

type Display = Awaited<ReturnType<typeof projection>>;
/** Collect actual supported poses as the real observer changes origin. The
 * keys are held only in the test. Neither an origin nor a target position
 * is passed to the controller. Cross a page, then circle below the approach.
 * @param display - The cold packet, original survey and real window host.
 * @returns Only the continuous, outbound road-to-gallery walk in metres. */
async function visit(display: Display) {
  const { scene, plan, original, extension, status, kit, request } = display;
  scene.useRightHandedSystem = true;
  assert(await enableNativePhysics(scene, () => !scene.isDisposed));
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  assert(field.kind === "Planned");
  expect(field.ports.map((p) => p.id).sort()).toEqual(["river:0:0", "river:0:1", "road:0:6:-1:0"]);
  expect(plan.placed.find((i) => i.id === "deep")).toMatchObject({
    form: "rift:Sink",
    turn: 3,
    at: [4, 6],
  });
  expect(plan.placed.find((i) => i.id === "home")).toMatchObject({ form: "house", at: [15, 5] });
  const heights = plan.tiles.map((t) => t.y);
  expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(20);
  expect(plan.tiles[9 + 4 * plan.size]?.y).toBe(0.87 * 31.2);
  const surfaces = await readSiteSurfaces(original, plan, signal);
  assert(surfaces);
  const ground = await installSiteGround(scene, plan, surfaces, signal);
  assert(ground);
  try {
    const first = enterSiteGround(plan, ground);
    assert(first);
    expect(first.yaw).toBeCloseTo(0, 7);
    const walk = extension.walk(ground, first.yaw, 0);
    assert(walk);
    try {
      const ready = async () => {
        const start = performance.now();
        while (["preparing", "waiting"].includes(walk.stage()) && performance.now() - start < 26000)
          await new Promise((r) => setTimeout(r, 3));
        if (!["walking", "ready"].includes(walk.stage()))
          throw Error([walk.stage(), walk.reason()].join(":"));
      };
      await ready();
      expect(walk.stage()).toBe("ready");
      expect(walk.depart()).toBe(true);
      expect(status.dataset).toMatchObject({
        frontierJoined: "3",
        frontierBlocks: "25",
        frontierActive: "true",
      });
      expect(Number(status.dataset.frontierWater)).toBeGreaterThan(0);
      expect(Number(status.dataset.frontierRoads)).toBeGreaterThan(0);
      const read = () => {
        const v = walk.sample();
        assert(v);
        return v.logical;
      };
      const start = read();
      expect(start.support).toBe("survey:land");
      expect(
        Math.hypot(...start.centre.map((n, i) => n - Number(first.pose.centre[i]))),
      ).toBeLessThan(0.003);
      const path: Vec3[] = [start.centre],
        supports = [start.support];
      let total = 0,
        waits = 0;
      /** Hold one cardinal key. Loading does not count as motion, and neither
       * an exit check nor a rebase can provide a free step across a seam.
       * @param dx - Eastward axis at initial yaw, in {-1, 0, 1}.
       * @param dz - Southward axis, likewise; exactly one axis is nonzero.
       * @param ticks - Successful fixed steps, excluding coverage waits.
       * @param plot - Record unwrapped outbound positions only.
       * @returns The latest supported pose, never a requested coordinate. */
      const hold = async (dx: number, dz: number, ticks: number, plot = false) => {
        for (let i = 0; i < ticks; ) {
          const [x, y, z] = read().centre;
          const result = walk.advance([dx, dz]);
          if (
            result?.kind === "Incomplete" &&
            result.reason === "coverage" &&
            walk.stage() === "waiting"
          ) {
            if (++waits > 32) throw Error("Unbounded handoff");
            await ready();
            const [a, b, c] = read().centre;
            expect(Math.hypot(x - a, y - b, z - c)).toBeLessThan(0.003);
            continue;
          }
          if (result?.kind !== "Moved")
            throw Error(JSON.stringify({ total, result, pose: read() }));
          const here = read(),
            [a, b, c] = here.centre,
            ds = siteWalker.stepMetres;
          if (Math.hypot(a - x - ds * dx, c - z - ds * dz) > 0.0001 || Math.abs(b - y) > 0.055)
            throw Error(JSON.stringify({ total, x, y, z, here }));
          if (here.support !== supports.at(-1)) supports.push(here.support);
          if (plot) path.push(here.centre);
          i++;
          total++;
        }
        return read();
      };
      const outside = await hold(-1, 0, 80);
      expect(outside.support).toBe("frontier:-1:0");
      expect(walk.leave()).toBe(false);
      expect(read()).toEqual(outside);
      await hold(1, 0, 80);

      // W to the first bend, D, S, A. The final X/Z coincide with an earlier
      // station. Distinct optical parts within the same solid matter here.
      const upper = await hold(1, 0, 436, true);
      await hold(1, 0, 86, true);
      await hold(0, 1, 86, true);
      await hold(-1, 0, 86, true);
      const lower = await hold(0, -1, 86, true);
      for (const [row, pose] of [
        [0, upper],
        [3, lower],
      ] as const) {
        expect(pose.support).toBe("site:deep");
        for (const [dy, part] of [
          [-1, "floor"],
          [1, "vault"],
        ] as const)
          expect(surfaces.inspect(pose.centre, [0, dy, 0], 5)).toMatchObject({
            owner: "deep",
            part: "descent:" + String(row) + ":" + part,
          });
      }
      const [hx, hy, hz] = upper.centre,
        [lx, ly, lz] = lower.centre;
      expect(Math.hypot(hx - lx, hz - lz)).toBeLessThan(0.001);
      expect(Math.abs(hy - ly - 4.5)).toBeLessThan(0.009);
      expect(surfaces.inspect(lower.centre, [0, 0, -1], 4)).toMatchObject({
        owner: "deep",
        part: "descent:3:endwall",
      });

      await hold(0, 1, 86);
      await hold(1, 0, 86);
      await hold(0, -1, 86);
      const back = await hold(-1, 0, 514);
      expect(supports).toEqual([
        "survey:land",
        "frontier:-1:0",
        "survey:land",
        "site:deep",
        "survey:land",
      ]);
      expect(total).toBe(1712);
      expect(Number(status.dataset.frontierWindows)).toBeGreaterThan(1);
      // Return away from spawn. A stale suspended controller would preserve
      // the original pose and lose the last eight ticks of ordinary walking.
      expect(back.centre[0] - start.centre[0]).toBeCloseTo(8 * siteWalker.stepMetres, 4);
      expect(walk.leave()).toBe(true);
      const backHome = ground.controller.snapshot();
      assert(backHome);
      expect(backHome.centre[0]).toBeCloseTo(back.centre[0], 4);
      expect(backHome.centre[1]).toBeCloseTo(back.centre[1], 2);
      expect(backHome.centre[2]).toBeCloseTo(back.centre[2], 4);
      for (let i = 0; i < 8; i++) {
        ground.advance();
        const move = ground.controller.step(ground.current(), [-1, 0]);
        assert(move.kind === "Moved" && move.pose.support === "survey:land");
      }
      const end = ground.controller.snapshot();
      assert(end);
      expect(Math.hypot(...end.centre.map((n, i) => n - Number(start.centre[i])))).toBeLessThan(
        0.005,
      );
      return path;
    } finally {
      walk.dispose();
    }
  } finally {
    ground.dispose();
  }
}

it("edits, commits and cold-walks a signed approach and both overlapping dry galleries", async () => {
  const cold = await publish(),
    head = cold.head();
  await flightEnvironment();
  const t = new Telemetry("test.rift.player", false),
    worker = companionWorkerTransport(1, () => {});
  let trial: Display | undefined;
  try {
    trial = await projection(cold, t, worker);
    const path = await visit(trial);
    expect(path).toHaveLength(781);
    expect(worker.report().workers).toBe(1);
    expect(cold.head()).toBe(head);
    if (process.env.SCENURGY_WRITE_RIFT_SECTION === "1")
      await writeRiftSection(trial.original, path, "deep");
  } finally {
    trial?.dispose();
    worker.pool.dispose();
    vi.unstubAllGlobals();
  }
}, 90000);
