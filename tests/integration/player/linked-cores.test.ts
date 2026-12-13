import { assert, expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import {
  planSiteFrontier,
  verifyFrontierStock,
  supportsFrontierArms,
  frontierSide,
} from "@scenurgy/settlement-pack/frontier";
import type { Cell } from "@scenurgy/settlement-pack";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { openFrontierReader, materializeSite } from "../../../apps/client/compute/site";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import {
  urbanLinkCatalog,
  urbanContactCatalog,
  urbanGapCatalog,
} from "../../../apps/client/composition/site/urban-seam.edition";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import east from "../../../apps/client/player/examples/linked-east.json?raw";
import west from "../../../apps/client/player/examples/linked-west.json?raw";
import turned from "../../../apps/client/player/examples/linked-turned.json?raw";
import { continueSaved } from "../spatial/signed-companion-continue";
import { transport } from "../assets/site-transport";

const signal = new AbortController().signal;

// These are ordinary portable Director data files. The original authoring
// World, worker installation and renderer cannot be supplied by a file.
it.each([
  { core: "east", bytes: east, lock: urbanLinkCatalog, seed: "34921" },
  { core: "west", bytes: west, lock: urbanLinkCatalog, seed: "34921" },
  { core: "east", bytes: turned, lock: urbanContactCatalog, seed: "729" },
])(
  "imports the $core urban core at $seed, re-exports both grants and continues through transferred pages",
  async ({ core, bytes, lock, seed }) => {
    const transposed = lock === urbanContactCatalog;
    const editor = await rebindPlayerPreset(bytes);
    expect(playerCapabilities).not.toContain(editor.capability);
    expect(authoringTools(editor.capability)).toBeUndefined();
    const reviewed = await editor.capability.review(editor.request, editor.request.command);
    const fields = await editor.capability.editFields?.recover(reviewed);
    assert(fields, "Full sketch including both land grants must survive review");
    const command = await editor.capability.author(
      reviewed.seed,
      "16736df3-72ab-4f5a-8e8d-c41c6d9d8b54",
      fields,
    );
    const { metadata, authority } = await editor.capability.admission(command);
    expect(metadata.lock).toBe(lock);
    const exported = await exportGenerationPreset(command.command, metadata, authority);
    expect(JSON.parse(exported)).toEqual(JSON.parse(bytes));
    const root = await editor.capability.genesis(command);
    expect(root.catalog).not.toBe((await bundledSite()).metadata.lock);
    const world = new WorldJournal(root);
    const host = await installedWorldGeneration();
    const result = await host.handle(world, command.command, signal);
    assert(result.kind === "Committed", canonicalJson(result));
    const saved = world.captureRootCheckpoint();
    const { capability, journal } = await continueSaved(saved);
    expect(capability).toBe(editor.capability);
    expect(journal.head().parent?.revision).toBe(1);
    expect(world.captureRootCheckpoint()).toEqual(saved);
    const kit = await siteForLock(journal.head().catalog);
    const { request, plan } = await restoreSite(journal, undefined, kit);
    expect(String(root.seed)).toBe(seed);
    expect(plan.seed).toBe(request.seed);
    expect(plan.districts).toHaveLength(transposed ? 22 : 18);
    expect(plan.placed.find((o) => o.id === "lookout")?.at).toEqual([6, 6]);
    expect(plan.placed.find((o) => o.id === "beacon")?.at).toEqual(transposed ? [5, 17] : [17, 5]);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    assert(field.kind === "Planned");
    const edges = plan.blockStreets?.map((r) => r.crossLink);
    expect(edges).toHaveLength(2);
    expect(edges?.[0]).toEqual(edges?.[1]?.slice().reverse());
    if (transposed) {
      // Recheck the stronger two-sided geometric obligation from actual
      // restored stock, not just the two strings in the portable file.
      const { inspectContinuity, slabAreas } = await import("../settlement/street-continuity");
      expect(edges?.[0]?.slice().sort((a, b) => a[1] - b[1])).toEqual([
        [-32, 4],
        [-32, 18],
      ]);
      const rows = plan.blockStreets?.map((street) =>
        inspectContinuity(field, 0, slabAreas, undefined, street),
      );
      assert(rows);
      expect(rows.reduce((n, r) => n + r.total, 0)).toBeCloseTo(356.78, 2);
      for (const r of rows) {
        expect(r.worst).toBeLessThanOrEqual(55);
        for (const side of [r.minus, r.plus])
          expect(side.all.occupied / r.whole).toBeGreaterThanOrEqual(0.25);
      }
    }
    const office = plan.districts?.find((z) => z.zone === core + "office");
    assert(office);
    expect(office.item.floors).toBe(12);
    expect(
      plan.districts?.filter((z) => !z.zone.startsWith(core)).every((z) => z.item.floors <= 3),
    ).toBe(true);

    // Only the in-process scheduling seam is local. Resolved stock, transfer,
    // content cache and source checks are those of the shipped cold reader.
    const telemetry = new Telemetry("city.linked-cores", false),
      span = telemetry.start("city.linked-cores.cold");
    const delivery = transport(telemetry);
    let ok = false;
    try {
      const read = await openFrontierReader(
        delivery.pool,
        request,
        field,
        telemetry,
        telemetry.inject(span),
        root.catalog,
      );
      const page: Cell = [
        Math.floor(office.item.at[0] / frontierSide),
        Math.floor(office.item.at[1] / frontierSide),
      ];
      // Read every connector page out of order. Signed column −32 is
      // the *first* column on page −4; never truncate a negative index.
      const connector: readonly Cell[] = transposed
        ? [
            [-4, 2],
            [-4, 0],
            [-4, 1],
          ]
        : [
            [2, -5],
            [0, -5],
            [1, -5],
          ];
      for (const cell of [...connector, page]) {
        const { geometry } = await read(cell, signal);
        assert(geometry);
        expect(verifyFrontierStock(field, cell, geometry)).toBe(true);
        expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
        const parts = geometry.batches.flatMap((b) => b.parts);
        if (cell === page)
          expect(
            parts.some((p) => p.owner === office.item.id && p.part.includes(".f11.slab.")),
          ).toBe(true);
        else
          expect(
            parts.some((p) =>
              transposed
                ? p.part.startsWith("street.walk.-32.")
                : p.part.startsWith("street.walk.") && p.part.includes(".-35."),
            ),
          ).toBe(true);
      }
      const body = await materializeSite(
        delivery.pool,
        request,
        plan,
        telemetry,
        telemetry.inject(span),
        signal,
        "near",
        root.catalog,
      );
      expect(body.owners.some((o) => o.id === "lookout")).toBe(true);
      expect(delivery.detached()).toBe(true);
      ok = true;
    } finally {
      delivery.pool.dispose();
      telemetry.finish(span, ok ? "ok" : "error");
      await telemetry.shutdown();
    }
  },
  60000,
);
it("does not turn the older gap reader or Standard into an imported link writer", async () => {
  for (const lock of [urbanGapCatalog, (await bundledSite()).metadata.lock]) {
    await expect(rebindPlayerPreset(east.replace(urbanLinkCatalog, lock))).rejects.toThrow();
    await expect(rebindPlayerPreset(turned.replace(urbanContactCatalog, lock))).rejects.toThrow();
  }
}, 30000);
