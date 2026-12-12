import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { solveSite, type SiteRequest } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  regionalSitePack,
  feederSitePack,
  avenueSitePack,
  connectorSitePack,
  habitatSitePack,
} from "@scenurgy/settlement-pack/specialists";
import {
  avenueId,
  avenueVersion,
  connectorVersion,
  frontierSide,
  regionalVersion,
  planConnection,
  readConnection,
  checkDistricts,
  planSiteFrontier,
  populateDistricts,
  type ConnectionSource,
  type Connection,
  type FrontageZone,
} from "@scenurgy/settlement-pack/frontier";

const old = [regionalSitePack, feederSitePack, avenueSitePack];
const providers = [...old, connectorSitePack];

async function setup(south = false, reverse = false, inset = 1) {
  const kit = await installSiteProviders(reverse ? [...providers].reverse() : providers);
  const zone: FrontageZone = {
    id: "highland",
    type: "site:Shelter",
    min: south ? [-54, 17] : [-26, -54],
    end: south ? [13, 41] : [-3, 13],
    count: [9, 10],
  };
  const request: SiteRequest = {
    seed: south ? 202512 : 127,
    size: 15,
    cellSize: 4.3,
    relief: 1.2,
    vegetation: 0.4,
    lakes: 0,
    rivers: 0,
    style: { hue: 40, period: 0.4, richness: 0.62 },
    samples: (reverse ? [inset + 1, inset] : [inset, inset + 1]).map((i) => ({
      at: south ? [7, 14 - i] : [i, 7],
      layer: "road",
      value: 1,
    })),
    items: [],
    links: [],
    frontages: [zone],
  };
  const original = solveSite(request, { stock: kit.stock });
  if (original.kind !== "Witness") throw Error(original.detail);
  const source: ConnectionSource = {
    request,
    survey: original.plan,
    kit,
    grant: {
      catalog: kit.metadata.lock,
      generation: regionalVersion,
      network: avenueVersion,
      connector: connectorVersion,
      min: [-80, -80],
      end: [80, 80],
      excluded: [],
    },
  };
  return { source, original, zone, kit };
}

function issue(source: ConnectionSource) {
  const chosen = planConnection(source);
  if (chosen.kind !== "Planned") throw Error(chosen.reason);
  expect(chosen.work).toBeGreaterThan(0);
  expect(chosen.work).toBeLessThanOrEqual(480_000);
  const plan = readConnection(source, chosen.connection);
  if (!plan) throw Error("No independent proof");
  return { connection: chosen.connection, plan };
}

it.each([false, true])(
  "derives a missing outlet before a necessary signed street (south=%s)",
  async (south) => {
    const { source, zone, kit } = await setup(south);
    const snapshot = canonicalJson([source.request, source.survey]);
    const { connection, plan } = issue(source);
    const { feeder, avenue, districts } = connection;
    expect(avenue.cells.some(([x, z]) => x < 0 && (south ? z >= source.survey.size : z < 0))).toBe(
      true,
    );
    const other = await setup(south, true);
    expect(other.kit.metadata.lock).toBe(kit.metadata.lock);
    expect(issue(other.source).connection).toEqual(connection);
    const transfer = structuredClone(connection);
    const restored = readConnection(other.source, transfer);
    expect(restored).toEqual(plan);
    expect(restored?.avenue?.cells).not.toBe(transfer.avenue.cells);
    expect(restored?.feeders?.[0]?.cells).not.toBe(transfer.feeder.cells);
    expect(restored?.districts).not.toBe(transfer.districts);
    expect(canonicalJson([source.request, source.survey])).toBe(snapshot);
    // Independently inspect the two closed surfaces as plain local surveys,
    // before the exterior extension is sampled or any parcel pad is graded.
    const { frontages, ...request } = source.request;
    expect(frontages).toEqual([zone]);
    const before = planSiteFrontier(request, source.survey, kit.stock, kit);
    const { feeders, avenue: received, districts: lots, ...interior } = plan;
    const after = planSiteFrontier(request, interior, kit.stock, kit);
    if (before.kind !== "Planned" || after.kind !== "Planned") throw Error("Unverified survey");
    expect(before.ports).toEqual([]);
    expect(after.ports.map((p) => p.id)).toEqual([feeder.port]);
    expect(feeders).toEqual([feeder]);
    expect(received).toEqual(avenue);
    expect(lots).toEqual(districts);
    expect(avenue.port).toBe(feeder.port);
    expect(avenue.zone).toBe(zone.id);
    // Count even impossible *diagonal* centres within three stations of
    // the first lane. One building per block means this superset alone
    // must be too small. Neither the proposal nor its verifier is consulted.
    const possible = new Set<string>();
    for (let z = zone.min[1]; z < zone.end[1]; z++)
      for (let x = zone.min[0]; x < zone.end[0]; x++) {
        const lane = after.sample(x, z);
        if (!lane.road) continue;
        for (let u = Math.max(zone.min[0], x - 3); u < Math.min(zone.end[0], x + 4); u++)
          for (let v = Math.max(zone.min[1], z - 3); v < Math.min(zone.end[1], z + 4); v++)
            possible.add([Math.floor(u / frontierSide), Math.floor(v / frontierSide)].join(":"));
      }
    expect(possible.size).toBeLessThan(zone.count[0]);
    const first = avenue.cells[0],
      last = avenue.cells.at(-1);
    if (!first || !last) throw Error("Missing connection");
    expect(first).not.toEqual(last);
    for (const junction of [first, last]) {
      expect(before.sample(...junction).road).toBe(false);
      expect(after.sample(...junction)).toMatchObject({
        road: true,
        water: false,
        port: feeder.port,
      });
    }
    for (const at of avenue.cells.slice(1, -1)) expect(after.sample(...at).road).toBe(false);
    expect(districts.length).toBeGreaterThanOrEqual(zone.count[0]);
    for (const port of [feeder.port, avenueId(zone.id)])
      expect(districts.some((p) => p.port === port)).toBe(true);
    const fresh = new Set(feeder.cells.slice(1));
    for (const [i, t] of source.survey.tiles.entries())
      expect(interior.tiles[i]).toEqual(
        fresh.has(i) ? { ...t, road: true, vegetation: 0, rock: 0 } : t,
      );
  },
);

it("retains the V1 refusal and requires independent implementation and host grants", async () => {
  const { source, original } = await setup();
  const prior = await installSiteProviders(old);
  const { connection, plan } = issue(source);
  expect(populateDistricts(source.request, original, prior)).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(checkDistricts(source.request, plan, prior)).toBe(false);
  expect(
    readConnection(
      {
        ...source,
        kit: { ...prior, connectors: true },
        grant: { ...source.grant, catalog: prior.metadata.lock },
      },
      connection,
    ),
  ).toBeUndefined();
  await expect(installSiteProviders([...old, { ...connectorSitePack }])).rejects.toThrow(
    /exact installed reader/u,
  );
  for (const omitted of old)
    await expect(installSiteProviders(providers.filter((p) => p !== omitted))).rejects.toThrow();
  const { network, ...noStreet } = source.grant;
  expect(network).toBe(avenueVersion);
  expect(readConnection({ ...source, grant: noStreet }, connection)).toBeUndefined();
  expect(
    readConnection(
      { ...source, grant: { ...source.grant, catalog: prior.metadata.lock } },
      connection,
    ),
  ).toBeUndefined();
  expect(planConnection({ ...source, survey: plan })).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  const continuing = {
    ...source.request,
    samples: [...source.request.samples, { at: [0, 7] as const, layer: "road" as const, value: 1 }],
  };
  const marked = solveSite(continuing, { stock: source.kit.stock });
  if (marked.kind !== "Witness") throw Error("Valid existing street required");
  const served = { ...source, request: continuing, survey: marked.plan };
  expect(planConnection(served)).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(readConnection(served, connection)).toBeUndefined();
  const stop = new AbortController();
  stop.abort(Error("stop before routing"));
  expect(() => planConnection(source, stop.signal)).toThrow("stop before routing");
});

it("rejects partial, misaddressed or unnecessary arms and respects the gap between permissions", async () => {
  const { source, zone } = await setup();
  const { connection } = issue(source);
  const { feeder, avenue, districts } = connection;
  const changed: Connection[] = [
    { ...connection, feeder: { ...feeder, cells: feeder.cells.slice(1) } },
    { ...connection, feeder: { ...feeder, cells: [...feeder.cells].reverse() } },
    { ...connection, feeder: { ...feeder, port: "foreign" } },
    { ...connection, avenue: { ...avenue, cells: avenue.cells.slice(1) } },
    { ...connection, avenue: { ...avenue, port: "foreign" } },
    { ...connection, districts: districts.filter((p) => p.port !== feeder.port) },
    { ...connection, districts: districts.filter((p) => p.port === feeder.port) },
  ];
  for (const bad of changed) expect(readConnection(source, bad)).toBeUndefined();
  const allowed = { ...source.request, frontages: [{ ...zone, count: [1, 10] as const }] };
  expect(readConnection({ ...source, request: allowed }, connection)).toBeUndefined();
  const blocked = {
    ...source.request,
    samples: [...source.request.samples, { at: [0, 7] as const, layer: "road" as const, value: 0 }],
  };
  expect(readConnection({ ...source, request: blocked }, connection)).toBeUndefined();
  for (const x of [1, 0, -1, -2, -3, -20]) {
    const grant = {
      ...source.grant,
      excluded: [{ min: [x, 6] as const, end: [x + 1, 9] as const }],
    };
    expect(readConnection({ ...source, grant }, connection)).toBeUndefined();
  }
  const missing = { ...source.grant };
  Reflect.deleteProperty(missing, "connector");
  expect(readConnection({ ...source, grant: missing }, connection)).toBeUndefined();
  const edge = (z: number) => ({
    ...source,
    grant: { ...source.grant, excluded: [{ min: [-1, z] as const, end: [0, z + 1] as const }] },
  });
  expect(readConnection(edge(9), connection)).toBeUndefined();
  expect(readConnection(edge(10), connection)).toBeDefined();
  const extra = {
    ...connection,
    avenue: { ...avenue, cells: avenue.cells, extra: "x".repeat(128 * 1024) },
  };
  expect(readConnection(source, extra)).toBeUndefined();
  const narrowed = { ...source.grant, min: [-80, -80] as const, end: [0, 80] as const };
  expect(readConnection({ ...source, grant: narrowed }, connection)).toBeUndefined();
});

it("grounds a longer arm and refuses missing interior stations or an entirely barred rim", async () => {
  const { source } = await setup(false, false, 4);
  const { connection } = issue(source);
  const cells = connection.feeder.cells;
  expect(cells.length).toBeGreaterThanOrEqual(5);
  for (const broken of [
    cells.slice(1),
    cells.filter((_, i) => i !== 2),
    [...cells.slice(0, 3), ...cells.slice(2)],
  ]) {
    expect(
      readConnection(source, { ...connection, feeder: { ...connection.feeder, cells: broken } }),
    ).toBeUndefined();
  }
  const samples = [
    ...source.request.samples,
    ...Array.from({ length: source.survey.size }, (_, i) => ({
      at: [0, i] as const,
      layer: "road" as const,
      value: 0,
    })),
  ];
  const request = { ...source.request, samples };
  const blocked = { ...source, request };
  expect(planConnection(blocked)).toMatchObject({ kind: "Unresolved" });
  expect(readConnection(blocked, connection)).toBeUndefined();
});

/** Independently generate an actual local assignment before commissioning streets. */
function revised(source: ConnectionSource, edit: Partial<SiteRequest>): ConnectionSource {
  const request = { ...source.request, ...edit };
  const before = solveSite(request, { stock: source.kit.stock });
  if (before.kind !== "Witness") throw Error(before.detail);
  return { ...source, request, survey: before.plan };
}

it.each([false, true])(
  "refuses an erased edited cover pair even on a legal local plan (south=%s)",
  async (south) => {
    const { source } = await setup(south, true, 4);
    const { connection, plan } = issue(source);
    const { frontages, ...local } = source.request;
    expect(frontages).toHaveLength(1);
    const { kit } = source;
    for (const i of connection.feeder.cells.slice(1)) {
      const old = source.survey.tiles[i];
      if (!old) throw Error("Missing dry arm");
      for (const changed of [
        { ...old, vegetation: old.vegetation === 0 ? 0.2 : 0 },
        { ...old, rock: old.rock === 0 ? 0.03 : 0 },
      ]) {
        const tiles = source.survey.tiles.slice();
        tiles[i] = changed;
        const survey = { ...source.survey, tiles };
        // Both edits fit the public V1 bounds and would yield the EXACT
        // SAME paved tile. Neither can substitute for observed genesis.
        expect(planSiteFrontier(local, survey, kit.stock, kit).kind).toBe("Planned");
        expect({ ...changed, road: true, vegetation: 0, rock: 0 }).toEqual(plan.tiles[i]);
        const snapshot = canonicalJson(survey);
        expect(readConnection({ ...source, survey }, connection)).toBeUndefined();
        expect(canonicalJson(survey)).toBe(snapshot);
      }
    }
    const withBackup = { ...source.survey, cover: [[0, 0]] };
    expect(readConnection({ ...source, survey: withBackup }, connection)).toBeUndefined();
    const unsupported = await installSiteProviders([...providers, habitatSitePack]);
    expect(
      readConnection(
        {
          ...source,
          kit: unsupported,
          grant: { ...source.grant, catalog: unsupported.metadata.lock },
        },
        connection,
      ),
    ).toBeUndefined();
  },
);

it("recovers exactly one erased field, even if the only matching legal trial is last", async () => {
  const { source } = await setup();
  const { size, seed } = source.request;
  // Pin every elevation so swapping V1 terrain words affects only the
  // independently sampled cover, not even one height or route constraint.
  const level = Array.from({ length: size * size }, (_, i) => ({
    at: [i % size, Math.floor(i / size)] as const,
    layer: "height" as const,
    value: 0.25,
  }));
  const control = revised(source, {
    vegetation: 0.66,
    samples: [...source.request.samples, ...level],
  });
  const { connection } = issue(control);
  const end = connection.feeder.cells.at(-1);
  if (end === undefined) throw Error("Missing new station");
  const all = new Set<string>();
  const proposals = new Set<string>();
  for (let ordinal = 0; ordinal < 6; ordinal++) {
    // Produce each word as a real first terrain under a different seed,
    // independently of the new inverse or any published trial claim.
    const word = (seed ^ Math.imul(ordinal, 0x9e3779b1)) >>> 0;
    const solved = revised(control, { seed: word });
    const survey = { ...solved.survey, seed };
    const snapshot = canonicalJson(survey);
    all.add(snapshot);
    proposals.add(canonicalJson(survey.tiles[end]));
    const cold = readConnection({ ...control, survey }, structuredClone(connection));
    expect(cold?.feeders).toEqual([connection.feeder]);
    expect(canonicalJson(survey)).toBe(snapshot);
  }
  expect(all.size).toBe(6);
  expect(proposals.size).toBeGreaterThan(1);

  // Mask all distinguishing observations away, except at the station
  // about to be paved. There are now multiple compatible prior worlds.
  const cleared = level.map(({ at }) => ({ at, layer: "clear" as const, value: 1 }));
  const sparse = revised(control, {
    samples: [...control.request.samples, ...cleared.filter((_, i) => i !== end)],
  });
  const alternatives = new Set<string>();
  const paved = new Set<string>();
  for (let ordinal = 0; ordinal < 6; ordinal++) {
    const changed = revised(sparse, { seed: (seed ^ Math.imul(ordinal, 0x9e3779b1)) >>> 0 });
    const survey = { ...changed.survey, seed };
    const { frontages, ...local } = sparse.request;
    expect(frontages).toHaveLength(1);
    expect(planSiteFrontier(local, survey, sparse.kit.stock, sparse.kit).kind).toBe("Planned");
    alternatives.add(canonicalJson(survey));
    paved.add(
      canonicalJson({
        ...survey,
        tiles: survey.tiles.map((t, i) =>
          i === end ? { ...t, road: true, vegetation: 0, rock: 0 } : t,
        ),
      }),
    );
    expect(readConnection({ ...sparse, survey }, connection)).toBeUndefined();
  }
  expect(alternatives.size).toBeGreaterThan(1);
  expect(paved.size).toBe(1);
  // All field variants give identical erased bytes when the landing
  // itself was ordered cleared. Refusing that case would be too strict.
  const known = revised(control, { samples: [...control.request.samples, ...cleared] });
  expect(readConnection(known, connection)?.feeders).toEqual([connection.feeder]);
});

it("respects the pre-existing house, its dry doorway and named patch without editing any of them", async () => {
  const { source } = await setup();
  const occupied = revised(source, {
    vegetation: 0.8,
    items: [
      {
        id: "porter",
        form: "house",
        width: 3,
        depth: 3,
        floors: 1,
        style: source.request.style,
        support: "land",
        entrance: true,
        pin: [10, 10],
      },
    ],
    features: [{ id: "pine", kind: "forest", area: 1, allowedCells: [3 * 15 + 10] }],
  });
  const before = canonicalJson(occupied.survey);
  const { connection, plan } = issue(occupied);
  const received = readConnection(
    { ...occupied, survey: structuredClone(occupied.survey) },
    structuredClone(connection),
  );
  expect(received).toEqual(plan);
  expect(received?.placed).toHaveLength(1);
  expect(received?.placed).toEqual(occupied.survey.placed);
  expect(received?.patches).toEqual([{ id: "pine", cells: [55] }]);
  expect(canonicalJson(occupied.survey)).toBe(before);
});
