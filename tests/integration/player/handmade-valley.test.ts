import { expect, it } from "vitest";
import { canonicalHash, canonicalJson } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { observeRiverSpans, type Cell, type SitePlan } from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { site, siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import {
  bundledSite,
  layeredSite,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { planSite, materializeSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { galleryRoutes, walkGalleries } from "../settlement/gallery-walk";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { valley, valleySeed, valleyPlan } from "./handmade-field";

/** @param point - Centre of a measured station. @param vertices - Original corner indices.
 * @returns Whether the centre is on or inside the drawing. Use winding in
 * integer half-cells, not the worker raster, masks or world conversion. */
function drawn([x, z]: Cell, vertices: readonly Cell[]) {
  let winding = 0,
    prior = vertices.at(-1);
  if (!prior) throw Error("Missing survey outline");
  for (const next of vertices) {
    const a = 2 * (prior[0] - x) - 1,
      b = 2 * (prior[1] - z) - 1;
    const c = 2 * (next[0] - x) - 1,
      d = 2 * (next[1] - z) - 1;
    const cross = a * d - b * c;
    if (cross === 0 && a * c + b * d <= 0) return true;
    if (b < 0 && d > 0 && cross > 0) winding++;
    if (b > 0 && d < 0 && cross < 0) winding--;
    prior = next;
  }
  return winding !== 0;
}

/** @param plan - Cold physical survey. Check rotated rectangular bases,
 * not just pivots. This does not attempt to certify arbitrary roof projections. */
function readMap(plan: SitePlan) {
  const [outer, inner] = valley.zones;
  const channel = plan.rivers[0];
  if (!channel || plan.rivers.length !== 1) throw Error("Expected one named river");
  expect(channel.some((p) => drawn(p, outer.vertices) && drawn(p, inner.vertices))).toBe(true);
  const wood = plan.patches?.find((p) => p.id === "wood")?.cells;
  if (!wood) throw Error("Missing requested forest");
  expect(new Set(wood).size).toBe(22);
  for (const i of wood) {
    expect(drawn([i % plan.size, Math.floor(i / plan.size)], outer.vertices)).toBe(true);
    expect(plan.tiles[i]?.vegetation).toBeGreaterThanOrEqual(0.6);
  }
  for (const p of plan.placed) {
    const dx = Math.floor((p.turn % 2 ? p.depth : p.width) / 2),
      dz = Math.floor((p.turn % 2 ? p.width : p.depth) / 2);
    for (let x = -dx; x <= dx; x++)
      for (let z = -dz; z <= dz; z++)
        expect(drawn([p.at[0] + x, p.at[1] + z], outer.vertices)).toBe(true);
  }
}

const suffix = "768c0b2e-54c1-437f-8b3a-3394a9f5bc91";
const fields = (value: unknown) => new Map([["sketch", canonicalJson(value)]]);
it("does not silently trade a natural cave for a nested paint default or the reverse", async () => {
  // Keep all other terms deliberately common. Neither a river operation
  // nor a missing external merchant can be the reason this pair is refused.
  const base = {
    ...valley,
    features: [],
    items: [{ id: "grotto", form: "hollow:Subterranean", zones: ["vale"] }],
    links: [],
  };
  const layered = { ...base, zoneFields: [{ zone: "reach", layer: "forest", value: 0.34 }] };
  const alternate = siteAuthoring(layeredSite);
  await expect(site.author(valleySeed, suffix, fields(base))).resolves.toHaveProperty("hash");
  await expect(site.author(valleySeed, suffix, fields(layered))).rejects.toThrow(
    /Unknown sketch field/u,
  );
  await expect(
    alternate.author(valleySeed, suffix, fields({ ...layered, items: [] })),
  ).resolves.toHaveProperty("hash");
  await expect(alternate.author(valleySeed, suffix, fields(layered))).rejects.toThrow(
    /Unknown sketch choice/u,
  );
});

it("walks out of each solver-selected address, over the named creek, below ground and back after cold recovery", async () => {
  const draft = await site.author(valleySeed, suffix, fields(valley));
  const root = await site.genesis(draft),
    grant = await bundledSite();
  expect(root.catalog).toBe(grant.metadata.lock);
  const independent = await site.review(draft, canonicalJson(siteDraft(root, valley)));
  expect(draft.hash).toBe(independent.hash);
  expect(draft.command).not.toMatch(
    /site:at|site:course|hollow:Cavern|built:Dwelling|strata:field/u,
  );
  const log = new Telemetry("test.site.standard", false);
  const stop = new AbortController().signal;
  const journal = new WorldJournal(root);
  // No explicit worker installation. The public resolver in each realm must
  // recognize the actual issued pin; scheduling only is local to this test.
  const produce = transport(log),
    span = log.start("test.site.author");
  let committed = false;
  try {
    const host = await siteGeneration(
      journal,
      (request, signal, prior) =>
        planSite(produce.pool, request, log, log.inject(span), signal, prior, root.catalog),
      { installation: grant },
    );
    const result = await host.handle(draft.command, stop);
    expect(result).toMatchObject({ kind: "Committed", outcome: { hash: draft.hash } });
    expect(produce.detached()).toBe(true);
    committed = true;
  } finally {
    produce.pool.dispose();
    log.finish(span, committed ? "ok" : "error");
  }
  const reader = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(reader.head().catalog);
  const { request, plan } = await restoreSite(reader, undefined, kit);
  const group = request.populations?.find((g) => g.role === "roofs"),
    cave = plan.placed.find((p) => p.id === "grotto"),
    bridge = observeRiverSpans(request, plan)?.get("creek");
  if (!group || !cave || !bridge) throw Error("Incomplete local goals");
  expect(group.ids.length).toBeGreaterThanOrEqual(2);
  expect(group.ids.length).toBeLessThanOrEqual(3);
  expect(cave.form).toBe("hollow:Cavern");
  expect(request.items.every((p) => !p.pin)).toBe(true);
  expect(bridge.routes).toBe(group.ids.length);
  readMap(plan);
  expect(plan.tiles[2 * plan.size + 2]?.vegetation).toBe(0.43);
  expect(plan.tiles[2 * plan.size + 22]?.rock).toBe(0.61);
  const [x, z] = bridge.channel,
    channel = z * plan.size + x;
  const routes = galleryRoutes(plan, cave),
    broken = galleryRoutes(plan, cave, channel);
  const consume = transport(log),
    cold = log.start("test.site.cold");
  let walked = false;
  try {
    const mesh = await materializeSite(
      consume.pool,
      request,
      plan,
      log,
      log.inject(cold),
      stop,
      "near",
      root.catalog,
    );
    const homes = plan.placed.filter((p) => group.ids.includes(p.id));
    expect(homes).toHaveLength(group.ids.length);
    expect(homes.some(broken.has)).toBe(false);
    for (const home of homes) {
      const cells = routes.route(home);
      expect(cells).toContain(channel);
      const steps = await walkGalleries(plan, mesh, { id: cave.id, cells, channel });
      expect(steps).toBeGreaterThan(
        2 * (cells.length - 1) * Math.floor(plan.cellSize / siteWalker.stepMetres),
      );
    }
    expect(consume.detached()).toBe(true);
    expect(consume.packets.some((n) => n > 0)).toBe(true);
    walked = true;
  } finally {
    consume.pool.dispose();
    log.finish(cold, walked ? "ok" : "error");
  }
  expect(await canonicalHash(plan)).toBe(valleyPlan);
}, 30000);
