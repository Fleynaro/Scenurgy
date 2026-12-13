import { expect, it } from "vitest";
import {
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
  promenadeFrame,
  visitPad,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { sidewalkVergeCatalog } from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  reviewSidewalkFixtures,
  restoreSidewalkFixtures,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import {
  placeSidewalkFixtureDraft,
  type FixtureCommand,
  type FixturePlacement,
} from "../../../apps/client/composition/transport/sidewalk-fixtures/contract";
import { openSidewalkRead } from "../../../apps/client/composition/transport/sidewalk-receiver";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { nativeBoxes } from "./signed-fixture-native";
import { inspectOrdinaryCompanionContinue } from "./signed-companion-continue";

const id = (s: string) => parseDurableId("signed-verge-test:" + s, "");
const top = ([x, y, z]: Vec3, dy: number): Vec3 => [x, y + dy, z];
const axes = [0, 1, 2] as const;

it("publishes alternative native verge providers with both commissioned walks intact", async () => {
  const signal = new AbortController().signal;
  const [kit, host] = await Promise.all([
    siteForLock(sidewalkVergeCatalog),
    sidewalkFixtureGeneration(),
  ]);
  const genesis = {
    catalog: sidewalkVergeCatalog,
    world: parseDurableId("player:world-12345678-0000-4000-8000-0123456789ab", ""),
    timeline: parseDurableId("player:root-12345678-0000-4000-8000-0123456789ab", ""),
    seed: parseWorldSeed(1627),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const survey = new WorldJournal(genesis);
  const box = { min: [-70, -31] as const, end: [-4, 45] as const };
  const input: SiteSketch = {
    size: 23,
    cellSize: 7.5,
    relief: 0,
    vegetation: 0.1,
    lakes: 0,
    rivers: 0,
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    links: [],
    samples: [],
    style: { period: 0.75, hue: 192, richness: 0.4 },
    courses: [
      {
        id: "road",
        layer: "road",
        vertices: [
          [0, 11],
          [22, 11],
        ],
      },
    ],
    frontages: [
      {
        ...box,
        id: "homes",
        type: "built:Dwelling",
        floors: [1, 2],
        count: [4, 4],
        promenade: [
          [-50, -19],
          [-10, -13],
        ],
      },
      {
        ...box,
        id: "residents",
        type: "built:MultiFamily",
        floors: [3, 7],
        count: [4, 4],
        walkWidth: 1.18,
        subdivide: true,
      },
    ],
  };
  const initial = await host.handle(survey, siteDraft(genesis, input), signal);
  if (initial.kind !== "Committed") throw Error(canonicalJson(initial));
  const source = survey.captureRootCheckpoint();
  const { request, plan } = await restoreSite(survey, undefined, kit);
  expect(plan.districts).toHaveLength(8);
  const field = planSiteFrontier(request, plan, kit.stock, kit),
    street = plan.blockStreets?.[0],
    frame = promenadeFrame(street?.promenade);
  if (field.kind !== "Planned" || !street || !frame)
    throw Error("Missing authorized compact promenade");
  expect(street.walkWidth).toBe(1.18);
  const candidates = await openSidewalkRead(survey, signal);
  if (!candidates) throw Error("Missing signed native materializations");
  const profiles = [
    {
      role: parseLocalId("privacy-panel", ""),
      capability: "street-fixtures:Fence",
      widthMm: 400,
      output: "street-fixtures:Fence",
      feet: 3,
    },
    {
      role: parseLocalId("clock", ""),
      capability: "civic-fixtures:PublicClock",
      widthMm: 650,
      output: "civic-fixtures:Clock",
      feet: 1,
    },
  ];
  let selected;
  // Locate a genuine common slot below the chart's page cap. One review may
  // choose it; two providers are proved as alternatives, not stacked owners.
  for (let along = frame.last - 3; along >= frame.first + 3; along--) {
    const across = Math.round(frame.start + ((along - frame.first - 2) * frame.rise) / frame.run);
    const at: Cell = frame.axis === 0 ? [along, across] : [across, along];
    const page: Cell = [Math.floor(at[0] / frontierSide), Math.floor(at[1] / frontierSide)];
    if (
      field.growth?.plots(page).length ||
      plan.districts?.some(
        ({ item, front }) =>
          (front[0] === at[0] && front[1] === at[1]) ||
          !visitPad(item, (x, z) => x !== at[0] || z !== at[1]),
      )
    )
      continue;
    for (const side of ["negative", "positive"] as const) {
      const address = { zone: street.zone, at, side };
      const lease = await candidates(address);
      if (!lease?.freePageBytes) continue;
      const options = profiles.map((profile) => {
        const placement: FixturePlacement = {
          role: profile.role,
          capability: profile.capability,
          address,
          seed: 7219,
          clearWidthMm: 1180,
          headroomMm: 2150,
          edgeInsetMm: 25,
          verge: { widthMm: profile.widthMm, gapMm: 20 },
        };
        const measured = lease.measure(placement);
        return { profile, placement, measured };
      });
      if (options.every(({ measured }) => measured?.vergeEvidence)) {
        selected = { options, lease };
        break;
      }
    }
    if (selected) break;
  }
  if (!selected) throw Error("No genuine common dry stock slot in the signed city");
  expect(selected.options).toHaveLength(2);
  const known = buildFrontierBlock(field, selected.lease.source.page).geometry;
  if (!known) throw Error("No original indexed page");
  const native = await readSiteSurfaces(
    known,
    { size: frontierSide, cellSize: plan.cellSize, placed: [] },
    signal,
  );
  if (!native) throw Error("Missing original native materialization");
  for (const { profile, placement, measured } of selected.options) {
    if (!measured?.vergeBounds) throw Error("Incomplete rated verge");
    const {
      source: {
        pageOrigin: [x, z],
      },
    } = measured;
    // Each alternative starts at the same immutable, independently replayed
    // root. No alternative in one run authorizes an extra owner in the other.
    const live = WorldJournal.recover(genesis, structuredClone(source));
    const volumes = [measured.vergeBounds, measured.clearance, measured.oppositeClearance];
    const corner = (mode: "min" | "max"): Vec3 => {
      const f = mode === "min" ? Math.min : Math.max,
        margin = mode === "min" ? -0.15 : 0.15;
      const coord = (d: 0 | 1 | 2) => f(...volumes.map((box) => box[mode][d])) + margin;
      return [x + coord(0), coord(1), z + coord(2)];
    };
    const bounds = { min: corner("min"), max: corner("max") };
    const demand: FixtureCommand = { bounds, placements: [placement] };
    const draft = (k: string, inset: FixtureCommand) =>
      canonicalJson(placeSidewalkFixtureDraft(live.head(), id(k + "." + profile.role), inset));
    const pavedOnly = { ...placement };
    delete pavedOnly.verge;
    expect(selected.lease.measure(pavedOnly)).toBeUndefined();
    expect(selected.lease.measure({ ...placement, clearWidthMm: 1181 })).toBeUndefined();
    await expect(
      reviewSidewalkFixtures(
        live,
        draft("oversize", {
          ...demand,
          placements: [{ ...placement, verge: { widthMm: 1800, gapMm: 600 } }],
        }),
        signal,
      ),
    ).resolves.toBeUndefined();
    expect(live.captureRootCheckpoint()).toStrictEqual(source);
    const command = draft("approved", demand);
    const reviewed = await reviewSidewalkFixtures(live, command, signal);
    if (!reviewed) throw Error("Exact prepared pad did not reach review for " + profile.role);
    const result = await host.handle(live, command, signal, reviewed);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const saved = live.captureRootCheckpoint();
    if (profile.output === "street-fixtures:Fence") await inspectOrdinaryCompanionContinue(saved);
    const cold = WorldJournal.recover(genesis, structuredClone(saved)).fork(
      id("continue." + profile.role),
    );
    const output = await restoreSidewalkFixtures(cold, signal);
    const row = output?.[0];
    if (!row?.measured.oppositePassage) throw Error("Exact native cold read unavailable");
    expect(output).toHaveLength(1);
    expect(row.asset.recipe.outputType).toBe(profile.output);
    expect(row.measured.feet).toHaveLength(profile.feet);
    expect(row.measured.widthM).toBe(1.18);
    expect(saved.batches[0]).toStrictEqual(source.batches[0]);
    const stored = cold.read().asset(row.asset.owner);
    if (!stored) throw Error("Missing exact World occupant");
    expect(canonicalJson(stored)).toBe(canonicalJson(row.asset));
    const actualPose = {
      ...stored.pose,
      position: [
        stored.pose.position[0] - x,
        stored.pose.position[1],
        stored.pose.position[2] - z,
      ] as Vec3,
    };
    const radius = (frontierSide * plan.cellSize) / 2;
    for (const tier of [row.measured.native.near, row.measured.native.far]) {
      await withNativeContacts(
        {
          frame: stored.frame,
          covered: { min: [-radius, -64, -radius], max: [radius, 256, radius] },
          bodies: [
            ...native.contacts.map(({ positions, indices }) => ({
              owner: row.measured.source.terrain,
              contact: { positions, indices },
            })),
            ...nativeBoxes(tier.construction, actualPose, stored.owner),
          ],
          profile: { radius: 0.24, height: 2, maxDistance: 7, endpointError: 1e-5 },
        },
        ({ sweep, ray }) => {
          for (const walkway of [row.measured.passage, row.measured.oppositePassage]) {
            if (!walkway) throw Error("Missing full walking width on one side");
            const [a, b] = walkway;
            expect(sweep(top(a, 1.24), top(b, 1.24))).toMatchObject({ kind: "Clear" });
            expect(sweep(top(b, 1.24), top(a, 1.24))).toMatchObject({ kind: "Clear" });
          }
          for (const { point } of row.measured.feet) {
            const hit = ray(top(point, 0.11), top(point, -0.04));
            expect(hit.kind).toBe("Hit");
            if (hit.kind === "Hit" && hit.owner === row.measured.source.terrain)
              expect(axes.every((axis) => Math.abs(point[axis] - hit.position[axis]) < 0.002)).toBe(
                true,
              );
          }
        },
      );
    }
  }
  expect(survey.captureRootCheckpoint()).toStrictEqual(source);
}, 65000);
