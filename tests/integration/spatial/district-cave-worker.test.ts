import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  bundledSite,
  districtCaveSite,
  routeSite,
  layeredSite,
  retainedSites,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { materializeSite, planSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";

const lock = "102ca9cb56d6be831319f65a68fcdee704fd0f2d0ff7fd28f2bc9f07f2d2c9bf";
const bad = lock.slice(0, -1) + "e";
const signal = new AbortController().signal;

it("addresses only the exact optional district worker edition", async () => {
  const [resolved, kit, basic, layered, bundled, retired] = await Promise.all([
    siteForLock(lock),
    districtCaveSite(),
    routeSite(),
    layeredSite(),
    bundledSite(),
    retainedSites(),
  ]);
  expect(resolved).toBe(kit);
  expect(kit.metadata.lock).toBe(lock);
  expect([basic, layered, bundled, ...retired].every((k) => k.metadata.lock !== lock)).toBe(true);
  expect(await siteForLock(basic.metadata.lock)).toBe(basic);
  expect(await siteForLock(layered.metadata.lock)).toBe(layered);
  expect(await siteForLock(bundled.metadata.lock)).toBe(bundled);
  await expect(siteForLock(bad)).rejects.toThrow("Unlinked site packet edition");
});

it.each([
  { seed: 63612919, pitch: 5.875, rotate: false },
  { seed: 290180021, pitch: 6.375, rotate: true },
] as const)(
  "commits through a real uninjected worker and re-reads both stock owners cold: $seed",
  async ({ seed, pitch, rotate }) => {
    const kit = await districtCaveSite();
    const root = {
      world: parseDurableId("town:paired-survey", ""),
      timeline: parseDurableId("branch:old-slate", ""),
      seed: parseWorldSeed(seed),
      catalog: lock,
      writerEpoch: 1,
      revision: 0,
      nextSequence: 1,
    };
    const size = 23;
    const turn = (x: number, z: number): Cell => (rotate ? [size - z, x] : [x, z]);
    const region = (id: string, x: number, z: number, u: number, v: number) => ({
      id,
      vertices: [turn(x, z), turn(u, z), turn(u, v), turn(x, v)],
    });
    const sketch: SiteSketch = {
      size,
      cellSize: pitch,
      relief: 0.5,
      vegetation: 0.23,
      rivers: 0,
      lakes: 0,
      style: { hue: 44, period: 0.36, richness: 0.41 },
      samples: [],
      zones: [region("square", 1, 2, 10, 12), region("stone", 13, 10, 21, 21)],
      items: [
        { id: "merchant", form: "built:Retail", zones: ["square"] },
        { id: "excavation", form: "hollow:Subterranean", zones: ["stone"] },
      ],
      links: [],
    };
    const draft = siteDraft(root, sketch);
    const journal = new WorldJournal(root);
    const telemetry = new Telemetry("test.district.cave.worker", false);
    const span = telemetry.start("test.joint.cold");
    const trace = telemetry.inject(span);
    const first = transport(telemetry); // No injected installation.
    const cold = transport(telemetry);
    let ok = false;
    try {
      const host = await siteGeneration(
        journal,
        (r, stop, observation) =>
          planSite(first.pool, r, telemetry, trace, stop, observation, lock),
        { installation: kit },
      );
      const result = await host.handle(canonicalJson(draft), signal);
      if (result.kind !== "Committed") throw Error(canonicalJson(result));
      const checkpoint = journal.captureRootCheckpoint();
      const restored = WorldJournal.recover(root, structuredClone(checkpoint));
      const { request, plan } = await restoreSite(restored, undefined, kit);
      const assigned = new Map(plan.placed.map((item) => [item.id, item.form]));
      expect(assigned.get("merchant")).toBe("built:Shop");
      expect(assigned.get("excavation")).toBe("hollow:Cavern");
      const shown = await materializeSite(
        cold.pool,
        request,
        plan,
        telemetry,
        trace,
        signal,
        "near",
        lock,
      );
      const physical = await readSiteSurfaces(shown, plan, signal);
      for (const owner of ["merchant", "excavation"]) {
        expect(
          shown.batches.some((b) => b.parts.some((p) => p.owner === owner && p.faceCount > 0)),
        ).toBe(true);
        expect(physical?.contacts.some((p) => p.owner === owner && p.indices.length > 0)).toBe(
          true,
        );
      }
      expect(first.detached() && cold.detached()).toBe(true);
      expect(first.sent.length).toBeGreaterThan(0);
      expect(cold.packets.some((n) => n > 0)).toBe(true);
      await expect(
        materializeSite(cold.pool, request, plan, telemetry, trace, signal, "near", bad),
      ).rejects.toThrow();
      expect(restored.captureRootCheckpoint()).toEqual(checkpoint);
      ok = true;
    } finally {
      first.pool.dispose();
      cold.pool.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
    }
  },
);
