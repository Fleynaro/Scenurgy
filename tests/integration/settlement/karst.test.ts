import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { materializeSiteKarst, inspectKarst } from "@scenurgy/settlement-pack";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  karstSitePack,
  cavernSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { geometryReply, packetHash } from "../../../apps/client/compute/site/packet";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { walkKarst } from "./karst-walk";

const stop = new AbortController().signal;
const kit = () => installSiteProviders([karstSitePack, cavernSitePack]);
const goal = { id: "deep", form: "karst:UndergroundNetwork" } as const;

/** @param seed - Whole World seed, not a local builder key.
 * @param extra - Survey, placement and painted constraints.
 * @returns Actual journal and command result. The proposal requests a service,
 * not an implementation, orientation, count or branch layout. */
async function admit(seed: number, extra: Partial<SiteSketch> = {}) {
  const installation = await kit();
  const root = {
    world: parseDurableId("karst:survey", ""),
    timeline: parseDurableId("karst:edition", ""),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
    catalog: installation.metadata.lock,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 24,
    cellSize: 3,
    style: { period: 0.21, richness: 0.57, hue: 92 },
    relief: 4,
    vegetation: 0.16,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [{ ...goal, pin: [11, 11] }],
    ...extra,
  });
  const api = await siteGeneration(journal, undefined, { installation });
  const result = await api.handle(canonicalJson(draft), stop);
  return { root, journal, result };
}

it("cooks and walks every divergent passage and back after independent World recovery", async () => {
  const destinations = new Set<string>(),
    headings = new Set<number>();
  let visited = 0,
    total = 0;
  for (const [seed, extra] of [
    [50107, { relief: 0 }],
    [88031, { cellSize: 4, relief: 6, items: [goal] }],
    [44791, { cellSize: 3, relief: 2, items: [goal] }],
    [2933, { cellSize: 5, relief: 4, items: [goal] }],
    [908912, { cellSize: 4, relief: 1, items: [goal] }],
  ] as const) {
    const { root, journal, result } = await admit(seed, extra);
    expect(result).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const installed = await installSiteProviders([cavernSitePack, karstSitePack]);
    expect(installed.metadata.lock).toBe(root.catalog);
    const { plan, request } = await restoreSite(cold, undefined, installed);
    const item = plan.placed.find((i) => i.id === goal.id);
    if (!item) throw Error("Missing network");
    expect(item.form).toBe("karst:Karst");
    expect(cold.read().asset(parseDurableId("site:deep", ""))?.recipe).toMatchObject({
      outputType: item.form,
      packageDigest: installed.metadata.packPin("karst")?.digest,
    });
    const check = inspectKarst(item, materializeSiteKarst(item, plan.cellSize, plan.seed, 16));
    if (!check) throw Error("Missing passages after cold start");
    const paths = check.exits.map((e) => e.path);
    destinations.add(paths.join(","));
    headings.add(item.turn);
    visited += paths.length;
    for (const detail of ["near", "far"] as const) {
      const t = new Telemetry("test.karst", false),
        span = t.start("test.karst.transfer");
      try {
        const packet = new TextEncoder().encode(
          canonicalJson({
            op: "geometry",
            catalog: installed.metadata.lock,
            plan,
            request,
            detail,
            begin: 0,
            end: plan.size,
            firstSurface: 0,
          }),
        ).buffer;
        const hash = await packetHash(packet);
        const { output, transfer } = await executeSiteWork(
          { kind: "site.work", version: 1, packet, hash, trace: t.inject(span) },
          t,
          stop,
          installed,
        );
        expect(output.traceId).toBe(span.spanContext().traceId);
        const mesh = geometryReply(structuredClone(output.value, { transfer }));
        if (mesh === "split" || mesh.nextSurface !== undefined) throw Error("Partial survey");
        const ends = mesh.batches.flatMap((b) =>
          b.parts
            .filter((p) => p.owner === item.id && p.part.endsWith(":endwall"))
            .map((p) => p.part),
        );
        expect(ends.sort()).toEqual(paths.map((p) => "passage:" + p + ":endwall"));
        if (detail === "near") {
          const ticks = await walkKarst(plan, mesh);
          expect(ticks).toBeGreaterThan(500);
          total += ticks;
        }
      } finally {
        t.finish(span, "ok");
      }
    }
  }
  expect(destinations.size).toBe(3);
  expect(headings.size).toBe(4);
  expect(visited).toBe(17);
  expect(total).toBe(7152);
}, 30000);

it("refuses a wet pad or all four flooded approaches without editing the World", async () => {
  // With pitch=3 the 35 m minimum becomes thirteen longitudinal
  // stations. Water at distance seven blocks the adjacent entrance on
  // each heading without touching a single cell of the dry pad.
  for (const cells of [
    [[11, 11]],
    [
      [11, 18],
      [11, 4],
      [18, 11],
      [4, 11],
    ],
  ] as const) {
    const samples = cells.map((at) => ({ at, layer: "water" as const, value: 1 }));
    const { journal, result } = await admit(50107, { samples });
    expect(result.kind).not.toBe("Committed");
    expect(journal.head().revision).toBe(0);
  }
});
