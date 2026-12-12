import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { galleryRoutes, walkGalleries } from "../settlement/gallery-walk";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { observeRiverSpans, buildSiteGeometry } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { examples } from "../../../apps/client/player/examples/catalog";

it("builds the unpinned valley through the menu grant, then independently severs a real route at the observed crossing", async () => {
  const example = examples.find((entry) => entry.id === "reach");
  if (!example) throw Error("Missing valley intent");
  const release = readGenerationPreset(example.source);
  const ctx = allocatePlayerDraft(release.seed, "00000000-0000-4000-8000-000000000566");
  const { capability, genesis } = await resolvePlayerCatalog(release.lock, ctx);
  const grant = await capability.admission(ctx);
  const { command, hash } = await release.rebind(
    grant.metadata,
    grant.authority,
    parseDurableId("site:generate", ""),
  );
  for (const token of ["site:at", "site:course", "hollow:Cavern", "built:Dwelling"])
    expect(command).not.toContain(token);
  const reviewed = await capability.review(ctx, command);
  expect(reviewed.hash).toBe(hash);
  const fields = await capability.editFields?.recover(reviewed);
  if (!fields) throw Error("Regional controls cannot reopen this menu input");
  const rebuilt = await capability.author(ctx.seed, "00000000-0000-4000-8000-000000000566", fields);
  // The same host grant and local command identity must round-trip the entire IR.
  expect(rebuilt.hash).toBe(hash);
  expect(rebuilt.command).toContain("hollow:Subterranean");
  const writer = new WorldJournal(genesis);
  const stop = new AbortController().signal;
  const host = await installedWorldGeneration();
  const result = await host.handle(writer, command, stop);
  expect(result.kind).toBe("Committed");
  const cold = WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const cave = plan.placed.find((p) => p.id === "sink");
  const crossing = observeRiverSpans(request, plan)?.get("torrent");
  if (!cave || !crossing) throw Error("Missing cave or bridge");
  expect(cave.form).toBe("hollow:Cavern");
  expect(plan.placed.find((p) => p.id === "guest")?.style.hue).toBe(185);
  expect(plan.patches?.find((p) => p.id === "canopy")?.cells).toHaveLength(36);
  expect(plan.tiles[24 * plan.size + 30]?.rock).toBe(0.83);
  expect(request.items.some((item) => item.pin)).toBe(false);
  const group = request.populations?.find((p) => p.role === "home");
  if (!group) throw Error("No measured membership");
  expect(group.ids).toContain("guest");
  expect(group.ids.length).toBeGreaterThanOrEqual(3);
  expect(group.ids.length).toBeLessThanOrEqual(4);
  const walk = galleryRoutes(plan, cave);
  const homes = plan.placed.filter((p) => group.ids.includes(p.id));
  expect(homes).toHaveLength(group.ids.length);
  expect(homes.every(walk.has)).toBe(true);
  const [x, z] = crossing.channel,
    channel = x + z * plan.size;
  const broken = galleryRoutes(plan, cave, channel);
  const far = homes.find((p) => !broken.has(p));
  if (!far) throw Error("No journey requires the observed deck");
  const cells = walk.route(far);
  expect(cells).toContain(channel);
  const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const moved = await walkGalleries(plan, mesh, { id: cave.id, cells, channel });
  // Every axial edge is walked both ways. At most one tick can be lost per
  // grid step by rounding the two endpoint stations to the stride lattice.
  const lowerBound = 2 * (cells.length - 1) * Math.floor(plan.cellSize / siteWalker.stepMetres);
  expect(moved).toBeGreaterThan(lowerBound);
  expect(await host.handle(cold, command, stop)).toMatchObject({ kind: "GenerationFinalized" });
}, 30000);
