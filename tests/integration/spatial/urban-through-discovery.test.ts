import { expect, it } from "vitest";
import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { signedSurvey } from "./urban-survey";
import { inspectLanes } from "../settlement/street-lanes";
import { cases, survey } from "./urban-through-source";
import { reviewThroughEnvelope } from "../../../apps/client/composition/transport/urban-through/discover";
import {
  restoreUrbanThrough,
  urbanThroughOwner,
} from "../../../apps/client/composition/transport/urban-through";
import {
  urbanThroughDraft,
  type UrbanThroughDemand,
} from "../../../apps/client/composition/transport/urban-through/contract";
const id = (value: string) => parseDurableId("choose-street:" + value, "");
const signal = new AbortController().signal;

// A rotated public outlet and two independent opposed pairs, not another
// translated U. The 7-column cuts look attractive in raster order but
// force both grades to be steeper than the 14-column pair.
const two: NonNullable<Parameters<typeof survey>[3]> = (xy) => [
  { id: "cross", layer: "road", vertices: [xy(0, 12), xy(22, 12)] },
  { id: "upper", layer: "road", vertices: [xy(7, 7), xy(7, 2), xy(14, 2), xy(14, 6)] },
  { id: "upperTie", layer: "road", vertices: [xy(4, 12), xy(4, 2), xy(7, 2)] },
  { id: "lower", layer: "road", vertices: [xy(7, 17), xy(7, 20), xy(14, 20), xy(14, 18)] },
  { id: "lowerTie", layer: "road", vertices: [xy(14, 20), xy(19, 20), xy(19, 12)] },
];

function open(d: UrbanThroughDemand) {
  const {
    lowerWidthMm,
    lowerHeadroomMm,
    lowerReachMm,
    upperWidthMm,
    upperHeadroomMm,
    riseMm,
    slabMm,
    gradePermille,
  } = d;
  return {
    lowerWidthMm,
    lowerHeadroomMm,
    lowerReachMm,
    upperWidthMm,
    upperHeadroomMm,
    riseMm,
    slabMm,
    gradePermille,
  };
}

// Only referenced vertices count. Reconstruct the hard section and both
// observed slopes from each independent cold stream, not the ranking score.
function longitudinal(
  mesh: { positions: ArrayLike<number>; indices: ArrayLike<number> },
  axis: 0 | 2,
) {
  const points = Array.from(mesh.indices, (i) => ({
    u: Number(mesh.positions[3 * i + axis]),
    y: Number(mesh.positions[3 * i + 1]),
    v: Number(mesh.positions[3 * i + (2 - axis)]),
  }));
  const low = Math.min(...points.map((p) => p.u)),
    high = Math.max(...points.map((p) => p.u));
  const at = (end: number) => Math.max(...points.filter((p) => p.u === end).map((p) => p.y));
  return {
    low,
    high,
    first: at(low),
    last: at(high),
    width: Math.max(...points.map((p) => p.v)) - Math.min(...points.map((p) => p.v)),
  };
}

it.each(cases)(
  "reviews and binds only an actual measured connection over the existing outlet $seed",
  async (profile) => {
    const { journal, host, genesis, demand, kit } = await survey(
      profile,
      false,
      true,
      profile.rotate ? two : undefined,
    );
    const key = id("auto"),
      before = journal.captureRootCheckpoint();
    const prior = await restoreSite(journal, undefined, kit);
    const first = planSiteFrontier(prior.request, prior.plan, kit.stock, kit);
    if (first.kind !== "Planned") throw Error("Missing original survey");
    const hashes = await signedSurvey(first);
    const scope = {
      ...open(demand),
      spanMm: profile.rotate ? ([16000, 18000] as const) : ([10000, 18000] as const),
    };
    const result = await reviewThroughEnvelope(journal, key, scope, signal);
    expect(journal.captureRootCheckpoint()).toEqual(before);
    if (result.kind !== "Reviewed") throw Error(canonicalJson(result));
    const { selection, review } = result;
    expect(selection.demand.spanMm).toBe(profile.rotate ? 16000 : 12000);
    expect(selection.ends).toEqual(
      profile.rotate
        ? [
            [6, 14],
            [18, 14],
          ]
        : [
            [10, 4],
            [10, 15],
          ],
    );
    expect(result.reviews).toBe(profile.rotate ? 1 : 2);
    expect(selection.worst).toBeCloseTo(profile.rotate ? 108.923 : 121.135, 3);
    expect(selection.demand.lowerAxis).toBe(profile.rotate ? 1 : 0);
    expect(selection.demand.station).toEqual(profile.rotate ? [12, 14] : [10, 10]);
    expect(result.nominatedPairs).toEqual(profile.rotate ? 2 : 1);
    expect(review.command).toBe(
      canonicalJson(urbanThroughDraft(journal.head(), key, selection.demand)),
    );
    const sent = await host.handle(journal, review.command, signal, review);
    if (sent.kind !== "Committed") throw Error(canonicalJson(sent));
    const owner = urbanThroughOwner(sent.outcome.hash);
    const cold = WorldJournal.recover(
      genesis,
      structuredClone(journal.captureRootCheckpoint()),
    ).fork(id("child"));
    const proof = await restoreUrbanThrough(cold, owner, signal);
    if (!proof?.request) throw Error("Missing recovered through");
    expect(proof.plan).toEqual(prior.plan);
    const replay = planSiteFrontier(proof.request, proof.plan, kit.stock, kit);
    const grid = proof.plan.blockStreets?.[0];
    if (replay.kind !== "Planned" || !grid) throw Error("Missing recovered signed block");
    expect(await signedSurvey(replay)).toEqual(hashes);
    expect(
      await inspectLanes(replay, grid, selection.demand.lowerAxis, profile.rotate ? 2.8 : 3.25),
    ).toBeGreaterThan(10);
    for (const stream of [proof.geometry, proof.contacts]) {
      const [slab, , , a, b] = stream;
      if (!slab || !a || !b) throw Error("Missing physical grade");
      const axis = profile.rotate ? 0 : 2;
      const deck = longitudinal(slab, axis),
        left = longitudinal(a, axis),
        right = longitudinal(b, axis);
      expect((deck.high - deck.low) * 1000).toBe(selection.demand.spanMm);
      expect([left.high, left.last]).toEqual([deck.low, deck.first]);
      expect([right.low, right.first]).toEqual([deck.high, deck.last]);
      for (const [i, g] of [left, right].entries()) {
        expect(g.width * 1000).toBe(selection.demand.upperWidthMm);
        const grade = (1000 * Math.abs(g.first - g.last)) / (g.high - g.low);
        expect(grade).toBeCloseTo(Number(selection.grades[i]), 6);
        expect(grade).toBeLessThanOrEqual(selection.demand.gradePermille);
      }
    }
    // Cold proof is exact recovery only; a child or a later revision
    // must not be able to re-select another pair on the same receipt.
    expect(await reviewThroughEnvelope(cold, id("again"), scope, signal)).toMatchObject({
      kind: "Rejected",
      reason: "Source",
    });
    expect(proof.plan.districts).toHaveLength(profile.apartments + profile.shops);
    expect(proof.asset).toEqual(journal.read().asset(owner));
    const construction = proof.asset.recipe.construction;
    expect(construction).toMatchObject({ routeConnect: { demand: selection.demand } });
    expect(proof.geometry.map((m) => m.id)).toEqual([
      "deck",
      "bearing.first",
      "bearing.last",
      "grounded.first",
      "grounded.last",
    ]);
  },
  45000,
);

it("pins a non-optimal real station exactly and never moves a blocked or too-steep pin", async () => {
  const { journal, demand } = await survey(cases[1], false, true, two);
  const input = { ...demand, station: [12, 7] as const };
  const station: [number, number] = [12, 7];
  const work = reviewThroughEnvelope(journal, id("locked"), { ...input, station }, signal);
  station[1] = 14;
  const result = await work;
  if (result.kind !== "Reviewed") throw Error(canonicalJson(result));
  expect(result.selection.demand).toEqual(input);
  expect(result.nominatedPairs).toBe(1);
  expect(result.selection.worst).toBeGreaterThan(130);
  const limited = await reviewThroughEnvelope(
    journal,
    id("too-steep"),
    { ...input, gradePermille: 125 },
    signal,
  );
  expect(limited).toMatchObject({ kind: "Rejected", reason: "NoVerifiedMatch" });
  const other = await reviewThroughEnvelope(
    journal,
    id("auto"),
    { ...open(input), spanMm: 16000, gradePermille: 125 },
    signal,
  );
  if (other.kind !== "Reviewed") throw Error("The other station must still be viable");
  expect(other.selection.demand.station).toEqual([12, 14]);
  expect(
    await reviewThroughEnvelope(journal, id("pin"), { ...input, station: [12, 10] }, signal),
  ).toMatchObject({ kind: "Rejected", reviews: 0 });
  expect(
    await reviewThroughEnvelope(journal, id("crosswise"), { ...open(input), lowerAxis: 0 }, signal),
  ).toMatchObject({ kind: "Rejected", reviews: 0 });
  expect(journal.head().revision).toBe(1);
}, 45000);

it("never interprets an invalid hard value or exhausted review limit as an unconstrained offer", async () => {
  const { journal, demand } = await survey(cases[0]);
  const base = journal.captureRootCheckpoint();
  const tried = await reviewThroughEnvelope(
    journal,
    id("budget"),
    { ...open(demand), spanMm: [8000, 16000] },
    signal,
    1,
  );
  expect(tried).toEqual({ kind: "Rejected", reason: "BudgetExceeded", reviews: 1 });
  for (const spanMm of [8100, [12000, 10000], [9000, 9750]] as const)
    expect(await reviewThroughEnvelope(journal, id("hard"), { ...demand, spanMm }, signal)).toEqual(
      { kind: "Rejected", reason: "Envelope", reviews: 0 },
    );
  const controller = new AbortController();
  const work = reviewThroughEnvelope(journal, id("abort"), open(demand), controller.signal);
  controller.abort();
  await expect(work).rejects.toMatchObject({ name: "AbortError" });
  const extra = { ...demand, unknown: 1 };
  expect(await reviewThroughEnvelope(journal, id("foreign"), extra, signal)).toMatchObject({
    kind: "Rejected",
    reason: "Envelope",
    reviews: 0,
  });
  expect(journal.captureRootCheckpoint()).toEqual(base);
}, 30000);
