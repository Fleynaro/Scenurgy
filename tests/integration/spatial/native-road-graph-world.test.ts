import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { offset, routeFrame, shift } from "@scenurgy/routes-pack/core";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import { siteAuthority, siteDraft, siteFrame } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import {
  loadRoadGraphSite,
  roadGraphCatalog,
} from "../../../apps/client/composition/site/native-road-graph.edition";
import {
  nativeRoadGraphGeneration,
  nativeRoadGraphSite,
  restoreRoadGraph,
  reviewRoadGraph,
} from "../../../apps/client/composition/transport/road-graph";
import {
  roadGraphDraft,
  type RoadGraphRequest,
} from "../../../apps/client/composition/transport/road-graph/contract";
import type { NativeOverpassDemand } from "../../../apps/client/composition/transport/native-overpass-contract";
import { withNativeContacts } from "../physics/native-contact-chamber";

const id = (label: string) => parseDurableId("joined-road-graph:" + label, "");
const role = (label: string) => parseLocalId(label, "");
const signal = new AbortController().signal;
const up = ([x, y, z]: Vec3, n: number): Vec3 => [x, y + n, z];

it("pins the independent semantic composition without replacing the stock editions", async () => {
  expect((await loadRoadGraphSite()).metadata.lock).toBe(roadGraphCatalog);
});

const variants = [
  {
    size: 20,
    pitch: 4.5,
    width: 2500,
    reflect: false,
    seed: 548901,
    names: ["trunk.alpha", "other-deck", "turn"],
  },
  {
    size: 19,
    pitch: 5.25,
    width: 2250,
    reflect: true,
    seed: 398222,
    names: ["high-west", "span-e", "ramp-west"],
  },
] as const;
type Variant = (typeof variants)[number];

async function site(v: Variant) {
  const host = await nativeRoadGraphGeneration();
  const genesis = {
    world: id("world-" + String(v.seed)),
    timeline: id("root"),
    catalog: roadGraphCatalog,
    seed: parseWorldSeed(v.seed),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(genesis);
  const xy = (x: number, z: number): Cell => (v.reflect ? [z, x] : [x, z]);
  const sketch: SiteSketch = {
    size: v.size,
    cellSize: v.pitch,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [],
    style: { period: 0.62, richness: 0.2, hue: 195 },
    courses: [
      { id: "independent-lower-one", layer: "road", vertices: [xy(2, 5), xy(8, 5)] },
      { id: "independent-lower-two", layer: "road", vertices: [xy(10, 7), xy(10, 13)] },
      ...(v.reflect
        ? [{ id: "local-third-main", layer: "road" as const, vertices: [xy(14, 2), xy(14, 8)] }]
        : []),
    ],
  };
  const survey = await host.handle(world, siteDraft(genesis, sketch), signal);
  if (survey.kind !== "Committed") throw Error(canonicalJson(survey));
  const settings = (n: 0 | 1 | 2): NativeOverpassDemand => ({
    station: n === 0 ? xy(5, 5) : n === 1 ? xy(10, 10) : xy(14, 5),
    lowerAxis: (n === 0 ? 0 : 1) ^ Number(v.reflect) ? 1 : 0,
    lowerWidthMm: 2000,
    lowerReachMm: 3750,
    lowerHeadroomMm: 3500,
    upperWidthMm: v.width,
    upperHeadroomMm: 2500,
    spanMm: 12000,
    slabMm: 375,
    riseMm: n === 0 ? 4000 : 4750,
  });
  const [a, b, link] = v.names.map(role);
  if (!a || !b || !link) throw Error("Missing test demand");
  // The same ordinary command asks for capabilities, not stage commands or
  // chosen geometry. Test order deliberately declares the consumer first.
  const demand = {
    scope: { min: [-30, -1, -30], max: [36, 9, 36] },
    roles: [
      {
        kind: "curved",
        id: link,
        from: a,
        into: b,
        outgoing: "auto",
        incoming: v.reflect ? "negative" : "auto",
        settings: { gradePermille: 100, minInsideRadiusMm: 10000, headroomMm: 2500, depthMm: 375 },
      },
      { kind: "elevated", id: b, settings: settings(1) },
      ...(v.reflect
        ? [{ kind: "elevated" as const, id: role("extra"), settings: settings(2) }]
        : []),
      { kind: "elevated", id: a, settings: settings(0) },
    ],
  } satisfies RoadGraphRequest;
  const beneath = [settings(0), settings(1)].map(({ station: [x, z], lowerAxis }) => ({
    point: [(x + 0.5 - v.size / 2) * v.pitch, 0, (z + 0.5 - v.size / 2) * v.pitch] as const,
    forward: lowerAxis === 0 ? ([1, 0, 0] as const) : ([0, 0, 1] as const),
  }));
  return { world, host, genesis, demand, a, b, link, beneath };
}

it.each(variants)(
  "commits the elevated and curved graph together and drives both directions, $pitch m",
  async (v) => {
    const { world, genesis, host, demand, a, b, link, beneath } = await site(v);
    const before = world.captureRootCheckpoint();
    const initial = world.read().occupancy(siteFrame, 10).assets;
    expect(initial).toHaveLength(1);
    const raw = canonicalJson(roadGraphDraft(world.head(), id("ordinary-request"), demand));
    const approved = await reviewRoadGraph(world, raw, signal);
    if (!approved) throw Error("No composed road graph review for " + String(v.pitch));
    expect(world.captureRootCheckpoint()).toStrictEqual(before);
    const answer = await host.handle(world, raw, signal, approved);
    if (answer.kind !== "Committed") throw Error(canonicalJson(answer));
    const saved = world.captureRootCheckpoint(),
      batch = world.batchAtRevision(2);
    expect(saved.head.revision).toBe(2);
    expect(batch?.events.map(({ kind }) => kind).filter((k) => k === "Asset.Bind")).toHaveLength(
      demand.roles.length,
    );
    expect(batch?.events.filter(({ kind }) => kind === "Constraint.Append")).toHaveLength(1);
    expect(Object.keys(answer.outcome.bindings)).toHaveLength(demand.roles.length);
    for (const owner of Object.values(answer.outcome.bindings))
      expect(world.birthBatch(owner)).toBe(batch);
    for (const asset of initial) expect(world.read().asset(asset.owner)).toBe(asset);

    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const fork = cold.fork(id("continue"));
    const reconstructed = await restoreRoadGraph(fork, signal);
    if (!reconstructed) throw Error("No physically proven cold graph");
    const entrance = reconstructed.geometry.get(a),
      exit = reconstructed.geometry.get(b),
      turn = reconstructed.geometry.get(link);
    if (entrance?.kind !== "elevated" || exit?.kind !== "elevated" || turn?.kind !== "curve")
      throw Error("Missing graph role");
    const { proof } = turn;
    expect(entrance.deck.cuts.positive.widthMm).toBe(v.width);
    expect(exit.deck.cuts.negative.headroomMm).toBe(2500);
    expect(proof.result.gradePermille).toBeGreaterThan(30);
    expect(proof.result.gradePermille).toBeLessThan(100);
    expect(proof.path.bend).toBe(v.reflect ? -90 : 90);
    expect(proof.road.id).toBe(answer.outcome.bindings[link]);
    for (const stream of ["geometry", "collision"] as const) {
      await withNativeContacts(
        {
          frame: siteFrame,
          covered: { min: [-48, -2, -48], max: [48, 15, 48] },
          bodies: [
            ...[...proof.old, proof.road, proof.bed].flatMap((body) =>
              body[stream].map((contact) => ({ owner: body.id, contact })),
            ),
            {
              owner: reconstructed.terrain.owner,
              contact: reconstructed.source.sheets.path[stream],
            },
          ],
          profile: { radius: 0.2, height: 2.5, maxDistance: 6, endpointError: 1e-5 },
        },
        ({ ray, sweep }) => {
          const start = routeFrame(proof.path, 0),
            end = routeFrame(proof.path, 1);
          for (const { point, forward } of beneath) {
            expect(ray(up(point, 0.7), up(point, -0.2))).toMatchObject({
              kind: "Hit",
              owner: reconstructed.terrain.owner,
            });
            expect(ray(up(point, 0.2), up(point, 3.5))).toMatchObject({ kind: "Miss" });
            const a = shift(point, forward, -1.25),
              b = shift(point, forward, 1.25);
            expect(sweep(up(a, 1.48), up(b, 1.48))).toMatchObject({ kind: "Clear" });
          }
          for (const lateral of [-0.31, 0, 0.31]) {
            const u = (lateral * v.width) / 1000;
            const first = shift(offset(start, u), start.forward, -1.1);
            const last = shift(offset(end, u), end.forward, 1.1);
            expect(ray(up(first, 0.6), up(first, -0.15))).toMatchObject({
              kind: "Hit",
              owner: entrance.deck.owner,
            });
            expect(ray(up(last, 0.6), up(last, -0.15))).toMatchObject({
              kind: "Hit",
              owner: exit.deck.owner,
            });
            const route = [
              first,
              ...Array.from({ length: 37 }, (_, i) => offset(routeFrame(proof.path, i / 36), u)),
              last,
            ];
            for (const p of route.slice(2, -2)) {
              expect(ray(up(p, 0.7), up(p, -0.13))).toMatchObject({
                kind: "Hit",
                owner: proof.road.id,
              });
            }
            for (const order of [route, [...route].reverse()])
              for (let k = 1; k < order.length; k++) {
                const a = order[k - 1],
                  b = order[k];
                if (!a || !b) throw Error("Unexpected test gap");
                expect(sweep(up(a, 1.48), up(b, 1.48))).toMatchObject({ kind: "Clear" });
              }
          }
        },
      );
    }
    expect(cold.captureRootCheckpoint()).toStrictEqual(saved);
  },
  40_000,
);

it("withholds every deck as well as the connector when the joint grade cannot fit", async () => {
  const { world, host, demand } = await site(variants[0]);
  const start = world.snapshot();
  const invalid: RoadGraphRequest = {
    ...demand,
    roles: demand.roles.map((r) =>
      r.kind === "elevated" ? r : { ...r, settings: { ...r.settings, gradePermille: 20 } },
    ),
  };
  const raw = canonicalJson(roadGraphDraft(start.head, id("deny-all"), invalid));
  const kit = await nativeRoadGraphSite();
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(start.head, kit)).admit(
    raw,
  );
  if (admitted.kind !== "Admitted") throw Error("Hard graph is syntactically valid");
  expect(await reviewRoadGraph(world, raw, signal)).toBeUndefined();
  expect(await host.handle(world, raw, signal, { ...start, hash: admitted.hash })).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(world.read()).toBe(start.view);
  expect(world.head().revision).toBe(1);
  expect(world.read().occupancy(siteFrame, 10).assets).toHaveLength(1);
}, 30_000);

it("does not double-spend a physical terminal on two required links", async () => {
  const { world, host, demand } = await site(variants[0]);
  const start = world.snapshot(),
    link = demand.roles.find((row) => row.kind === "curved");
  if (!link) throw Error("Expected one usable curve capability");
  const invalid: RoadGraphRequest = {
    ...demand,
    roles: [...demand.roles, { ...link, id: role("competing-link") }],
  };
  const raw = canonicalJson(roadGraphDraft(start.head, id("double-owned-cut"), invalid));
  const kit = await nativeRoadGraphSite();
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(start.head, kit)).admit(
    raw,
  );
  if (admitted.kind !== "Admitted") throw Error("Two separate logical roles have valid syntax");
  expect(await reviewRoadGraph(world, raw, signal)).toBeUndefined();
  expect(await host.handle(world, raw, signal, { ...start, hash: admitted.hash })).toMatchObject({
    kind: "Unresolved",
  });
  expect(world.read()).toBe(start.view);
  expect(world.head().revision).toBe(1);
  expect(world.read().occupancy(siteFrame, 10).assets).toHaveLength(1);
}, 30_000);
