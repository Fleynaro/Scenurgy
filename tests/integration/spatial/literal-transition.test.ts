import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import {
  buildLiteralRoadTransition,
  verifyLiteralRoadTransition,
  type LiteralTransitionRequest,
  type LiteralTransitionSurvey,
} from "@scenurgy/settlement-pack/transport/literal-transition";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import {
  discoverInstalledRoadOutlets,
  openInstalledRoadOutlet,
} from "../../../apps/client/composition/road-sources";
import { roadPageSite } from "../../../apps/client/composition/site-installation";

const id = (value: string) => parseDurableId("literal-road:" + value, "");
const signal = new AbortController().signal;
const profiles = [
  { seed: 1148021, pitch: 6.25, axis: 2, sign: 1 },
  { seed: 3907221, pitch: 7.5, axis: 0, sign: -1 },
] as const;
type Profile = (typeof profiles)[number];

/** @param p - Different exact sites, orientations and pitches.
 * @returns A real installed road issue, never a manufactured rim or altered pavement. */
async function site(p: Profile) {
  const kit = await roadPageSite();
  const genesis = {
    world: id("world"),
    timeline: id("timeline"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(p.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const draft: SiteSketch = {
    size: 19,
    cellSize: p.pitch,
    style: { hue: 128, period: 0.4, richness: 0.5 },
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    samples: [],
    items: [],
    links: [],
    courses: [
      {
        id: "local-drive",
        layer: "road",
        vertices:
          p.axis === 0
            ? [
                [18, 8],
                [13, 8],
              ]
            : [
                [8, 0],
                [8, 5],
              ],
      },
    ],
  };
  const generator = await siteGeneration(journal, undefined, { installation: kit });
  const result = await generator.handle(canonicalJson(siteDraft(genesis, draft)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const listed = await discoverInstalledRoadOutlets(journal, signal);
  if (listed.kind !== "Discovered" || !listed.outlets[0])
    throw Error("Missing genuinely signed outlet");
  const opened = await openInstalledRoadOutlet(journal, listed.outlets[0], signal);
  if (opened.kind !== "Ready") throw Error(opened.reason);
  const checkpoint = journal.captureRootCheckpoint();
  return { source: opened.source, checkpoint, journal, genesis };
}

/** @param p - Direction from known cul-de-sac into the new stock.
 * @param from - Exact original measured end, in frame metres.
 * @param frame - Existing owner frame. @returns An aligned new station and independent real deck. */
function next(
  p: Pick<Profile, "axis" | "sign">,
  from: Vec3,
  frame: LiteralTransitionRequest["frame"],
) {
  const toMm: [number, number, number] = [from[0] * 1000, 125, from[2] * 1000];
  toMm[p.axis] = p.sign * Math.ceil((p.sign * toMm[p.axis] + 1500) / 125) * 125;
  const toEnd: [number, number, number] = [...toMm];
  toEnd[p.axis] += p.sign * 2500;
  const request: LiteralTransitionRequest = {
    owner: id("splice"),
    frame,
    fromM: from,
    toMm,
    widthMm: 1000,
    gradePermille: 120,
    headroomMm: 3000,
    bedM: 0,
  };
  const to = {
    id: id("higher-road"),
    ...buildPlanarRoadDeck({
      frame,
      fromMm: toMm,
      toMm: toEnd,
      widthMm: 1000,
      thicknessMm: 125,
    }),
  };
  return { request, to };
}

it.each(profiles)(
  "joins the actual unrounded free road at $pitch m pitch about axis $axis",
  async (p) => {
    const { source, journal, checkpoint, genesis } = await site(p);
    const pavement = source.surface(source.owner, "path");
    const soil = source.surface(source.owner, "ground");
    if (pavement.kind !== "Surface" || soil.kind !== "Surface")
      throw Error("Missing original prepared surfaces");
    const cross = p.axis === 0 ? 2 : 0;
    const middle = -p.pitch;
    let tip: Vec3 | undefined;
    // Follow indexed real paving inward to its terminal. The signed mouth is
    // the opposite end of this drive. Do not use the declared road endpoint or
    // the signed mouth to manufacture a free contact.
    for (const corner of pavement.geometry.indices) {
      const x = pavement.geometry.positions[3 * corner],
        y = pavement.geometry.positions[3 * corner + 1],
        z = pavement.geometry.positions[3 * corner + 2];
      if (x === undefined || y === undefined || z === undefined) throw Error("Broken indices");
      const v: Vec3 = [x, y, z];
      if (Math.abs(v[cross] - middle) > p.pitch / 3) continue;
      if (!tip || p.sign * v[p.axis] > p.sign * tip[p.axis]) tip = v;
    }
    if (!tip) throw Error("No actual indexed pavement terminal");
    const from: Vec3 = p.axis === 0 ? [tip[0], tip[1], middle] : [middle, tip[1], tip[2]];
    expect(from[1] * 8).not.toBe(Math.trunc(from[1] * 8));
    const { request, to } = next(p, from, pavement.frame);
    const survey: LiteralTransitionSurvey = { from: pavement, to, foundation: soil, obstacles: [] };
    const built = buildLiteralRoadTransition(request, survey, signal);
    if (built.kind !== "Verified") throw Error(canonicalJson({ built, from, to: request.toMm }));
    expect(built.stock.geometry.positions).toContain(from[1]);
    expect(built.stock.collision.positions).toContain(from[1]);
    expect(built.stock.geometry.indices).not.toEqual(built.stock.collision.indices);
    expect(verifyLiteralRoadTransition(request, survey, built.stock, signal)).toMatchObject({
      kind: "Verified",
    });
    const recovered = WorldJournal.recover(genesis, structuredClone(checkpoint));
    const nominated = await discoverInstalledRoadOutlets(recovered, signal);
    if (nominated.kind !== "Discovered" || !nominated.outlets[0])
      throw Error("Missing restored site");
    const reopened = await openInstalledRoadOutlet(recovered, nominated.outlets[0], signal);
    if (reopened.kind !== "Ready") throw Error(reopened.reason);
    const oldAgain = reopened.source.surface(reopened.source.owner, "path");
    const soilAgain = reopened.source.surface(reopened.source.owner, "ground");
    if (oldAgain.kind !== "Surface" || soilAgain.kind !== "Surface")
      throw Error("Missing cold indexed stock");
    expect(
      verifyLiteralRoadTransition(
        request,
        { ...survey, from: oldAgain, foundation: soilAgain },
        built.stock,
        signal,
      ),
    ).toMatchObject({ kind: "Verified" });

    const badOld = pavement.collision.positions.slice();
    for (let i = 0; i < badOld.length; i += 3)
      if (badOld[i + p.axis] === from[p.axis]) badOld[i + 1] = Math.fround(from[1] + 2 ** -22);
    expect(
      buildLiteralRoadTransition(
        request,
        {
          ...survey,
          from: { ...pavement, collision: { ...pavement.collision, positions: badOld } },
        },
        signal,
      ),
    ).toEqual({ kind: "Rejected", reason: "Gap", stream: "collision" });
    expect(
      verifyLiteralRoadTransition(
        request,
        survey,
        {
          ...built.stock,
          collision: { ...built.stock.collision, indices: built.stock.collision.indices.slice(3) },
        },
        signal,
      ),
    ).toEqual({ kind: "Rejected", reason: "Mesh", stream: "collision" });

    const slumpedSoil = soil.collision.positions.map((n, at) => (at % 3 === 1 ? n - 0.125 : n));
    expect(
      buildLiteralRoadTransition(
        request,
        {
          ...survey,
          foundation: { ...soil, collision: { ...soil.collision, positions: slumpedSoil } },
        },
        signal,
      ),
    ).toEqual({ kind: "Unknown", reason: "Incomplete", stream: "collision" });
    expect(buildLiteralRoadTransition({ ...request, gradePermille: 1 }, survey, signal)).toEqual({
      kind: "Rejected",
      reason: "Grade",
    });
    expect(
      buildLiteralRoadTransition(request, { from: pavement, to, foundation: soil }, signal),
    ).toEqual({ kind: "Unknown", reason: "Incomplete" });
    const outside: [number, number, number] = [...request.toMm];
    outside[cross] += 125;
    expect(buildLiteralRoadTransition({ ...request, toMm: outside }, survey, signal)).toEqual({
      kind: "Unknown",
      reason: "Unsupported",
    });
    const firstMm: [number, number, number] = [...request.toMm];
    const lastMm: [number, number, number] = [...request.toMm];
    firstMm[1] = lastMm[1] = 3500;
    firstMm[p.axis] = p.sign * (Math.floor(p.sign * from[p.axis] * 8) * 125 - 500);
    lastMm[p.axis] += p.sign * 500;
    const enclosingOwner = {
      id: id("closed-foreign-stock"),
      ...buildPlanarRoadDeck({
        frame: request.frame,
        fromMm: firstMm,
        toMm: lastMm,
        widthMm: 2500,
        thicknessMm: 4000,
      }),
    };
    // No enclosure face intersects the small inside prism. It is still not free space.
    expect(
      buildLiteralRoadTransition(request, { ...survey, obstacles: [enclosingOwner] }, signal),
    ).toEqual({ kind: "Unknown", reason: "Incomplete", stream: "geometry" });
    expect(journal.captureRootCheckpoint()).toEqual(checkpoint);
  },
);

it.each(profiles)(
  "does not place new stock in the forward half of a genuine signed mouth ($pitch)",
  async (p) => {
    const { source } = await site(p);
    const paving = source.surface(source.landId, "path");
    const soil = source.surface(source.landId, "ground");
    if (paving.kind !== "Surface" || soil.kind !== "Surface") throw Error("Missing signed page");
    const at = source.mouth.exteriorRim[1];
    const dir = -p.sign as -1 | 1;
    const { request, to } = next({ axis: p.axis, sign: dir }, at, paving.frame);
    expect(
      buildLiteralRoadTransition(
        request,
        { from: paving, to, foundation: soil, obstacles: [] },
        signal,
      ),
    ).toEqual({ kind: "Rejected", reason: "Overlap", stream: "geometry" });
  },
);
