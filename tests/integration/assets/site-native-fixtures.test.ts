import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  parcelCells,
  projectNativeGround,
  siteRangeBehavior,
  stockExtents,
  type SitePlan,
  type SiteSketch,
  type SiteStyle,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import type { GenerationDecision } from "@scenurgy/generation";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { fixtures } from "@scenurgy/public-space-pack";
import street from "@scenurgy/streetscape-pack/site-stock";
import publicSpace from "@scenurgy/public-space-pack/site-stock";
import utilities from "@scenurgy/utilities-pack/site-stock";
import transit from "@scenurgy/transit-fixtures-pack/site-stock";

const signal = new AbortController().signal;
const styles: readonly SiteStyle[] = [
  { period: 0.18, richness: 0.24, hue: 24 },
  { period: 0.57, richness: 0.76, hue: 135 },
  { period: 0.89, richness: 0.81, hue: 221 },
];
const cellSize = 5;

/** Native inventory, not a list of renderer switches. Relinking a compatible
 * pack adds its providers through the existing Composer path. This checks
 * independently bounded native geometry, every installed variant and both
 * Site distances on held-out combinations of style and seed. */
it("provides attributed, bounded native triangles for all linked outdoor fixtures", async () => {
  const kit = await bundledSite();
  const vocabulary = sketchVocabulary(kit);
  const failures: string[] = [];
  for (const pack of [street, publicSpace, utilities, transit]) {
    expect(kit.metadata.packPin(pack.namespace)).toBeDefined();
    for (const recipe of pack.recipes) {
      expect(kit.stock.offer(recipe.provider, recipe.type)?.type).toBe(recipe.type);
      expect(vocabulary.forms[recipe.type]).toBeTruthy();
      for (const [i, style] of styles.entries()) {
        const id = "gauge",
          span = parcelCells(recipe, cellSize),
          item = {
            ...span,
            id,
            form: recipe.form,
            style,
            floors: 1,
            entrance: false,
            support: "land" as const,
          };
        const seed = 183 + i * 923,
          size = 5;
        const plan: SitePlan = {
          size,
          cellSize,
          seed,
          style,
          rivers: [],
          lakes: [],
          tiles: Array.from({ length: size * size }, () => ({
            y: 0,
            water: false,
            road: false,
            bridge: false,
            vegetation: 0,
            rock: 0,
            excluded: false,
          })),
          placed: [{ ...item, at: [2, 2], turn: 0, y: 0 }],
        };
        if (!stockExtents(item, cellSize, seed, undefined, kit.stock))
          failures.push([recipe.type, i, "independent stock extent rejected"].join(" "));
        let near = 0;
        for (const detail of ["near", "far"] as const) {
          try {
            const result = buildSiteGeometry(plan, detail, 2, 3, undefined, kit.stock);
            const count = result.batches.reduce(
              (s, batch) =>
                s +
                batch.parts
                  .filter((run) => run.owner === id)
                  .reduce((faces, run) => faces + run.faceCount, 0),
              0,
            );
            if (detail === "near") near = count;
            else expect(count).toBeLessThan(near);
            expect(count).toBeGreaterThan(8);
          } catch (err) {
            failures.push([recipe.type, i, detail, String(err)].join(" "));
          }
        }
      }
    }
  }
  expect(failures).toEqual([]);
}, 30000);

/** A committed, non-prescribed fixture mixture can be reopened and projected
 * through the same material/part/geometry receipt used by the player.
 * Direct pins are exact; abstract alternatives are left to discovery. */
it("uses native props and abstract alternatives in the ordinary World gateway, with exact cold readback", async () => {
  const kit = await bundledSite();
  const trace: GenerationDecision[] = [];
  const host = await installedWorldGeneration({ trace: (row) => trace.push(row) });
  const root = {
    world: parseDurableId("civic:fixtures", ""),
    timeline: parseDurableId("civic:district", ""),
    seed: parseWorldSeed(4913),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const input: SiteSketch = {
    size: 24,
    cellSize,
    relief: 2.4,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.81, richness: 0.69, hue: 178 },
    samples: [],
    items: [
      { id: "estate", form: "built:MultiFamily", floors: 6, pin: [4, 5] },
      { id: "boundary", form: "street-fixtures:Fence", pin: [9, 5] },
      { id: "pool", form: "civic-fixtures:WaterDisplay", pin: [13, 9] },
      { id: "service", form: "utility-fixtures:WaterFixture", pin: [17, 5] },
      { id: "ticket", form: "station-fixtures:Counter", pin: [17, 14] },
      { id: "bloom", form: "street-fixtures:PlantingBed", pin: [9, 9] },
      { id: "play", form: "civic-fixtures:RecreationFixture", pin: [4, 14] },
      { id: "lamplight", form: "light", pin: [9, 14] },
    ],
    links: [{ kind: "near", from: "boundary", to: "bloom", distance: 4 }],
  };
  const writer = new WorldJournal(root),
    command = siteDraft(root, input);
  const result = await host.handle(writer, canonicalJson(command), signal);
  if (result.kind !== "Committed") throw Error(JSON.stringify({ result, trace: trace.slice(-12) }));
  expect(result.outcome.revision).toBe(1);
  const checkpoint = writer.captureRootCheckpoint(),
    journal = WorldJournal.recover(root, structuredClone(checkpoint));
  const { plan, request, readback } = await restoreSite(journal, undefined, kit, undefined, {
    detail: "near",
    maxBytes: siteOutputBytes,
    signal,
  });
  if (!readback) throw Error("Missing accepted stock readback");
  expect(plan.placed).toHaveLength(input.items.length);
  for (const p of plan.placed) {
    expect(p.at).toEqual(input.items.find((x) => x.id === p.id)?.pin);
    expect(p.form.startsWith("move:")).toBe(false);
    const offer = kit.stock.form(p.form);
    if (!offer) throw Error("Unbound native choice");
    expect(journal.read().asset(parseDurableId("site:" + p.id, ""))?.recipe).toMatchObject({
      outputType: p.form,
      provider: offer.provider,
    });
  }
  expect(plan.placed.find((p) => p.id === "lamplight")?.form).toBe("street-fixtures:StreetLight");
  const geometry = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const lease = readback.open(request, plan, root.catalog, "near", signal);
  lease.accept(0, geometry);
  expect(lease.finish(geometry)).toBeGreaterThan(0);

  // Real native fountain water, basin and opaque surface survive material
  // batching. Static transparent liquid is neither a rigid body nor opaque.
  const water = geometry.batches.find((b) => b.material === "water");
  const display = water?.parts.find((p) => p.owner === "pool" && p.part === "basin.water");
  if (!water || !display) throw Error("Missing native water surface");
  expect(siteRangeBehavior(water, display)).toEqual({ solid: false, opaque: false });
  const barrier = geometry.batches.find((b) => b.parts.some((r) => r.owner === "boundary"));
  const post = barrier?.parts.find((p) => p.owner === "boundary" && p.part.includes(".post."));
  // A post may be co-batched into a second native material; find by actual range.
  const rigid =
    post && barrier
      ? { post, barrier }
      : geometry.batches.flatMap((b) =>
          b.parts
            .filter((r) => r.owner === "boundary" && r.part.includes(".post."))
            .map((r) => ({ post: r, barrier: b })),
        )[0];
  if (!rigid) throw Error("Missing perforated fence structure");
  expect(siteRangeBehavior(rigid.barrier, rigid.post)).toEqual({ solid: true, opaque: true });
  const surfaces = await readSiteSurfaces(geometry, plan, signal);
  if (!surfaces) throw Error("Missing actual stock contact stream");
  expect(surfaces.contacts.find((c) => c.owner === "boundary")?.indices.length).toBeGreaterThan(
    100,
  );
  expect(journal.captureRootCheckpoint()).toEqual(checkpoint);

  // Do not soften a concrete pin when the prescribed footprint is forbidden.
  const impossible = new WorldJournal(root);
  const bad = { ...input, samples: [{ at: [9, 5] as const, layer: "exclude" as const, value: 1 }] };
  const refused = await host.handle(impossible, canonicalJson(siteDraft(root, bad)), signal);
  expect(refused.kind).not.toBe("Committed");
  expect(impossible.head().revision).toBe(0);
}, 30000);

it("refuses forged ground ports or missing detailed slot coverage", () => {
  const fountain = fixtures.find((f) => f.id === "fountain");
  if (!fountain) throw Error("Missing independently installed fountain");
  const native = fountain.native.buildNative({}, 1);
  expect(() => projectNativeGround(native, fountain.native.namespace, 1)).not.toThrow();
  const support = native.construction.supports[0];
  if (!support) throw Error("Fixture has no authored support port");
  expect(() =>
    projectNativeGround(
      {
        ...native,
        construction: {
          ...native.construction,
          supports: [{ ...support, pose: { ...support.pose, position: [0, 0.2, 0] } }],
        },
      },
      fountain.native.namespace,
      1,
    ),
  ).toThrow(/support port/);
  expect(() =>
    projectNativeGround(
      {
        ...native,
        geometry: native.geometry.filter(
          (g) => !g.surfaces.some((run) => run.slot === "basin.water"),
        ),
      },
      fountain.native.namespace,
      1,
    ),
  ).toThrow(/LOD evidence/);
});
