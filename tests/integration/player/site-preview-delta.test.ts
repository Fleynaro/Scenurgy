import { expect, it } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import {
  changeDrawing,
  createMapReview,
} from "../../../apps/client/player/site-editor/vector-review";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { largeSeed, largeSketch, paintedEdge, updatedHue } from "./large-standard-sketch";

/** A repaint updates the direct inputs, not the independently authored overlapping coverage. */
const repainted: SiteSketch = {
  ...largeSketch,
  style: { ...largeSketch.style, hue: updatedHue },
  samples: [...largeSketch.samples, { at: paintedEdge, layer: "forest", value: 1 }],
};

it("reuses the exact ordered preview index, invalidates geometry changes and leaves normal World output independent", async () => {
  const read = createMapReview();
  const original = read(largeSketch);
  const painted = read(repainted);
  expect(painted.at).toBe(original.at);
  expect(painted.cells).toBe(original.cells);
  expect(painted.paint.get(0)).toEqual({ forest: 1 });
  expect(original.paint.get(0)).toBeUndefined();
  for (const changed of [
    { ...repainted, cellSize: 5.25 },
    { ...repainted, size: 47 },
    { ...repainted, zones: (repainted.zones ?? []).slice().reverse() },
    changeDrawing(repainted, "course.lane", {
      id: "boulevard",
      layer: "exclude",
      vertices: [
        [24, 21],
        [24, 26],
      ],
    }),
  ]) {
    const indexed = read(changed);
    expect(indexed.at).not.toBe(original.at);
    expect(indexed).toEqual(createMapReview()(changed));
  }
  const crossing = changeDrawing(repainted, "course.lane", {
    id: "boulevard",
    layer: "exclude",
    vertices: [
      [24, 21],
      [24, 26],
    ],
  });
  const crossed = read(crossing);
  const pin = 25 * 48 + 24;
  expect(crossed.at.get(pin)).toContain("course.boulevard");
  expect(crossed.warnings.get(pin)).toContain("beacon is pinned in an exclusion");
  const undo = read(repainted);
  expect(undo).toEqual(painted);
  expect(undo.warnings.get(pin)).toBeUndefined();

  const kit = await bundledSite();
  const seed = parseWorldSeed(largeSeed);
  const issued = await site.author(
    seed,
    "21fbcb60-550e-459d-b4c2-559b7e56b2b7",
    new Map([["sketch", canonicalJson(repainted)]]),
  );
  const root = await site.genesis(issued);
  const journal = new WorldJournal(root);
  const host = await installedWorldGeneration();
  expect(await host.handle(journal, issued.command, new AbortController().signal)).toMatchObject({
    kind: "Committed",
  });
  const checkpoint = journal.captureRootCheckpoint();
  const { plan, request } = await restoreSite(
    WorldJournal.recover(root, structuredClone(checkpoint)),
    undefined,
    kit,
  );
  expect(plan.tiles[0]?.vegetation).toBe(1);
  expect(plan.placed).toHaveLength(13);
  expect(plan.placed.every(({ style }) => style.hue === updatedHue)).toBe(true);
  expect(plan.placed.find(({ id }) => id === "beacon")?.at).toEqual([24, 25]);
  expect(request.populations?.map(({ role, ids }) => [role, ids.length])).toEqual([
    ["canopy", 5],
    ["homeward", 4],
    ["rests", 3],
  ]);
}, 20_000);
