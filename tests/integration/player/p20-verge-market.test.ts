import { assert, expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, NativeGroundBuild, SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  supportsDryApproaches,
  verifyFrontierStock,
  type SiteFrontier,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteContext,
  siteDraft,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { fencePassage, inspectFenceOpening } from "@scenurgy/streetscape-pack/site-gate";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldJournal, type WorldHead } from "@scenurgy/world";
import {
  sidewalkFenceCatalog,
  sidewalkUtilityVergeCatalog,
  sidewalkVergeGroupCatalog,
} from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedSidewalkVerge,
  exportSidewalkVergeProposal,
  reviewSelectedSidewalkVerge,
  reviewSidewalkFixtures,
  restoreSidewalkFixtures,
  sidewalkFixtureGeneration,
} from "../../../apps/client/composition/transport/sidewalk-fixtures";
import { placeSidewalkFixtureDraft } from "../../../apps/client/composition/transport/sidewalk-fixtures/contract";
import { readPlayerSiteCompanions } from "../../../apps/client/player/capabilities/site.player";
import {
  planCompanionField,
  prepareCompanionPage,
} from "../../../apps/client/rendering/site/companion-page";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts, type ChamberBody } from "../physics/native-contact-chamber";
import { inspectMetricFront } from "../settlement/street-fronts";
import { continueSaved } from "../spatial/signed-companion-continue";
import { selectSidewalkVerge } from "../../../apps/client/composition/transport/sidewalk-fixtures/selection";
import {
  openSidewalkRead,
  type SidewalkMeasurement,
} from "../../../apps/client/composition/transport/sidewalk-receiver";

const box = { min: [-70, -31] as const, end: [-4, 45] as const };
const style = { period: 0.8, hue: 192, richness: 0.4 };
const demand = [
  { id: "cottages", type: "built:Dwelling", floors: [1, 1], count: [2, 2] },
  {
    id: "residents",
    type: "built:MultiFamily",
    floors: [4, 4],
    count: [3, 3],
    walkWidth: 1.18,
    subdivide: true,
  },
  {
    id: "market",
    type: "built:Retail",
    floors: [2, 2],
    count: [1, 1],
    style: { period: 0.22, hue: 32, richness: 0.72 },
  },
] as const;
const sketch: SiteSketch = {
  size: 23,
  cellSize: 7.5,
  relief: 1.2,
  vegetation: 0.22,
  rivers: 0,
  lakes: 0,
  style,
  items: [{ id: "trunk-beacon", form: "lamp", pin: [2, 6] }],
  links: [],
  samples: [],
  courses: [
    {
      id: "old-public-road",
      layer: "road",
      vertices: [
        [0, 11],
        [22, 11],
      ],
    },
  ],
  frontages: demand.map((row, i) => ({
    ...box,
    ...row,
    ...(i === 0 && {
      promenade: [
        [-65, -18],
        [-13, -12],
      ] as const,
    }),
  })),
};
const signal = new AbortController().signal;
async function originate(catalog: string, input = sketch, seed = 11902) {
  const kit = await siteForLock(catalog);
  const host = await sidewalkFixtureGeneration();
  const context = allocatePlayerDraft(parseWorldSeed(seed), "8ab1d21e-a584-4e08-aa72-e7df21d8374c");
  const genesis = {
    ...context.identity,
    seed: context.seed,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(genesis);
  const result = await host.handle(world, siteDraft(genesis, input), signal);
  assert(result.kind === "Committed", canonicalJson(result));
  const { plan, request } = await restoreSite(world, undefined, kit);
  expect(plan.districts).toHaveLength(6);
  expect(new Set(plan.districts?.map(({ item }) => item.form))).toEqual(
    new Set(["built:Dwelling", "built:Apartments", "built:Shop"]),
  );
  const street = plan.blockStreets?.[0];
  assert(street?.walkWidth === 1.18);
  return { kit, world, genesis, plan, request, street };
}

type Reopened = NonNullable<Awaited<ReturnType<typeof restoreSidewalkFixtures>>>;
const pageOf = ([x, z]: Cell): Cell => [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
const above = ([x, y, z]: Vec3, meters: number): Vec3 => [x, y + meters, z];
const seating = { maxDistance: 30, endpointError: 1e-5, radius: 0.24, height: 2 };

function points(
  positions: Float32Array,
  indices: Uint16Array | Uint32Array,
  first: number,
): Vec3[] {
  return [0, 1, 2].map((n): Vec3 => {
    const k = 3 * Number(indices[first + n]);
    return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])];
  });
}
const mean = (a: readonly Vec3[]): Vec3 => {
  const sum = a.reduce(([x, y, z], p): Vec3 => [x + p[0], y + p[1], z + p[2]], [0, 0, 0]);
  return [sum[0] / a.length, sum[1] / a.length, sum[2] / a.length];
};

/** Sample the visible apron triangles independently of the native collider
 * run. A physically raised, detached or imaginary doorstep cannot pass
 * the cooked ray read, even if its catalogue reports a compatible port. */
function marketApron(mesh: SiteGeometry, owner: string) {
  return mesh.batches.flatMap(({ positions, indices, parts }) =>
    parts.flatMap((run) => {
      if (run.owner !== owner || run.part !== "frontage.walk") return [];
      return Array.from({ length: run.faceCount }, (_, k) =>
        mean(points(positions, indices, 3 * (run.firstFace + k))),
      );
    }),
  );
}

/** Point on the real highest horizontal contact face, not a center of an
 * object's declared footprint or an arbitrary overlapped solver anchor. */
function topFace({ positions, indices }: ChamberBody["contact"]): Vec3 {
  let top: Vec3 | undefined;
  for (let i = 0; i < indices.length; i += 3) {
    const p = points(positions, indices, i);
    const [a, b, c] = p;
    assert(a && b && c);
    const area = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
    if (
      Math.abs(area) > 1e-6 &&
      Math.max(Math.abs(b[1] - a[1]), Math.abs(c[1] - a[1])) < 1e-5 &&
      (!top || a[1] > top[1])
    )
      top = mean(p);
  }
  assert(top);
  return top;
}

/** Read physically authored apron and fixture contact in the same native
 * chamber. Rebase all original pages to the market's local reference;
 * only the tier of the display changes the indexed fixture staging. */
async function probeMixed(
  field: SiteFrontier,
  market: StreetPlot,
  terrainOwner: ReturnType<typeof parseDurableId>,
  fixtures: Reopened,
) {
  const marketPage = pageOf(market.item.at);
  const reference = frontierOrigin(field.plan, marketPage);
  const id = (owner: string) => parseDurableId("district:" + owner, "");
  const cells = [
    marketPage,
    pageOf(market.front),
    ...fixtures.map(({ measured }) => measured.source.page),
  ];
  const shift = (at: Cell): Cell => {
    const [x, z] = frontierOrigin(field.plan, at);
    return [x - reference[0], z - reference[1]];
  };
  const rebase = ([x, y, z]: Vec3, at: Cell): Vec3 => {
    const [dx, dz] = shift(at);
    return [x + dx, y, z + dz];
  };
  const contactAt = (contact: ChamberBody["contact"], at: Cell): ChamberBody["contact"] => {
    const [x, z] = shift(at);
    const positions = contact.positions.slice();
    for (let k = 0; k < positions.length; k += 3) {
      positions[k] = Number(positions[k]) + x;
      positions[k + 2] = Number(positions[k + 2]) + z;
    }
    return { positions, indices: contact.indices };
  };

  const visible = new Map([...cells].map((at) => [at.join(":"), at]));
  const native: ChamberBody[] = [];
  for (const at of visible.values()) {
    const mesh = buildFrontierBlock(field, at).geometry;
    assert(mesh);
    expect(verifyFrontierStock(field, at, mesh)).toBe(true);
    const observed = await readSiteSurfaces(
      mesh,
      {
        size: frontierSide,
        cellSize: field.plan.cellSize,
        placed: field.growth?.plots(at).map(({ item }) => item) ?? [],
      },
      signal,
    );
    const ground = observed?.contacts.find(({ owner }) => owner === null);
    assert(ground && observed);
    expect(supportsDryApproaches(field, mesh, ground, at)).toBe(true);
    for (const found of observed.contacts)
      native.push({
        owner: found.owner ? id(found.owner) : terrainOwner,
        contact: contactAt(found, at),
      });
  }

  const radius = (field.plan.cellSize * frontierSide) / 2;
  const charts = [...visible.values()].map(shift);
  const coord = (axis: 0 | 1) => charts.map((at) => at[axis]);
  const covered = {
    min: [Math.min(...coord(0)) - radius, -64, Math.min(...coord(1)) - radius] as const,
    max: [Math.max(...coord(0)) + radius, 256, Math.max(...coord(1)) + radius] as const,
  };
  const uniquePages = new Map(
    fixtures.map(({ measured }) => [measured.source.page.join(":"), measured.source.page]),
  );
  for (const tier of ["near", "far"] as const) {
    const marketDisplay = buildFrontierBlock(field, marketPage, tier).geometry;
    assert(marketDisplay);
    const apron = marketApron(marketDisplay, market.item.id);
    expect(apron).toHaveLength(4);
    const dressed: ChamberBody[] = [];
    for (const [key, at] of uniquePages) {
      const original = buildFrontierBlock(field, at, tier).geometry;
      assert(original);
      const supported = await prepareCompanionPage(field, at, original, 1024 * 1024, signal);
      assert(supported && (await supported.verify()));
      const occupants = fixtures.filter(({ measured }) => measured.source.page.join(":") === key);
      const slots = supported.display.flatMap(({ parts }) => parts);
      expect(new Set(slots.map(({ owner }) => owner))).toEqual(
        new Set(occupants.map(({ asset }) => asset.owner)),
      );
      for (const { asset, measured } of occupants) {
        // Draw ranges retain the independently bound local SDK surface IDs,
        // not merely the package colour, owner centre or a contact hull.
        expect(
          new Set(slots.filter(({ owner }) => owner === asset.owner).map(({ part }) => part)),
        ).toEqual(
          new Set(
            measured.native[tier].geometry.flatMap(({ surfaces }) =>
              surfaces.map(({ slot }) => slot),
            ),
          ),
        );
      }
      for (const { owner, contact } of supported.contacts)
        dressed.push({ owner, contact: contactAt(contact, at) });
    }
    expect(dressed).toHaveLength(fixtures.length);
    const first = fixtures[0];
    assert(first);
    await withNativeContacts(
      { frame: first.asset.frame, covered, bodies: [...native, ...dressed], profile: seating },
      ({ ray, sweep }) => {
        for (const p of apron) {
          const hit = ray(above(p, 0.1), above(p, -0.06));
          expect(hit).toMatchObject({ kind: "Hit", owner: id(market.item.id) });
          // The signed triangle seam was verified at 10 μm above.
          // Havok quantizes cooked Y; keep the separate one-mm native
          // bound used by the retained approach and crossing probes.
          if (hit.kind === "Hit") expect(Math.abs(hit.position[1] - p[1])).toBeLessThan(0.001);
        }
        for (const body of dressed) {
          const p = topFace(body.contact);
          expect(ray(above(p, 0.1), above(p, -0.06))).toMatchObject({
            kind: "Hit",
            owner: body.owner,
          });
        }
        for (const { asset, measured } of fixtures) {
          const at = measured.source.page;
          if (asset.recipe.outputType === "street-fixtures:WaitingSeats") {
            for (const { positions, indices, surfaces } of measured.native[tier].geometry)
              for (const face of surfaces) {
                if (!face.slot.endsWith(".seat.pan")) continue;
                const pan = topFace({
                  positions,
                  indices: indices.subarray(face.firstIndex, face.firstIndex + face.indexCount),
                });
                const point = rebase(applyPose(pan, measured.pose), at);
                // Probe the actual individual flat seat pan rather than the
                // tallest armrest, a box outside the seat or a claimed sit action.
                const hit = ray(above(point, 0.07), above(point, -0.035));
                assert(hit.kind === "Hit");
                expect(hit.owner).toBe(asset.owner);
                expect(hit.normal[1]).toBeGreaterThan(0.99);
                expect(Math.abs(hit.position[1] - point[1])).toBeLessThan(0.002);
              }
          }
          if (asset.recipe.outputType === "fence-access:GatedFence") {
            const aperture = inspectFenceOpening(measured.native[tier]);
            assert(aperture);
            const center = (aperture.min[0] + aperture.max[0]) / 2;
            const end = (z: number): Vec3 => rebase(applyPose([center, 0, z], measured.pose), at);
            const a = end(aperture.min[2]),
              b = end(aperture.max[2]);
            expect(sweep(above(a, 1.24), above(b, 1.24))).toMatchObject({ kind: "Clear" });
            expect(sweep(above(b, 1.24), above(a, 1.24))).toMatchObject({ kind: "Clear" });
            for (const p of [a, b])
              expect(ray(above(p, 0.08), above(p, -0.06))).toMatchObject({
                kind: "Hit",
                owner: terrainOwner,
              });
          }
          for (const route of [measured.passage, measured.oppositePassage]) {
            assert(route);
            const [a, b] = route.map((p) => rebase(p, at));
            assert(a && b);
            const high = (p: Vec3) => above(p, 1.24);
            expect(sweep(high(a), high(b))).toMatchObject({ kind: "Clear" });
            expect(sweep(high(b), high(a))).toMatchObject({ kind: "Clear" });
            const middle = mean([a, b]);
            expect(ray(above(middle, 0.1), above(middle, -0.06))).toMatchObject({
              kind: "Hit",
              owner: terrainOwner,
            });
          }
        }
      },
    );
  }
}

/** Count stable visible child occurrences, not broad metadata. Both the
 * independent seat pans and the separate sign blades survive cold LODs. */
function inspectMarketStreetFurniture(fixtures: Reopened) {
  for (const { asset, measured } of fixtures) {
    const seat = asset.recipe.outputType === "street-fixtures:WaitingSeats";
    if (!seat && asset.recipe.outputType !== "street-fixtures:DirectionPost") continue;
    const pieces = (level: "near" | "far") =>
      new Set(
        measured.native[level].geometry.flatMap(({ surfaces }) =>
          surfaces
            .map(({ slot }) => slot)
            .filter((id) => (seat ? id.endsWith(".seat.pan") : id.endsWith(".shield.face"))),
        ),
      );
    expect(pieces("far").size).toBeGreaterThanOrEqual(3);
    expect(pieces("far")).toEqual(pieces("near"));
    if (seat) expect(measured.feet.length).toBeGreaterThanOrEqual(4);
  }
}

async function commissionMarket(catalog: string, mode: "original" | "water" | "amenities") {
  const amenities = mode === "amenities";
  const { kit, world, genesis, street, plan, request } = await originate(catalog);
  const market = plan.districts?.find(({ zone }) => zone === "market");
  assert(market);
  const chart = (station: number) => (station + 0.5 - plan.size / 2) * plan.cellSize;
  const x = chart(market.front[0]),
    z = chart(market.front[1]);
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "district-verge:amenities",
    ...{
      world: genesis.world,
      timeline: genesis.timeline,
      seed: genesis.seed,
      catalog: genesis.catalog,
    },
    expectedRevision: 1,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", min: [x - 50, -5, z - 20], max: [x + 100, 13, z + 24] },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "clock", type: "civic-fixtures:PublicClock", reuse: "new" },
      { id: "privacy-rail", type: "street-fixtures:Fence", reuse: "new" },
      { id: "flower-bed", type: "street-fixtures:PlantingBed", reuse: "new" },
    ],
    constraints: [
      author.require("planting-quantity", "site:count", author.ref("flower-bed"), 1, 1),
    ],
  };
  const window = {
    zone: street.zone,
    sides: ["positive"] as const,
    clearWidthMm: 1180,
    headroomMm: 2200,
    edgeInsetMm: 18,
    // Real radial sign blades need a wider off-path band than a clock.
    // The entire independently commissioned 1.18 m of each paved walk stays hard.
    verge: { widthMm: amenities ? 1740 : 1040, gapMm: 20 },
  };
  const water = {
    id: "public-water-fixture",
    type: "utility-fixtures:WaterFixture",
    reuse: "new",
  } as const;
  const equipment = {
    id: "service-fixture",
    type: "utility-fixtures:EquipmentShell",
    reuse: "new",
  } as const;
  const requestWater: GenerationDraft = { ...draft, entities: [...draft.entities, water] };
  const requestAmenities: GenerationDraft = {
    ...draft,
    entities: [
      { id: "waiting", type: "street-fixtures:WaitingPlace", reuse: "new" },
      { id: "wayfinding", type: "street-fixtures:Signpost", reuse: "new" },
      equipment,
    ],
    constraints: [author.require("seating", "site:count", author.ref("waiting"), 1, 2)],
  };
  const command = canonicalJson(
    amenities ? requestAmenities : mode === "water" ? requestWater : draft,
  );
  const before = world.captureRootCheckpoint();
  if (mode === "original") {
    // The exact old footprint edition does not acquire a newly linked type.
    expect(kit.metadata.packPin("utility-fixtures")).toBeUndefined();
    expect(
      await selectSidewalkVerge(world, canonicalJson(requestWater), window, signal),
    ).toMatchObject({
      kind: "Unresolved",
    });
    expect(world.captureRootCheckpoint()).toStrictEqual(before);
  }
  const selected = await selectSidewalkVerge(world, command, window, signal);
  assert(selected.kind === "Witness", canonicalJson(selected));
  const service = amenities ? equipment : water;
  const utility = selected.value.bodies.find(({ role }) => role === service.id);
  const expectedTypes = amenities
    ? ["street-fixtures:WaitingSeats", "street-fixtures:DirectionPost"]
    : ["civic-fixtures:Clock", "street-fixtures:Fence", "street-fixtures:Planter"];
  if (mode !== "original") {
    assert(utility);
    expect(utility.provider.split(":")[0]).toBe("utility-fixtures");
    expect(kit.metadata.isSubtype(utility.type, service.type)).toBe(true);
    expectedTypes.push(utility.type);
  } else expect(utility).toBeUndefined();
  expect(new Set(selected.value.bodies.map(({ type }) => type))).toEqual(new Set(expectedTypes));
  const count = selected.value.bodies.length;
  if (amenities) {
    const waiting = selected.value.groups.find(({ role }) => role === "waiting");
    assert(waiting);
    expect(waiting.ids.length).toBeGreaterThanOrEqual(1);
    expect(waiting.ids.length).toBeLessThanOrEqual(2);
    expect(count).toBe(waiting.ids.length + 2);
  } else expect(count).toBe(expectedTypes.length);

  // An explicit request at the already commissioned market landing is not
  // permitted merely because the neighbouring signed verge is writable.
  const p = selected.value.placements[0];
  assert(p);
  const misplaced = canonicalJson(
    placeSidewalkFixtureDraft(world.head(), parseDurableId("district-verge:blocked-door", ""), {
      bounds: { min: draft.scope.min, max: draft.scope.max },
      placements: [{ ...p, address: { ...p.address, at: market.front } }],
    }),
  );
  expect(await reviewSidewalkFixtures(world, misplaced, signal)).toBeUndefined();
  if (amenities) {
    const sign = selected.value.placements.find(({ role }) => role === "wayfinding");
    assert(sign?.verge);
    const narrow = canonicalJson(
      placeSidewalkFixtureDraft(
        world.head(),
        parseDurableId("district-verge:short-sign-band", ""),
        {
          bounds: { min: draft.scope.min, max: draft.scope.max },
          // Same signed station, provider capability, learned pose chart and
          // public walk width. A smaller soil band cannot hide a radial blade.
          placements: [{ ...sign, verge: { ...sign.verge, widthMm: 1040 } }],
        },
      ),
    );
    expect(await reviewSidewalkFixtures(world, narrow, signal)).toBeUndefined();
    expect(world.captureRootCheckpoint()).toStrictEqual(before);
  }
  const review = await reviewSelectedSidewalkVerge(world, command, window, selected.value, signal);
  assert(review.kind === "Reviewed", canonicalJson(review));
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
  const applied = await applyReviewedSidewalkVerge(world, review, signal);
  assert(applied.kind === "Committed", canonicalJson(applied));
  const saved = world.captureRootCheckpoint();
  expect(saved.batches[0]).toStrictEqual(before.batches[0]);
  expect(saved.batches).toHaveLength(2);
  expect(saved.batches[1]?.events.map(({ kind }) => kind)).toEqual(
    Array.from({ length: count }).flatMap(() => ["Entity.Genesis", "Asset.Bind"]),
  );

  const opened = await continueSaved(saved);
  const observed = await readPlayerSiteCompanions(opened.capability, opened.journal, signal);
  assert(observed);
  expect(observed.site.request).toEqual(request);
  expect(observed.site.plan).toEqual(plan);
  expect(new Set(observed.members.map(({ asset }) => asset.owner))).toEqual(
    new Set(Object.values(applied.outcome.bindings)),
  );
  const field = planCompanionField(observed, kit);
  assert(field.kind === "Planned");
  const lots = field.plan.districts;
  assert(lots);
  expect(lots.map(({ item }) => item.floors).sort((a, b) => a - b)).toEqual([1, 1, 2, 4, 4, 4]);
  const marketCold = lots.find(({ zone }) => zone === "market");
  assert(marketCold);
  const observedPages = new Set(lots.map(({ item }) => pageOf(item.at).join(":")));
  const fixtures = await restoreSidewalkFixtures(opened.journal, signal);
  assert(fixtures);
  expect(fixtures).toHaveLength(count);
  if (amenities) inspectMarketStreetFurniture(fixtures);
  if (utility) {
    const added = fixtures.find(
      ({ asset }) => asset.owner === applied.outcome.bindings[utility.role],
    );
    assert(added);
    expect(added.asset.recipe.provider).toBe(utility.provider);
    expect(added.asset.recipe.outputType).toBe(utility.type);
    expect(added.asset.recipe.packageDigest).toBe(kit.metadata.packPin("utility-fixtures")?.digest);
    expect(added.measured.feet.some(({ id }) => id.startsWith("ground."))).toBe(true);
    const { near, far } = added.measured.native;
    const visibleParts = ({ geometry, construction }: typeof near) => {
      const labels = new Map(construction.slots.map(({ id, part }) => [id, part]));
      const solid = new Set(
        construction.colliders
          .filter(({ response }) => response === "solid")
          .map(({ part }) => part),
      );
      return new Set(
        geometry.flatMap(({ surfaces }) =>
          surfaces.flatMap(({ slot }) => {
            const part = labels.get(slot);
            return part && solid.has(part) ? [part] : [];
          }),
        ),
      );
    };
    const nearParts = visibleParts(near),
      farParts = visibleParts(far);
    // Foot, body and a separate upper feature need attributed solid surfaces
    // in both tiers. This is not just the inherited acceptance metadata.
    expect(farParts.size).toBeGreaterThan(2);
    expect([...farParts].every((part) => nearParts.has(part))).toBe(true);
    const faces = ({ geometry }: typeof near) =>
      geometry.reduce((total, { indices }) => total + indices.length / 3, 0);
    expect(faces(near)).toBeGreaterThan(faces(far));
  }
  for (const { asset, measured } of fixtures) {
    expect(asset.frame).toBe(siteFrame);
    expect(measured.widthM).toBe(1.18);
    expect(measured.source.zone).toBe(street.zone);
    expect(observedPages.has(measured.source.page.join(":"))).toBe(false);
    expect(measured.pose.position[1]).toBeGreaterThan(0.1);
  }
  // Every native doorstep still touches its 45-mm indexed apron and the
  // actual dry public lane. Includes the retail ground floor, not just homes.
  for (const lot of lots) {
    expect(field.sample(...lot.front)).toMatchObject({
      road: true,
      water: false,
      bridge: false,
      excluded: false,
      port: lot.port,
    });
    expect((await inspectMetricFront(field, lot)).door).toBeGreaterThan(0);
  }
  const coldHead = opened.journal.snapshot();
  await probeMixed(field, marketCold, observed.source, fixtures);
  expect(opened.journal.snapshot()).toStrictEqual(coldHead);
}

it(
  "commissions a genuine market with the retained original street stock",
  () => commissionMarket(sidewalkVergeGroupCatalog, "original"),
  100_000,
);

it(
  "adds one independent native utility while preserving both market walks",
  () => commissionMarket(sidewalkUtilityVergeCatalog, "water"),
  100_000,
);

it(
  "commissions independent waiting seats, wayfinding and equipment on a full-clear market walk",
  () => commissionMarket(sidewalkUtilityVergeCatalog, "amenities"),
  100_000,
);

const roadsideProfile = {
  sides: ["positive"] as const,
  headroomMm: 2200,
  edgeInsetMm: 20,
  verge: { widthMm: 1740, gapMm: 20 },
};

function publicBandDraft(
  head: WorldHead,
  name: string,
  interval: { readonly min: Vec3; readonly max: Vec3 },
  banks: number,
  opening: boolean,
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "verge:public-" + name,
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalog: head.catalog,
    expectedRevision: 1,
    context: siteContext,
    scope: { frame: siteFrame, unit: "m", ...interval },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "rest-banks", type: "street-fixtures:WaitingPlace", reuse: "new" },
      { id: "planted-edge", type: "street-fixtures:PlantingBed", reuse: "new" },
      { id: "orientation", type: "street-fixtures:Signpost", reuse: "new" },
      ...(opening ? [{ id: "entry-gap", type: fencePassage, reuse: "new" as const }] : []),
    ],
    constraints: [
      author.require("waiting-banks", "site:count", author.ref("rest-banks"), banks, banks),
    ],
  };
}

function probeSelectionWork() {
  let counters: Parameters<OperationObservation["finish"]>[2];
  const observe: OperationObservation = {
    child: () => observe,
    finish(_outcome, _reason, attributes) {
      counters = attributes;
    },
  };
  return { observe, usage: () => counters };
}

it("reuses an identical station without sharing unrelated native measurements or changing an old witness", async () => {
  const { world, street } = await originate(
    sidewalkFenceCatalog,
    {
      ...sketch,
      relief: 0,
      vegetation: 0.14,
      style: { ...sketch.style, period: 0.55, hue: 56 },
    },
    15843,
  );
  const window = { ...roadsideProfile, zone: street.zone, clearWidthMm: 1180 };
  const small = publicBandDraft(
    world.head(),
    "tight",
    { min: [-433.125, -5, -213.75], max: [-392.625, 13, -182.25] },
    1,
    false,
  );
  const smallWork = probeSelectionWork();
  const prior = await selectSidewalkVerge(
    world,
    canonicalJson(small),
    window,
    signal,
    smallWork.observe,
  );
  assert(prior.kind === "Witness", canonicalJson(prior));
  // Baseline built by the unmodified V3 selector against the same source.
  // This covers provider, scope, footprint, pose, plan and physical seal.
  expect(await canonicalHash(prior.value)).toBe(
    "37025cdf336211c5f9b80d39532b9b73332b9eb933c6bc7a4fde6e9f3a355e09",
  );
  expect(smallWork.usage()).toMatchObject({
    "scenurgy.fixture.seats": 9,
    "scenurgy.fixture.seat_reuses": 12,
    "scenurgy.fixture.measured": 17,
    "scenurgy.fixture.assignments": 21,
    "scenurgy.fixture.proofs": 1,
  });

  // No authored addresses: on this distinct interval the count must be
  // expanded into two independently chosen banks. It cannot borrow a fourth
  // owner slot from either side of the page.
  const mixed = publicBandDraft(
    world.head(),
    "five-pos",
    { min: [-433.125, -5, -217.5], max: [-280.125, 13, -165] },
    2,
    true,
  );
  const before = world.captureRootCheckpoint();
  const work = probeSelectionWork();
  const selection = await selectSidewalkVerge(
    world,
    canonicalJson(mixed),
    window,
    signal,
    work.observe,
  );
  assert(selection.kind === "Witness", canonicalJson(selection));
  expect(selection.value.groups.find(({ role }) => role === "rest-banks")?.ids).toHaveLength(2);
  expect(selection.value.bodies).toHaveLength(5);
  const byPage = new Map<string, number>();
  for (const { source } of selection.value.bodies) {
    const key = source.page.join(":");
    byPage.set(key, 1 + (byPage.get(key) ?? 0));
  }
  expect([...byPage.values()].sort()).toEqual([2, 3]);
  expect(work.usage()).toMatchObject({
    "scenurgy.fixture.seats": 46,
    "scenurgy.fixture.seat_reuses": 21,
    "scenurgy.fixture.measured": 47,
    "scenurgy.fixture.assignments": 67,
    "scenurgy.fixture.proofs": 1,
  });
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
}, 50_000);

it("reviews and reopens four real functional fixtures on a measured nonflat market promenade", async () => {
  const { world, street, plan, request, kit } = await originate(sidewalkFenceCatalog);
  const scope = { min: [-436.5, -5, -213.75], max: [-354.75, 13, -167.25] } as const;
  const draft = publicBandDraft(world.head(), "four-native", scope, 1, true);
  const before = world.captureRootCheckpoint();

  // This 8m scoped interval cannot support all four footprints. The
  // general search must refuse, not expand the author's exact area bounds.
  const short = publicBandDraft(
    world.head(),
    "short",
    { ...scope, max: [-428.5, 13, -167.25] },
    1,
    true,
  );
  const narrow = await exportSidewalkVergeProposal(
    world,
    JSON.stringify(short),
    roadsideProfile,
    signal,
  );
  expect(narrow).toMatchObject({ kind: "Unresolved" });
  expect(world.captureRootCheckpoint()).toStrictEqual(before);

  const original = JSON.stringify(draft, null, 2);
  const selected = await exportSidewalkVergeProposal(world, original, roadsideProfile, signal);
  assert(selected.kind === "Proposal", canonicalJson(selected));
  expect(selected.director.command).toBe(original);
  expect(selected.director.hash).not.toBe(selected.explicit.hash);
  expect(selected.selected.window.zone).toBe(street.zone);
  expect(selected.selected.bodies.map(({ type }) => type).sort()).toEqual([
    "fence-access:GatedFence",
    "street-fixtures:DirectionPost",
    "street-fixtures:Planter",
    "street-fixtures:WaitingSeats",
  ]);
  expect(new Set(selected.selected.bodies.map(({ source }) => source.station.join(":"))).size).toBe(
    4,
  );
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
  const approved = await reviewSelectedSidewalkVerge(
    world,
    original,
    selected.selected.window,
    selected.selected,
    signal,
  );
  assert(approved.kind === "Reviewed", canonicalJson(approved));
  expect(approved.command).toBe(selected.explicit.command);
  expect(world.captureRootCheckpoint()).toStrictEqual(before);
  const committed = await applyReviewedSidewalkVerge(world, approved, signal);
  assert(committed.kind === "Committed", canonicalJson(committed));
  expect(committed.outcome.hash).toBe(selected.explicit.hash);

  const after = world.captureRootCheckpoint();
  expect(after.batches).toHaveLength(2);
  expect(after.batches[0]).toStrictEqual(before.batches[0]);
  expect(after.batches[1]?.events.map(({ kind }) => kind)).toEqual(
    Array.from({ length: 4 }).flatMap(() => ["Entity.Genesis", "Asset.Bind"]),
  );
  const opened = await continueSaved(after);
  const cold = opened.journal.snapshot();
  const view = await readPlayerSiteCompanions(opened.capability, opened.journal, signal);
  const fixtures = await restoreSidewalkFixtures(opened.journal, signal);
  assert(view && fixtures);
  expect(view.site.request).toStrictEqual(request);
  expect(view.site.plan).toStrictEqual(plan);
  expect(new Set(view.members.map(({ asset }) => asset.owner))).toEqual(
    new Set(Object.values(committed.outcome.bindings)),
  );
  for (const item of selected.selected.bodies) {
    const actual = fixtures.find(
      ({ asset }) => asset.owner === committed.outcome.bindings[item.role],
    );
    assert(actual);
    expect(actual.asset.recipe.provider).toBe(item.provider);
    expect(actual.asset.recipe.outputType).toBe(item.type);
    expect(actual.asset.pose).toStrictEqual(item.pose);
    expect(actual.measured.widthM).toBe(1.18);
    for (const tier of ["near", "far"] as const)
      if (item.type === "street-fixtures:Planter") {
        const leaves = actual.measured.native[tier].geometry.flatMap(({ surfaces }) =>
          surfaces.filter(({ slot }) => slot.startsWith("plant.") && slot.includes(".blade.")),
        );
        expect(leaves.length).toBeGreaterThan(2);
      }
  }
  inspectMarketStreetFurniture(fixtures);
  const field = planCompanionField(view, kit);
  assert(field.kind === "Planned");
  const market = field.plan.districts?.find(({ zone }) => zone === "market");
  assert(market);
  await probeMixed(field, market, view.source, fixtures);
  expect(opened.journal.snapshot()).toStrictEqual(cold);
}, 90_000);

/** Count occurrences actually retained in the display, not factory settings
 * or foliage encoded in a paint layer. */
function visiblePlanterCrowns(stock: NativeGroundBuild) {
  const ids = stock.geometry.flatMap(({ surfaces }) =>
    surfaces.flatMap(({ slot }) => /^plant\.([0-9]+)\.blade\./u.exec(slot)?.[1] ?? []),
  );
  return new Set(ids).size;
}

function visibleFinish(stock: NativeGroundBuild, part: string) {
  assert(stock.geometry.some(({ surfaces }) => surfaces.some(({ slot }) => slot === part)));
  const slot = stock.construction.slots.find(({ id }) => id === part);
  assert(slot);
  const finish = stock.palette[slot.appearance];
  assert(finish);
  return { rgb: finish.rgb, substance: slot.substance };
}

it("retains the survey palette for historical verge stock even when the real plot palette changes", async () => {
  const alternate = { period: 0.17, richness: 0.83, hue: 24 };
  assert(sketch.frontages);
  const sameStreet = {
    ...sketch,
    frontages: sketch.frontages.map((zone) => ({ ...zone, style: alternate })),
  };
  const original = await originate(sidewalkFenceCatalog);
  const edited = await originate(sidewalkFenceCatalog, sameStreet);
  expect(original.plan.style).toStrictEqual(style);
  expect(edited.plan.style).toStrictEqual(style);
  expect(edited.plan.blockStreets).toStrictEqual(original.plan.blockStreets);
  expect(edited.plan.districts?.map(({ item }) => item.style)).toEqual(
    Array.from({ length: 6 }, () => alternate),
  );
  expect(original.plan.districts?.find(({ zone }) => zone === "market")?.item.style).not.toEqual(
    alternate,
  );
  expect(edited.street.walkWidth).toBe(1.18);

  // Select on real surveyed ground once; submit the exact same physical
  // bounds, role assignments, seeds and station addresses separately to both
  // admitted journals, not a copied approval or a replayed event.
  const scope = { min: [-436.5, -5, -213.75], max: [-354.75, 13, -167.25] } as const;
  const base = publicBandDraft(original.world.head(), "palette-audit", scope, 1, true);
  const request: GenerationDraft = {
    ...base,
    constraints: [],
    entities: base.entities.filter(({ id }) => id === "entry-gap" || id === "planted-edge"),
  };
  const picked = await selectSidewalkVerge(
    original.world,
    canonicalJson(request),
    { ...roadsideProfile, zone: original.street.zone, clearWidthMm: 1180 },
    signal,
  );
  assert(picked.kind === "Witness", canonicalJson(picked));
  const placements = picked.value.placements.map((p) => {
    const pin = picked.value.bodies.find(({ role }) => role === p.role);
    assert(pin);
    return { ...p, capability: pin.type };
  });
  expect(new Set(picked.value.bodies.map(({ provider }) => provider.split(":")[0]))).toEqual(
    new Set(["fence-access", "street-fixtures"]),
  );

  const comparer = await openSidewalkRead(edited.world, signal);
  assert(comparer);
  const probes = new Map<
    string,
    { readonly local: SidewalkMeasurement; readonly hues: SidewalkMeasurement }
  >();
  const sealed = edited.world.captureRootCheckpoint();
  for (const p of placements) {
    const seat = await comparer(p.address);
    assert(seat);
    const measured = seat.measure({ ...p, exactType: p.capability, style: alternate });
    const hues = seat.measure({
      ...p,
      exactType: p.capability,
      style: { ...style, hue: alternate.hue },
    });
    assert(measured && hues);
    expect(measured.widthM).toBe(1.18);
    expect(hues.widthM).toBe(1.18);
    expect(measured.vergeEvidence).toBeDefined();
    expect(hues.vergeEvidence).toBeDefined();
    probes.set(p.capability, { local: measured, hues });
  }
  // This is a measured read probe, not authority to publish provider params.
  expect(edited.world.captureRootCheckpoint()).toStrictEqual(sealed);

  const host = await sidewalkFixtureGeneration();
  async function publish(survey: typeof original) {
    const prior = survey.world.captureRootCheckpoint();
    const command = canonicalJson(
      placeSidewalkFixtureDraft(
        survey.world.head(),
        parseDurableId("verge:legacy-palette-audit", ""),
        { bounds: scope, placements },
      ),
    );
    const approved = await reviewSidewalkFixtures(survey.world, command, signal);
    assert(approved);
    expect(survey.world.captureRootCheckpoint()).toStrictEqual(prior);
    const committed = await host.handle(survey.world, command, signal, approved);
    assert(committed.kind === "Committed", canonicalJson(committed));
    const after = survey.world.captureRootCheckpoint();
    expect(after.head.catalog).toBe(sidewalkFenceCatalog);
    expect(after.batches[0]).toStrictEqual(prior.batches[0]);
    const opened = await continueSaved(after);
    const view = await readPlayerSiteCompanions(opened.capability, opened.journal, signal);
    const assets = await restoreSidewalkFixtures(opened.journal, signal);
    assert(view && assets);
    expect(assets).toHaveLength(2);
    expect(view.site.plan.districts).toStrictEqual(survey.plan.districts);
    return { assets, view };
  }
  const [a, b] = [await publish(original), await publish(edited)];
  for (const { asset, measured } of a.assets) {
    const type = asset.recipe.outputType;
    assert(type);
    const retained = b.assets.find((m) => m.asset.recipe.outputType === type);
    const probe = probes.get(type);
    assert(retained && probe);
    expect(retained.asset.recipe.provider).toBe(asset.recipe.provider);
    expect(retained.asset.recipe.packageDigest).toBe(asset.recipe.packageDigest);
    expect(retained.asset.pose).toStrictEqual(asset.pose);
    expect(retained.measured.passage).toStrictEqual(measured.passage);
    expect(retained.measured.oppositePassage).toStrictEqual(measured.oppositePassage);
    for (const tier of ["near", "far"] as const) {
      const old = measured.native[tier],
        read = retained.measured.native[tier],
        local = probe.local.native[tier],
        hueOnly = probe.hues.native[tier];
      expect(read).toStrictEqual(old);
      // A hue-only edit demonstrably affects the emitted palette without
      // being able to change ground support, positions or parts.
      expect(hueOnly.geometry).toStrictEqual(old.geometry);
      expect(hueOnly.construction).toStrictEqual(old.construction);
      expect(hueOnly.palette).not.toStrictEqual(old.palette);
      if (type === "street-fixtures:Planter") {
        expect(visibleFinish(read, "bed.base.wall").substance).toBe("streetscape:substance.steel");
        expect(visibleFinish(local, "bed.base.wall").substance).toBe(
          "streetscape:substance.timber",
        );
        expect(visiblePlanterCrowns(read)).toBe(11);
        expect(visiblePlanterCrowns(local)).toBe(14);
        const petal = old.geometry
          .flatMap(({ surfaces }) => surfaces.map(({ slot }) => slot))
          .find((slot) => slot.endsWith(".blossom.corolla"));
        assert(petal);
        expect(visibleFinish(hueOnly, petal).rgb).not.toBe(visibleFinish(old, petal).rgb);
      } else {
        expect(type).toBe("fence-access:GatedFence");
        expect(visibleFinish(read, "pier.1.post.shaft").substance).toBe(
          "streetscape:substance.steel",
        );
        expect(visibleFinish(local, "pier.1.post.shaft").substance).toBe(
          "streetscape:substance.timber",
        );
        expect(visibleFinish(hueOnly, "gate.1.hinge.0").rgb).not.toBe(
          visibleFinish(old, "gate.1.hinge.0").rgb,
        );
        expect(inspectFenceOpening(read)?.widthM).toBe(0.84);
        expect(inspectFenceOpening(local)?.widthM).toBe(0.84);
      }
    }
  }
  const field = planCompanionField(b.view, edited.kit);
  assert(field.kind === "Planned");
  const market = field.plan.districts?.find(({ zone }) => zone === "market");
  assert(market);
  await probeMixed(field, market, b.view.source, b.assets);
}, 90_000);
