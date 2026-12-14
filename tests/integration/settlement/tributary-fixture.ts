import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { type Cell, type SiteSample } from "@scenurgy/settlement-pack";
import {
  tributarySitePack,
  foothillSitePack,
  regionalSitePack,
  type TributaryGrant,
  installSiteProviders,
  restoreSite,
  siteGeneration,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";

const stop = new AbortController().signal;
const style = { period: 0.24, hue: 85, richness: 0.48 };
/** @param transposed - Independent width, head, survey and bank.
 * @returns Frozen hard physical scope. No join point, turn or seed-specific station. */
export const springScope = (transposed: boolean): TributaryGrant => ({
  river: "beryl",
  bank: transposed ? "left" : "either",
  reachM: 19,
  extentM: transposed ? 112 : 72,
  springMm: transposed ? 10800 : 9600,
  gradePermille: 190,
  excluded: [],
});

/** Two independent physical scales withheld from the shoulder pilot. */
export interface SpringFixture {
  readonly seed: number;
  readonly cellSize: number;
  readonly transpose: boolean;
  readonly grant: TributaryGrant;
}
export const blindSprings: readonly SpringFixture[] = [
  {
    seed: 981407,
    cellSize: 2.875,
    transpose: false,
    grant: {
      river: "beryl",
      bank: "right",
      reachM: 20,
      extentM: 86,
      springMm: 10030,
      gradePermille: 180,
      excluded: [],
    },
  },
  {
    seed: 246883,
    cellSize: 3.625,
    transpose: true,
    grant: {
      river: "beryl",
      bank: "either",
      reachM: 22,
      extentM: 112,
      springMm: 11110,
      gradePermille: 183,
      excluded: [],
    },
  },
];

/** @param transposed - Interchange the longitudinal and transverse axes.
 * @param frame - Fresh withheld metric frame. @param grant - Independent host limits; never copy them from a recipe.
 * @returns One real command and its atomic response with durable journal. */
export async function castSpring(
  transposed: boolean,
  grant = springScope(transposed),
  frame?: SpringFixture,
) {
  const seed = frame?.seed ?? (transposed ? 615201 : 614209),
    size = 37,
    cellSize = frame?.cellSize ?? (transposed ? 4.125 : 2.5);
  const at = (u: number, v: number): Cell => (transposed ? [v, u] : [u, v]);
  const samples: SiteSample[] = [];
  for (let u = 0; u < size; u++)
    for (let v = 0; v < size; v++)
      if ((u === 0 || v === 0 || u === size - 1 || v === size - 1) && Math.abs(v - 18) > 5)
        samples.push({ layer: "water", at: at(u, v), value: 0 });
  const footprint = at(19, 5);
  samples.push({ layer: "water", at: footprint, value: 0 });
  const pack = tributarySitePack(grant);
  const installation = await installSiteProviders([regionalSitePack, foothillSitePack, pack]);
  const root = {
    world: parseDurableId("spring:branch", ""),
    timeline: parseDurableId("spring:first", ""),
    catalog: installation.metadata.lock,
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation });
  const body = siteDraft(root, {
    size,
    cellSize,
    style,
    samples,
    links: [],
    items: [{ id: "lamp", form: "lamp", pin: footprint }],
    vegetation: 0.17,
    relief: 20,
    rivers: 0,
    lakes: 0,
    features: [{ id: "beryl", kind: "river" }],
  });
  const result = await host.handle(canonicalJson(body), stop);
  return { root, journal, result };
}

/** @param transposed - Physical fixture orientation. @param frame - Optional blind case.
 * @returns Actual committed source restored under a fresh local permit,
 * with the order of named capabilities reversed. */
export async function coldSpring(transposed: boolean, frame?: SpringFixture) {
  const scope = frame?.grant ?? springScope(transposed);
  const { result, root, journal } = await castSpring(transposed, scope, frame);
  if (result.kind !== "Committed")
    throw Error(
      "Rejected formal tributary " +
        String(transposed) +
        " " +
        JSON.stringify(result).slice(0, 780),
    );
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const kit = await installSiteProviders([
    tributarySitePack(scope),
    foothillSitePack,
    regionalSitePack,
  ]);
  const { request, plan } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned" || !plan.tributary) throw Error("No reopened signed source");
  return { root, cold, kit, plan, request, field, run: plan.tributary };
}
