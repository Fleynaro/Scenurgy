import { assert, expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SiteGeometry, SiteSketch } from "@scenurgy/settlement-pack";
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
import { WorldJournal } from "@scenurgy/world";
import {
  sidewalkUtilityVergeCatalog,
  sidewalkVergeGroupCatalog,
} from "../../../apps/client/composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import {
  applyReviewedSidewalkVerge,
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
async function originate(catalog: string) {
  const kit = await siteForLock(catalog);
  const host = await sidewalkFixtureGeneration();
  const context = allocatePlayerDraft(
    parseWorldSeed(11902),
    "8ab1d21e-a584-4e08-aa72-e7df21d8374c",
  );
  const genesis = {
    ...context.identity,
    seed: context.seed,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: kit.metadata.lock,
  };
  const world = new WorldJournal(genesis);
  const result = await host.handle(world, siteDraft(genesis, sketch), signal);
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
