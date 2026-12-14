import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import type { SiteSketch, Cell } from "@scenurgy/settlement-pack";
import {
  avenueSitePack,
  regionalSitePack,
  installSiteProviders,
  siteGeneration,
  siteDraft,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { frontierSide, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { planSite } from "../../../apps/client/compute/site";
import { transport } from "./site-transport";

/** New, intentionally non-deployed World with a shortage on one dry reach.
 * The far variant reverses road direction as well as the order of readback.
 * @param far - Exercise positive remote signed addressing instead of the west.
 * @returns Cold independently re-linked field and the exact active source. */
export async function avenueWorld(far: boolean) {
  const kit = await installSiteProviders([regionalSitePack, avenueSitePack]);
  const root = {
    world: parseDurableId("town:crossways", ""),
    timeline: parseDurableId("branch:rural", ""),
    seed: parseWorldSeed(far ? 1054 : 127),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const sketch: SiteSketch = {
    size: 15,
    cellSize: far ? 3.8 : 4.3,
    relief: 1.2,
    vegetation: 0.4,
    lakes: 0,
    rivers: 0,
    style: { hue: 40, period: 0.4, richness: 0.62 },
    samples: [0, 1, 2].map((i) => ({ at: far ? [14 - i, 7] : [i, 7], layer: "road", value: 1 })),
    items: [],
    links: [],
    frontages: [
      {
        id: "highland",
        type: "site:Shelter",
        min: far ? [1_000_002, 2] : [-26, -54],
        end: far ? [1_000_025, 69] : [-3, 13],
        count: [9, 10],
      },
    ],
  };
  const draft = siteDraft(root, sketch);
  const telemetry = new Telemetry("test.avenue", false),
    span = telemetry.start("test.avenue.original"),
    trace = telemetry.inject(span);
  const journal = new WorldJournal(root),
    worker = transport(telemetry, kit);
  let ok = false;
  try {
    const host = await siteGeneration(
      journal,
      (request, signal, observation) =>
        planSite(worker.pool, request, telemetry, trace, signal, observation, root.catalog),
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(draft), new AbortController().signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 520));
    if (!worker.detached() || worker.sent.length < 1) throw Error("Missing real transfer");
    const original = await restoreSite(journal, undefined, kit);
    const recovered = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const linked = await installSiteProviders([avenueSitePack, regionalSitePack]);
    const { request, plan } = await restoreSite(recovered, undefined, linked);
    const { avenue, districts } = plan;
    if (!avenue || !districts) throw Error("No exterior service");
    const field = planSiteFrontier(request, plan, linked.stock, linked);
    if (field.kind !== "Planned") throw Error(field.detail);
    ok = true;
    return { root, draft, kit: linked, request, plan, avenue, districts, field, original };
  } finally {
    worker.pool.dispose();
    telemetry.finish(span, ok ? "ok" : "error");
  }
}

/** @param station - Exact signed road address. @returns Physical owner page. */
export const blockOf = ([x, z]: Cell): Cell => [
  Math.floor(x / frontierSide),
  Math.floor(z / frontierSide),
];
