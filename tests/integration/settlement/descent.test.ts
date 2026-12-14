import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { materializeDescent, inspectDescent, type DescentDemand } from "@scenurgy/settlement-pack";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  karstSitePack,
  descentSitePack,
  cavernSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { geometryReply, packetHash } from "../../../apps/client/compute/site/packet";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { walkDescent } from "./descent-walk";

const stop = new AbortController().signal;
const kit = (q: DescentDemand) =>
  installSiteProviders([karstSitePack, cavernSitePack, descentSitePack(q)]);
const goal = { id: "deep", form: "fold:LowerGallery" } as const;

/** @param seed - Whole World seed, not a local builder key.
 * @param q - Installed mechanical demand. @param extra - Survey, placement and painted constraints.
 * @returns Actual journal and command result. The proposal requests a service,
 * not an implementation, orientation, count or branch layout. */
async function admit(q: DescentDemand, seed: number, extra: Partial<SiteSketch> = {}) {
  const installation = await kit(q);
  const root = {
    world: parseDurableId("fold:survey", ""),
    timeline: parseDurableId("fold:edition", ""),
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

it("descends through a folded rock field after cold replay and returns over the very same upper shelf", async () => {
  for (const [seed, q, extra, steps] of [
    [50107, { fallMm: 4050, gradePermille: 225, bank: "either" }, { relief: 0 }, 1086],
    [
      50107,
      { fallMm: 4050, gradePermille: 225, bank: "either", throatMm: 5500 },
      { relief: 0 },
      1086,
    ],
    [
      88031,
      { fallMm: 4900, gradePermille: 195, bank: "west", throatMm: 4850 },
      { cellSize: 4, relief: 6, items: [goal] },
      1392,
    ],
    [
      88031,
      { fallMm: 4900, gradePermille: 195, bank: "west" },
      { cellSize: 4, relief: 6, items: [goal] },
      1392,
    ],
  ] as const) {
    const { root, journal, result } = await admit(q, seed, extra);
    if (result.kind !== "Committed")
      throw Error("World " + String(seed) + " " + JSON.stringify(result).slice(0, 700));
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const installed = await installSiteProviders([
      descentSitePack(q),
      cavernSitePack,
      karstSitePack,
    ]);
    expect(installed.metadata.lock).toBe(root.catalog);
    if ("throatMm" in q) {
      const wide = await kit({ fallMm: q.fallMm, gradePermille: q.gradePermille, bank: q.bank });
      await expect(restoreSite(cold, undefined, wide)).rejects.toThrow();
    }
    const { plan, request } = await restoreSite(cold, undefined, installed);
    const item = plan.placed.find((i) => i.id === goal.id);
    if (!item) throw Error("Missing network");
    expect(item.form).toBe("fold:Sink");
    expect(cold.read().asset(parseDurableId("site:deep", ""))?.recipe).toMatchObject({
      outputType: item.form,
      packageDigest: installed.metadata.packPin("fold")?.digest,
    });
    const check = inspectDescent(
      item,
      materializeDescent(q, item, plan.cellSize, plan.seed, 16),
      q,
    );
    if (check.kind !== "Measured") throw Error("Missing passages after cold start");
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

        const parts = new Set(
          mesh.batches.flatMap((b) =>
            b.parts.filter((p) => p.owner === goal.id).map((p) => p.part),
          ),
        );
        expect(parts.has("descent:3:endwall")).toBe(true);
        if (detail === "near") {
          const ticks = await walkDescent(plan, mesh, q);
          expect(ticks).toBe(steps);
        }
      } finally {
        t.finish(span, "ok");
      }
    }
  }
}, 60000);
