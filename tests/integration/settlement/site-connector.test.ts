import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import { solveSite, type SiteRequest } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  regionalSitePack,
  feederSitePack,
  avenueSitePack,
  connectorSitePack,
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
