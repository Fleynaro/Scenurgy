import { expect, it } from "vitest";
import {
  canonicalJson,
  parseDurableId,
  parseLocalId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { promenadeFrame, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierSide,
  planSiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { sidewalkFixtureCatalog } from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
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

const id = (name: string) => parseDurableId("walk-fixture-test:" + name, "");
const atY = ([x, y, z]: Vec3, dy: number): Vec3 => [x, y + dy, z];

it("physically publishes a fence and independent civic fixture in distinct empty signed pages, then defends cold custody", async () => {
  const signal = new AbortController().signal;
  const kit = await siteForLock(sidewalkFixtureCatalog),
    host = await sidewalkFixtureGeneration();
  const genesis = {
    catalog: sidewalkFixtureCatalog,
    world: id("world"),
    timeline: id("root"),
    seed: parseWorldSeed(11902),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(genesis);
  const box = { min: [-74, -34] as const, end: [-3, 47] as const };
  const sketch: SiteSketch = {
    size: 23,
    cellSize: 9,
    relief: 1.2,
    vegetation: 0.4,
    lakes: 0,
    rivers: 0,
    style: { hue: 192, period: 0.8, richness: 0.4 },
    items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
    links: [],
    samples: [],
    courses: [
      {
        id: "retained-public",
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
        count: [1, 1],
        promenade: [
          [-65, -18],
          [-13, -12],
        ],
      },
      { ...box, id: "residents", type: "built:MultiFamily", floors: [3, 7], count: [1, 1] },
    ],
  };
  const survey = await host.handle(journal, siteDraft(genesis, sketch), signal);
  if (survey.kind !== "Committed") throw Error(canonicalJson(survey));
  const before = journal.captureRootCheckpoint();
  const { request, plan } = await restoreSite(journal, undefined, kit);
  const region = planSiteFrontier(request, plan, kit.stock, kit);
  if (region.kind !== "Planned") throw Error("No verified signed district");
  const street = plan.blockStreets?.[0],
    basis = promenadeFrame(street?.promenade);
  if (!street || !basis) throw Error("No signed alignment");
  const stations = await openSidewalkRead(journal, signal);
  if (!stations) throw Error("No physical receiver");
  const profiles = [
    {
      role: parseLocalId("privacy-guard", ""),
      capability: "street-fixtures:Fence",
      clearWidthMm: 840,
    },
    {
      role: parseLocalId("time-display", ""),
      capability: "civic-fixtures:PublicClock",
      clearWidthMm: 850,
    },
  ];
  const placements: FixturePlacement[] = [];
  const pages = new Set<string>();
  for (const own of [...profiles].reverse()) {
    for (
      let along = basis.first + 4;
      along <= basis.last - 3 && !placements.some((p) => p.role === own.role);
      along++
    ) {
      const center =
        basis.start +
        ((along - basis.first) * (basis.end - basis.start)) / (basis.last - basis.first);
      for (const cross of [Math.round(center), Math.floor(center), Math.ceil(center)]) {
        const at: Cell = basis.axis === 0 ? [along, cross] : [cross, along];
        const page: Cell = [Math.floor(at[0] / frontierSide), Math.floor(at[1] / frontierSide)];
        if (pages.has(page.join(":")) || region.growth?.plots(page).length) continue;
        const sample = region.sample(...at);
        if (!sample.road || sample.port !== street.port) continue;
        for (const side of ["negative", "positive"] as const) {
          const address = { at, side, zone: street.zone };
          const receiver = await stations(address);
          if (!receiver?.freePageBytes || pages.has(receiver.source.page.join(":"))) continue;
          const p = { ...own, address, headroomMm: 2100, edgeInsetMm: 25, seed: 7219 };
          if (!receiver.measure(p)) continue;
          expect(region.growth?.plots(receiver.source.page)).toHaveLength(0);
          pages.add(receiver.source.page.join(":"));
          placements.push(p);
          break;
        }
        if (placements.some((p) => p.role === own.role)) break;
      }
    }
  }
  expect(placements).toHaveLength(2);
  const [a, b] = placements;
  if (!a || !b) throw Error("No eligible pair of signed pages");
  const selected = await Promise.all(
    placements.map(async (p) => (await stations(p.address))?.measure(p)),
  );
  const [aa, bb] = selected;
  if (!aa || !bb) throw Error("Lost metric scope");
  const boxes = [aa, bb].map(
    ({
      source: {
        pageOrigin: [x, z],
      },
      occupied,
    }) =>
      [x + occupied.min[0], z + occupied.min[2], x + occupied.max[0], z + occupied.max[2]] as const,
  );
  const demand: FixtureCommand = {
    bounds: {
      min: [
        Math.min(...boxes.map((v) => v[0])) - 4,
        Math.min(aa.pose.position[1], bb.pose.position[1]) - 2,
        Math.min(...boxes.map((v) => v[1])) - 4,
      ],
      max: [
        Math.max(...boxes.map((v) => v[2])) + 4,
        Math.max(aa.pose.position[1], bb.pose.position[1]) + 7,
        Math.max(...boxes.map((v) => v[3])) + 4,
      ],
    },
    placements: [b, a],
  };
  const draft = (name: string, d: FixtureCommand) =>
    canonicalJson(placeSidewalkFixtureDraft(journal.head(), id(name), d));
  // Even when each demand has valid support, they cannot spend the same single
  // owner slot. Lowering required clearance or overriding the pair cannot mint a slot.
  await expect(
    reviewSidewalkFixtures(
      journal,
      draft("same-page", { ...demand, placements: [a, { ...b, address: a.address }] }),
      signal,
    ),
  ).resolves.toBeUndefined();
  await expect(
    reviewSidewalkFixtures(
      journal,
      draft("outside-scope", { ...demand, bounds: { min: [0, -1, 0], max: [2, 5, 2] } }),
      signal,
    ),
  ).resolves.toBeUndefined();
  expect(journal.captureRootCheckpoint()).toStrictEqual(before);

  const accepted = draft("dressing", demand),
    review = await reviewSidewalkFixtures(journal, accepted, signal);
  if (!review) throw Error("Physical fixtures did not reach review");
  const result = await host.handle(journal, accepted, signal, review);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  expect(Object.keys(result.outcome.bindings).sort()).toEqual([a.role, b.role].sort());
  expect(journal.head().revision).toBe(2);
  expect(journal.batchAtRevision(2)?.events.map((e) => e.kind)).toEqual([
    "Entity.Genesis",
    "Asset.Bind",
    "Entity.Genesis",
    "Asset.Bind",
  ]);
  await expect(restoreSite(journal, undefined, kit)).rejects.toThrow(
    "Unverified external occupancy",
  );
  const archived = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(archived)).fork(id("continuation"));
  const proof = await restoreSidewalkFixtures(cold, signal);
  expect(proof?.map(({ asset }) => asset.recipe.outputType).sort()).toEqual([
    "civic-fixtures:Clock",
    "street-fixtures:Fence",
  ]);
  expect(cold.read().occupancy(aa.frame, 100).assets.length).toBe(
    journal.read().occupancy(aa.frame, 100).assets.length,
  );
  const fence = proof?.find(({ asset }) => asset.recipe.outputType === "street-fixtures:Fence");
  expect(fence?.measured.feet).toHaveLength(3);
  expect(proof?.map(({ measured }) => measured.source.page.join(":")).sort()).toEqual(
    [...pages].sort(),
  );
  await expect(
    restoreSidewalkFixtures(
      WorldJournal.replay(genesis, archived.batches, archived.head.writerEpoch),
      signal,
    ),
  ).resolves.toBeUndefined();
  expect(journal.captureRootCheckpoint()).toStrictEqual(archived);

  for (const row of proof ?? []) {
    const { asset, measured, chargedBytes } = row;
    expect(chargedBytes).toBeGreaterThan(0);
    expect(chargedBytes).toBeLessThan(3 * 1024 * 1024);
    const shape = buildFrontierBlock(region, measured.source.page).geometry;
    if (!shape) throw Error("Missing real indexed page");
    const surface = await readSiteSurfaces(
      shape,
      { size: frontierSide, cellSize: plan.cellSize, placed: [] },
      signal,
    );
    if (!surface) throw Error("Missing real native ground");
    expect(canonicalJson(asset)).toBe(canonicalJson(cold.read().asset(asset.owner)));
    for (const tier of [measured.native.near, measured.native.far]) {
      const r = (frontierSide * plan.cellSize) / 2;
      await withNativeContacts(
        {
          frame: asset.frame,
          covered: { min: [-r, -64, -r], max: [r, 256, r] },
          bodies: [
            ...surface.contacts.map(({ positions, indices }) => ({
              owner: measured.source.terrain,
              contact: { positions, indices },
            })),
            ...nativeBoxes(tier.construction, measured.pose, asset.owner),
          ],
          profile: { radius: 0.2, height: 2, maxDistance: 8, endpointError: 1e-5 },
        },
        ({ sweep, ray }) => {
          const [near, far] = measured.passage;
          for (const [from, to] of [
            [near, far],
            [far, near],
          ] as const)
            expect(sweep(atY(from, 1.25), atY(to, 1.25))).toMatchObject({ kind: "Clear" });
          for (const { point } of measured.feet)
            expect(ray(atY(point, 0.12), atY(point, -0.04)).kind).toBe("Hit");
        },
      );
    }
  }
}, 50000);
