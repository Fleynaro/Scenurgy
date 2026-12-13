import {
  preparedDrySitePack,
  preparedJunctionSitePack,
  reviewPreparedBand,
} from "@scenurgy/settlement-pack/transport/prepared-band";
import {
  urbanLateralSitePack,
  urbanContactSitePack,
} from "@scenurgy/settlement-pack/specialists/input";
import { compactCommercialSiteBuildings } from "@scenurgy/buildings-pack/site";
import { proposeBeds, assessBeds } from "./collector-substrate";
import { dryWindow } from "./collector-foundations";
import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { siteDraft, restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import {
  type Cell,
  type SiteSketch,
  type SiteSample,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  issuedCollector,
  buildFrontierBlock,
  frontierSide as M,
  densePageBytes,
  frontierContactBytes,
  frontierDisplayKeyBytes,
  frontierPacketBytes,
  supportsFrontierArms,
  supportsDryApproaches,
  verifyFrontierStock,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  collectorBankCatalog,
  urbanContactCatalog,
} from "../../../apps/client/composition/site/urban-seam.edition";
import {
  installPinnedSiteProviders,
  bundledSite,
  siteForLock,
} from "../../../apps/client/composition/site-installation";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import {
  splitCollectorSheets,
  splitGroundSheet,
  splitWetCourse,
  sheetHashes,
} from "../../../apps/client/rendering/site/transport/streams";
import {
  Survey,
  full,
  box,
  type Section,
} from "../../../apps/client/composition/transport/collector-span/native";
import { type Face, type Point, clippedPatchElevation } from "@scenurgy/generation/routes/mesh";
import { literalScale as L } from "@scenurgy/settlement-pack/transport/literal-exact";
import { corners } from "../settlement/street-lanes";
import { compareCollectorReach } from "./collector-reach";
import {
  inspectCollectorJoint,
  type CollectorJoint,
} from "../../../apps/client/composition/transport/collector-span/mated";
const id = (x: string) => parseDurableId("banklink:" + x, "");
const signal = new AbortController().signal;
async function bankWorld(seed: number, pitch: number, lane: number, rotate: boolean, relief = 2) {
  const [kit, host] = await Promise.all([bundledSite(), installedWorldGeneration()]);
  const genesis = {
    world: id("head"),
    timeline: id("branch"),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const { xy, site } = bankSketch(pitch, lane, rotate, relief);
  const outcome = await host.handle(journal, canonicalJson(siteDraft(genesis, site)), signal);
  if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(saved));

  return { kit, xy, journal, cold, saved };
}

function bankSketch(pitch: number, lane: number, rotate: boolean, relief: number) {
  const xy = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const size = 33;
  const samples: SiteSample[] = [];
  for (let x = 0; x < size; x++)
    for (let z = 0; z < size; z++)
      if (!x || !z || x === size - 1 || z === size - 1)
        samples.push({ at: xy(x, z), layer: "water", value: z === (rotate ? 19 : 20) ? 1 : 0 });
  for (const z of [5, 31]) samples.push({ at: xy(0, z), layer: "height", value: 0.75 });
  // The Director requests only two dry scopes and ordinary road/river
  // continuations. No bridge, throat, portals or trimmed corners are injected.
  const zone = {
    count: [2, 2] as const,
    subdivide: true as const,
    collectorLane: lane,
    transverseLane: lane,
  };
  const site: SiteSketch = {
    size,
    cellSize: pitch,
    style: { hue: 192, period: 0.8, richness: 0.4 },
    rivers: 0,
    lakes: 0,
    relief,
    vegetation: 0,
    items: [],
    links: [],
    samples,
    features: [{ id: "brook", kind: "river" }],
    courses: [
      { id: "north", layer: "road", vertices: [xy(0, 5), xy(20, 5)] },
      { id: "south", layer: "road", vertices: [xy(0, 31), xy(20, 31)] },
    ],
    frontages: [
      {
        ...zone,
        id: "homes",
        min: xy(-34, -15),
        end: xy(-2, 20),
        type: "built:MultiFamily",
        floors: [3, 4],
      },
      { ...zone, id: "shops", min: xy(-34, 20), end: xy(-2, 48), type: "built:Shop" },
    ],
  };
  return { xy, site };
}
async function verifyBanks(seed: number, pitch: number, lane: number, rotate: boolean) {
  const { kit, xy, journal, cold, saved } = await bankWorld(seed, pitch, lane, rotate);
  // Resolve from a new signed field twice: once from the committing journal,
  // once from an independent checkpoint replay, never from a reused mesh.
  async function observe(source: WorldJournal) {
    const { plan, request } = await restoreSite(source, undefined, kit);
    const field = planSiteFrontier(request, plan, kit.stock, kit);
    if (field.kind !== "Planned") throw Error("Missing signed district");
    const low = plan.blockStreets?.find((r) => r.zone === "homes"),
      high = plan.blockStreets?.find((r) => r.zone === "shops");
    const a = low?.columns.at(-1),
      b = high?.columns[0];
    // Align actual transverse T stations at the last signed row of their page.
    const row = low?.rows
      .slice(1, -1)
      .find((r) => (r + 1) % M === 0 && high?.rows.slice(1, -1).includes(r));
    if (a === undefined || b === undefined || row === undefined)
      throw Error("No common last-page row");
    expect(plan.districts).toHaveLength(4);
    expect((b - a - 1) * pitch).toBe(rotate ? 54 : 68);
    expect(b - a - 1).toBeLessThanOrEqual(M);
    const along = rotate ? 0 : 2,
      across = rotate ? 2 : 0,
      rim = pitch / 2;
    const pages = new Map<string, ReturnType<typeof read>>();
    const page = (c: number) => {
      const [x, z] = xy(row, c);
      const p: Cell = [Math.floor(x / M), Math.floor(z / M)];
      let data = pages.get(p.join());
      if (!data) {
        data = read(field, p);
        pages.set(p.join(), data);
      }
      return data;
    };
    // Rebase in page-local coordinates before taking any float witnesses.
    const frame = (c: number, p: Cell) => {
      const [u, v] = rotate ? [p[1], p[0]] : p;
      const center = (row + 0.5 - (u + 0.5) * M) * pitch;
      const line = (c + 0.5 - (v + 0.5) * M) * pitch;
      const bed = field.sample(...xy(row, c)).y;
      const s: Section = {
        center,
        axis: along,
        bed,
        top: Math.fround(bed + 0.045),
        lane,
        walk: rim - lane,
      };
      return { line, s };
    };
    const survey = new Survey();
    const ends = [];
    for (const [c, sign] of [
      [a, 1],
      [b, -1],
    ] as const) {
      const pos = xy(row, c),
        turn = Number(rotate) + (sign < 0 ? 2 : 0);
      const { near, far, body, p } = await page(c);
      const { line, s } = frame(c, p);
      const motor = issuedCollector(field, ...pos);
      expect(motor?.junction?.arms).toBe(15 ^ (1 << turn));
      const selected = splitCollectorSheets(near, body, pos);
      if (!selected || !motor?.junction) throw Error("No retained cap");
      expect(motor.junction.transverse.lane).toBe(lane);
      expect(motor.lane).toBe(lane);
      expect(motor.kerb).toBe(0.12);
      expect(s.bed).toBe(1.5);
      const prefix = ["street", "collector", ...pos, "junction", ""].join(".");
      const panels = (mesh: SiteGeometry) =>
        mesh.batches.flatMap((m) =>
          m.parts
            .filter((r) => r.part.startsWith(prefix))
            .map((r) => ({ name: r.part.slice(prefix.length), points: corners(m, r) })),
        );
      const parts = panels(near);
      expect(panels(far)).toEqual(parts);
      // In the transverse direction only the INLAND mouth is an issued Routes arm.
      // Four lip panels tile the two motor lanes despite the different colour inlays.
      const extent = (name: string) => {
        const [piece, ...extra] = parts.filter((v) => v.name === name);
        if (!piece || extra.length) throw Error("Missing or repeated panel: " + name);
        const u = piece.points.map((q) => q[across] - s.center),
          v = piece.points.map((q) => sign * (q[along] - line));
        const snap = (n: number) => Number(n.toFixed(4));
        return [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)].map(snap);
      };
      const cuts = [-lane, -motor.stripe / 2, 0, motor.stripe / 2, lane];
      const inwards = String((turn + 2) % 4),
        outward = String(turn);
      const exits = parts.filter((p) => p.name.startsWith(outward + "."));
      expect(exits.map((p) => p.name).sort()).toEqual([outward + ".kerb", outward + ".walk"]);
      for (let k = 1; k < cuts.length; k++)
        expect(extent(inwards + ".crossing.lip." + String(k))).toEqual([
          cuts[k - 1],
          cuts[k],
          -rim,
          -rim + 0.08,
        ]);
      expect(extent(outward + ".kerb")).toEqual([-lane, lane, lane, lane + 0.12]);
      expect(extent(outward + ".walk")).toEqual([-lane, lane, lane + 0.12, rim]);
      const cornersAtRim = parts.filter(
        (g) => g.name.startsWith("corner.") && g.name.endsWith(".walk"),
      );
      expect(cornersAtRim).toHaveLength(4);
      for (const piece of cornersAtRim) {
        const [x0, x1, z0, z1] = extent(piece.name);
        expect(Number(x1) - Number(x0)).toBeCloseTo(1.13, 4);
        expect(Number(z1) - Number(z0)).toBeCloseTo(1.13, 4);
      }
      // A re-labelled flush return is not a route grant, even if the solid passes.
      const changed = {
        ...near,
        batches: near.batches.map((batch) => ({
          ...batch,
          parts: batch.parts.map((run) =>
            run.part === prefix + outward + ".walk"
              ? { ...run, part: prefix + outward + ".crossing.lip.1" }
              : run,
          ),
        })),
      };
      expect(supportsDryApproaches(field, changed, body, p)).toBe(false);

      const cap = box(s, line - rim, line + rim);
      for (const stream of ["geometry", "collision"] as const) {
        const mesh = survey.read(selected.sheets.path[stream], cap);
        if (!mesh) throw Error("no surveyed path");
        // Read the hub, four physical arms and four corners separately; each
        // closure uses the reader's unmodified 48-face coverage bound.
        const strips = [
          [-rim, -lane],
          [-lane, lane],
          [lane, rim],
        ] as const;
        for (const [i, j] of strips)
          for (const [l, r] of strips)
            expect(full(mesh.faces, box(s, line + i, line + j, l, r), s.top)).toBe(true);
      }
      // A terrain quad belongs to its low station, not necessarily to its
      // neighboring road's delivery. Inspect exactly the first 750 mm outside
      // the rim. A single off-grade patch disproves a level full-depth approach.
      const earth = await page(c - (sign < 0 ? 1 : 0));
      const { line: y, s: soil } = frame(c, earth.p);
      const cut = y + sign * rim;
      const seat = box(soil, Math.min(cut, cut + sign * 0.75), Math.max(cut, cut + sign * 0.75));
      const land = splitGroundSheet(earth.near, earth.body);
      if (!land) throw Error("no land");
      const profiles = [];
      for (const stream of ["geometry", "collision"] as const) {
        const data = survey.read(land[stream], seat);
        if (!data) throw Error("no bed");
        const h = data.faces.flatMap((f) => clippedPatchElevation(f, seat) ?? []);
        const profile = [
          Math.min(...h.map((t) => t.min)) / L,
          Math.max(...h.map((t) => t.max)) / L,
        ];
        expect(full(data.faces.map(project), seat, 0)).toBe(true);
        expect(Math.max(...profile) - Math.min(...profile)).toBeGreaterThan(0.09);
        expect(Math.max(...profile)).toBeGreaterThan(s.top - 0.75);
        profiles.push(profile);
      }
      expect(profiles[0]).toEqual(profiles[1]);
      ends.push({ pos, profile: profiles[0], hash: await sheetHashes(selected.sheets.path) });
    }
    // Follow the issued river port only inside this one bounded gap. The
    // water witness is centred between wet stations, not the road endpoints.
    const channel = field.ports.find(
      (p) => p.kind === "river" && p.feature === "brook" && p.out.join() === xy(-1, 0).join(),
    );
    if (!channel) throw Error("No river continuation");
    const water = Array.from({ length: b - a - 1 }, (_, i) => a + i + 1).filter(
      (c) => field.sample(...xy(row, c)).port === channel.id,
    );
    const first = water[0],
      last = water.at(-1);
    if (first === undefined || last === undefined) throw Error("No river stations");
    const wet = await page(first),
      surface = splitWetCourse(wet.near, wet.body, signal);
    if (!surface) throw Error("No water stream");
    const { s, line: start } = frame(first, wet.p);
    const line = start + ((last - first) * pitch) / 2;
    const band = box(s, line - 0.5, line + 0.5),
      fluid = survey.read(surface.fluid, band);
    if (!fluid) throw Error("No measured fluid");
    expect(full(fluid.faces.map(project), band, 0)).toBe(true);
    const peak = Math.max(...(await Promise.all(pages.values())).map((result) => result.charge));
    return { ends, water, peak, faces: 8192 - survey.remaining };
  }
  const first = await observe(journal);
  expect(await observe(cold)).toEqual(first);
  expect(first.ends.map((q) => q.profile?.map((m) => Math.round(m * 1000)))).toEqual(
    rotate
      ? [
          [954, 1055],
          [721, 837],
        ]
      : [
          [966, 1110],
          [844, 1064],
        ],
  );
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}
function project(f: Face): Face {
  const flat = ([x, , z]: Point): Point => [x, 0, z];
  return {
    ...f,
    points: [flat(f.points[0]), flat(f.points[1]), flat(f.points[2])],
    min: flat(f.min),
    max: flat(f.max),
  };
}
async function read(field: SiteFrontier, p: Cell) {
  const near = buildFrontierBlock(field, p).geometry,
    far = buildFrontierBlock(field, p, "far").geometry;
  if (!near || !far) throw Error("Missing delivery");
  for (const view of [near, far]) {
    expect(verifyFrontierStock(field, p, view)).toBe(true);
  }
  // Cook the real near body only. The independent far cut is matched by
  // its indexed coordinates above, not by assuming a second physics mesh.
  expect(supportsFrontierArms(field, p, near)).toBe(true);
  const placed = field.growth?.plots(p).map((z) => z.item) ?? [];
  const support = await readSiteSurfaces(
    near,
    { placed, size: M, cellSize: field.plan.cellSize },
    signal,
    undefined,
    densePageBytes,
  );
  const body = support?.contacts.find((c) => c.owner === null);
  if (!body) throw Error("Missing terrain contact");
  expect(supportsDryApproaches(field, near, body, p)).toBe(true);
  const contact = frontierContactBytes(near, new Map(placed.map((z) => [z.id, z.y])));
  if (contact === undefined) throw Error("No contact charge");
  const charge =
    Math.max(frontierPacketBytes(near), frontierPacketBytes(far)) +
    contact +
    frontierDisplayKeyBytes(near);
  expect(charge).toBeLessThan(densePageBytes);

  return { near, far, body, p, charge };
}
it.each([
  [31007, 8.5, 3, false],
  [7376, 9, 3.25, true],
] as const)(
  "restores real motor lips but no open collector pair over the river, seed %i",
  verifyBanks,
  45000,
);

// Opposite axes, different signed pages and lane widths. The retained
// road is an occupied joint: it never becomes an available bridge socket.
it.each([
  [
    9811,
    8.5,
    3,
    false,
    "homes",
    [
      [-25, 15],
      [-24, 15],
    ],
    0,
  ],
  [
    7376,
    9,
    3.25,
    true,
    "shops",
    [
      [23, -17],
      [23, -16],
    ],
    2,
  ],
] as const)(
  "measures both occupied sides across a signed page seam, seed %i",
  async (seed, pitch, lane, rotate, zone, pair, axis) => {
    const { journal, cold, saved } = await bankWorld(seed, pitch, lane, rotate, 0);
    const request: CollectorJoint = {
      pair,
      zone,
      minimumLaneMm: lane * 1000,
      minimumWalkMm: 1120,
      bearingMm: 750,
    };
    const first = await inspectCollectorJoint(journal, request, signal);
    if (!first) throw Error("No mated cut");
    const second = await inspectCollectorJoint(
      cold,
      { ...request, pair: [pair[1], pair[0]] },
      signal,
    );
    expect(second?.fingerprint).toBe(first.fingerprint);
    expect(first.kind).toBe("AlreadyJoined");
    expect(first.current()).toBe(true);
    expect(first.axis).toBe(axis);
    expect(first.lanes).toEqual([lane, lane]);
    expect(first.bed).toBe(0);
    expect(first.top).toBe(Math.fround(0.045));
    for (const m of first.clearWalks) expect(m).toBeCloseTo(1.13, 4);
    expect(Math.max(...first.bytes)).toBeLessThan(densePageBytes);
    expect(first.faces).toBeLessThan(8192);
    const probe = (change: Partial<CollectorJoint>) =>
      inspectCollectorJoint(cold, { ...request, ...change }, signal);
    expect(await probe({ minimumLaneMm: lane * 1000 + 1 })).toBeUndefined();
    // A nominal 1.13 m walk does not authorize even a fraction over
    // the smaller actual float cut. Keep both shoulders, not their average.
    expect(await probe({ minimumWalkMm: 1130 })).toBeUndefined();
    if (rotate) {
      expect(
        await probe({
          zone: "homes",
          pair: [
            [16, -17],
            [15, -17],
          ],
        }),
      ).toBeUndefined(); // lot collar
      expect(
        await probe({
          pair: [
            [23, -17],
            [22, -17],
          ],
        }),
      ).toBeUndefined(); // no river arm
    } else {
      // An already mated transverse T with the junction on the high page.
      const branch = await probe({
        zone: "shops",
        pair: [
          [-25, 40],
          [-25, 39],
        ],
      });
      expect(branch?.axis).toBe(2);
      expect(branch?.lanes).toEqual(first.lanes);
    }
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    const blocked = await bankWorld(seed, pitch, lane, rotate);
    expect(await inspectCollectorJoint(blocked.cold, request, signal)).toBeUndefined();
    // Check the actual failed seat independently. Equal dry station heights
    // are insufficient: this strip also cuts triangles from off-axis neighbours.
    const { plan, request: original } = await restoreSite(blocked.cold, undefined, blocked.kit);
    const field = planSiteFrontier(original, plan, blocked.kit.stock, blocked.kit);
    if (field.kind !== "Planned") throw Error("No recovered terrain");
    const a = pair[0],
      b = pair[1],
      y = field.sample(a[0], a[1]).y;
    expect(field.sample(b[0], b[1]).y).toBe(y);
    const ground = await read(field, [Math.floor(a[0] / M), Math.floor(a[1] / M)]);
    const floor = splitGroundSheet(ground.near, ground.body);
    if (!floor) throw Error("No indexed ground");
    const seam = (M * pitch) / 2;
    const seat = box(
      { axis, center: seam - pitch / 2, top: y + 0.045, bed: y, lane, walk: pitch / 2 - lane },
      seam - 0.75,
      seam + 0.75,
    );
    const survey = new Survey();
    for (const stream of [floor.geometry, floor.collision]) {
      const soil = survey.read(stream, seat);
      if (!soil) throw Error("No soil read");
      expect(full(soil.faces.map(project), seat, 0)).toBe(true);
      expect(full(soil.faces, seat, y)).toBe(false);
    }
  },
  45000,
);

// The author controls junction centres and both independent service demands.
// No draft carries a pre-fabricated road, finished height or surveyed token.
function bankRequest(
  pitch: number,
  lane: number,
  rotate: boolean,
  reverse = false,
  row = -19,
  relief = 0,
) {
  const { xy, site } = bankSketch(pitch, lane, rotate, relief);
  const zones = site.frontages;
  if (!zones) throw Error("No authorized volumes");
  const edge = (flip: boolean): readonly [Cell, Cell] =>
    flip ? [xy(row, 24), xy(row, 15)] : [xy(row, 15), xy(row, 24)];
  const uses = zones.map((z, i) => ({
    ...z,
    bank: { river: "brook", between: edge(reverse !== (i === 0)) },
  }));
  return { xy, site: { ...site, frontages: reverse ? uses.reverse() : uses } };
}

async function birth(seed: number, site: SiteSketch) {
  const kit = await siteForLock(collectorBankCatalog);
  const genesis = {
    world: id("head"),
    timeline: id("branch"),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const before = journal.snapshot();
  const result = await host.handle(canonicalJson(siteDraft(genesis, site)), signal);
  if (result.kind !== "Committed") {
    // An unresolved attempt can retain a retryable command claim. It
    // cannot publish even one arm or advance the durable event cursor.
    expect(result.kind).toBe("Unresolved");
    expect(journal.head()).toBe(before.head);
    expect(journal.read()).toBe(before.view);
    expect(journal.batches(undefined, 1)).toEqual([]);
    expect(journal.batchAtRevision(1)).toBeUndefined();
    expect(journal.commandReceipts(0, 1)).toEqual([]);
    return;
  }
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(genesis, structuredClone(saved));
  const { plan, request } = await restoreSite(cold, undefined, kit);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error("No complete recovery");
  return { kit, field, cold, saved, request, plan };
}

it.each([
  [31007, 8.5, 3, false],
  [7376, 9, 3.25, true],
] as const)(
  "prepares both dry outward rims on one fresh grant and leaves the named river open, seed %i",
  async (seed, pitch, lane, rotate) => {
    async function inspect(reverse: boolean) {
      const { xy, site } = bankRequest(pitch, lane, rotate, reverse);
      const created = await birth(seed, site);
      if (!created) throw Error("No paired publication");
      const { kit, field, cold, saved, request, plan } = created;
      const streets = plan.blockStreets;
      if (!streets || streets.length !== 2) throw Error("Incomplete network");
      expect(plan.districts).toHaveLength(4);
      for (const r of streets)
        expect(r.bank).toEqual({ river: "brook", between: [xy(-19, 15), xy(-19, 24)] });
      // An unapproved reader or a torn receipt cannot reproduce even one lip.
      const old = await siteForLock(urbanContactCatalog);
      expect(planSiteFrontier(request, plan, old.stock, old).kind).toBe("Unresolved");
      const damaged = structuredClone(streets);
      const broken = damaged[1];
      if (!broken) throw Error("No second arm");
      Reflect.deleteProperty(broken, "bank");
      expect(
        planSiteFrontier(request, { ...plan, blockStreets: damaged }, kit.stock, kit).kind,
      ).toBe("Unresolved");

      const row = -19,
        axis = rotate ? 0 : 2,
        across = rotate ? 2 : 0;
      const mid = xy(Math.floor(row / M), 2);
      const centerPage = await read(field, mid);
      const { near, far, body } = centerPage;
      const rim = pitch / 2;
      const s: Section = {
        axis,
        center: (row + 0.5 - (Math.floor(row / M) + 0.5) * M) * pitch,
        bed: 0,
        top: Math.fround(0.045),
        lane,
        walk: rim - lane,
      };
      const faces = [];
      for (const [zone, c, sign] of [
        ["homes", 15, 1],
        ["shops", 24, -1],
      ] as const) {
        const hub = xy(row, c),
          tip = xy(row, c + sign);
        expect(issuedCollector(field, ...hub)?.junction?.arms).toBe(15);
        expect(issuedCollector(field, ...tip)?.dryEnd).toBe(sign);
        expect(field.sample(...xy(row, c + 2 * sign)).road).toBe(false);
        // Verify the already mated hub edge independently, including both
        // labelled lanes, both footways and their cross-page native contact.
        const joint = await inspectCollectorJoint(
          cold,
          {
            zone,
            pair: reverse ? [tip, hub] : [hub, tip],
            minimumLaneMm: lane * 1000,
            minimumWalkMm: 1120,
            bearingMm: 750,
          },
          signal,
        );
        if (!joint) throw Error("No measured inward joint");
        expect(joint.axis).toBe(axis);
        expect(joint.lanes).toEqual([lane, lane]);
        expect(joint.bed).toBe(0);
        expect(joint.clearWalks.every((w) => w > 1.12999)).toBe(true);
        expect(joint.bytes.every((q) => q < densePageBytes)).toBe(true);
        // Then survey the OTHER end. This is in the same middle signed page
        // for both banks. The half-open terrain owns the whole seat, not an
        // extrapolated centre sample. Cover the complete station up to the
        // free rim and actual untouched ground 750 mm on both sides of it.
        const cut = sign * (1 - M / 2) * pitch;
        const [lo, hi] = sign > 0 ? [cut - pitch, cut] : [cut, cut + pitch];
        const section = box(s, lo, hi),
          seat = box(s, cut - 0.75, cut + 0.75);
        const survey = new Survey();
        const streams = [];
        for (const detail of [near, far]) {
          const span = splitCollectorSheets(detail, body, tip);
          if (!span) throw Error("No measured open end");
          const keys = [...span.selected].map((m) => m.part.split(".").slice(4).join(".")).sort();
          expect(keys).toEqual([
            "kerb.left.pass",
            "kerb.right.pass",
            "lane.left",
            "lane.left.divider",
            "lane.right",
            "lane.right.divider",
            "walk.left.pass",
            "walk.right.pass",
          ]);
          for (const channel of ["geometry", "collision"] as const) {
            const road = survey.read(span.sheets.path[channel], section);
            const soil = survey.read(span.sheets.ground[channel], seat);
            if (!road || !soil) throw Error("Unmeasurable road or bearing");
            expect(full(road.faces, section, s.top)).toBe(true);
            expect(full(soil.faces, seat, s.bed)).toBe(true);
            const points = road.faces.flatMap((f) => f.points);
            // Force the REAL strip endpoints, each lane edge and both kerb cuts.
            for (const end of [lo, hi]) {
              const coords = [
                ...new Set(points.filter((p) => p[axis] === end * L).map((q) => q[across] / L)),
              ].sort((a, b) => a - b);
              expect(coords).toEqual(
                [-rim, -lane - 0.12, -lane, -0.06, 0, 0.06, lane, lane + 0.12, rim].map((u) =>
                  Math.fround(s.center + u),
                ),
              );
            }
            expect(points.every((p) => p[axis] >= lo * L && p[axis] <= hi * L)).toBe(true);
          }
          streams.push(await sheetHashes(span.sheets.path));
        }
        expect(streams[1]).toEqual(streams[0]);
        faces.push(streams[0]);
      }
      const open = Array.from({ length: 6 }, (_, i) => field.sample(...xy(row, 17 + i)));
      expect(open.some((t) => t.water)).toBe(true);
      expect(open.every((t) => !t.road && !t.bridge)).toBe(true);
      if (!reverse) {
        // A tile label only chooses where to inspect the named river.
        // The observation itself requires the complete indexed water band.
        const wet = open.flatMap((q, i) => (q.water ? [i] : []));
        const band = ((Number(wet[0]) + Number(wet.at(-1)) + 1 - open.length) * pitch) / 2;
        const neighbor = (step: number): Cell =>
          axis === 0 ? [mid[0] + step, mid[1]] : [mid[0], mid[1] + step];
        const before = await read(field, neighbor(-1)),
          after = await read(field, neighbor(1));
        await compareCollectorReach(s, [before, centerPage, after], band, project, signal);
      }
      expect(cold.captureRootCheckpoint()).toEqual(saved);
      return { streets, faces };
    }
    const straight = await inspect(false);
    expect(await inspect(true)).toEqual(straight);
  },
  45000,
);

it("refuses unpaired, out-of-page, occupied, mismatched or ungraded bank grants atomically", async () => {
  const { site, xy } = bankRequest(8.5, 3, false);
  const [a, b] = site.frontages;
  if (!a || !b) throw Error("No bilateral request");
  const unilateral = { ...b };
  Reflect.deleteProperty(unilateral, "bank");
  for (const attempt of [
    { ...site, frontages: [a, unilateral] },
    bankRequest(8.5, 3, false, false, -16).site, // lateral soil would require a third page
    { ...site, frontages: [a, { ...b, transverseLane: 3.125 }] },
    { ...site, frontages: [a, { ...b, bank: { ...b.bank, river: "another" } }] },
    {
      ...site,
      courses: [
        ...(site.courses ?? []),
        { id: "occupied", layer: "road" as const, vertices: [xy(0, 16), xy(13, 16)] },
      ],
    },
    bankRequest(8.5, 3, false, false, -19, 2).site,
  ])
    expect(await birth(31007, attempt)).toBeUndefined();
}, 35000);

function studyKit(ground = preparedDrySitePack, junction = preparedJunctionSitePack) {
  return installPinnedSiteProviders(
    [
      ["blockstreet", "1.0.0"],
      ["civic-fixtures", "1.0.0"],
      ["district", "1.0.0"],
      ["feeder", "1.0.0"],
      ["feederbranches", "1.0.0"],
      ["fold", "1.0.0-4500.205.either"],
      ["furnish", "1.0.0"],
      ["hollow", "1.1.0"],
      ["karst", "1.2.0"],
      ["move", "1.0.0"],
      ["orientation", "1.0.0"],
      ["palette", "1.1.0"],
      ["parcelinfill", "1.0.0"],
      ["props", "1.0.0"],
      ["regional", "1.0.0"],
      ["rift", "1.2.0-4500.205.either.4850.38"],
      ["rooms", "1.6.0"],
      ["rural-fittings", "1.0.0"],
      ["station-fixtures", "1.0.0"],
      ["street-fixtures", "1.1.0"],
      ["streetfronts", "1.0.0"],
      ["streetlanes", "1.0.0"],
      ["streetribbons", "1.0.0"],
      ["streetsections", "1.0.0"],
      ["traverse", "1.0.0"],
      ["urbanblocks", "1.0.0"],
      ["utility-fixtures", "1.0.0"],
    ],
    [ground, junction, urbanLateralSitePack, urbanContactSitePack, compactCommercialSiteBuildings],
  );
}

function studySource(
  seed: number,
  catalog: string,
  pitch: number,
  lane: number,
  rotate: boolean,
  reverse: boolean,
) {
  const genesis = {
    world: id("fresh"),
    timeline: id("start"),
    seed: parseWorldSeed(seed),
    catalog,
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const { site } = bankRequest(pitch, lane, rotate, reverse);
  const draft = siteDraft(genesis, site);
  const grant = (i: number, reach = 13000, drop = 250, cut = 375, path = i) => {
    const z = site.frontages[i];
    if (!z) throw Error("No zone");
    return author.require(
      "prepare" + String(i),
      "streetjunctions:prepare",
      z.id,
      author.shape("frontage" + String(path) + "Bank"),
      z.bank.river,
      reach,
      drop,
      cut,
    );
  };
  const input = (a = grant(0), b: ReturnType<typeof grant> | null = grant(1)) =>
    canonicalJson({
      ...draft,
      expectedRevision: 0,
      constraints: [...draft.constraints, a, ...(b ? [b] : [])],
    });
  return { journal, draft, grant, input };
}

it.each([
  [31007, 8.5, 3, false],
  [7376, 9, 3.25, true],
] as const)(
  "measures a fresh commissioned ground band, seed %i",
  async (seed, pitch, lane, rotate) => {
    const kit = await studyKit();
    expect(kit.metadata.lock).toBe(
      "5a5da0a1194589baef4d92e3ae1d7bb2adc49d83591d343c854f0f9c9d529db1",
    );
    const { journal, input } = studySource(seed, kit.metadata.lock, pitch, lane, rotate, false);
    const initial = journal.snapshot();
    const work = new AbortController();
    const proof = await reviewPreparedBand(journal, kit, input(), work.signal);
    // A separate recipient re-admits the original JSON. A command hash or an old field by itself is never accepted as a source.
    const receiver = await reviewPreparedBand(
      new WorldJournal(journal.head()),
      kit,
      input(),
      signal,
    );
    const reversed = studySource(seed, kit.metadata.lock, pitch, lane, rotate, true);
    const other = await reviewPreparedBand(reversed.journal, kit, reversed.input(), signal);
    if (!proof || !receiver || !other) throw Error("Unmeasured source");
    expect(receiver.source).toBe(proof.source);
    expect(other.source).not.toEqual(proof.source);
    expect(other.pages).toEqual(proof.pages);
    expect(other.section).toEqual(proof.section);
    expect(other.field.plan.blockStreets).toEqual(proof.field.plan.blockStreets);
    expect(proof.field.plan.districts).toHaveLength(4);
    const [lo, mid, hi] = await Promise.all(proof.pages.map((p) => read(proof.field, p)));
    if (!lo || !mid || !hi) throw Error("Missing ordered owners");
    const held = [lo, mid, hi] as const;

    // The far wet edge remains real and untouched. The historic study
    // permits no such overrun, even before imposing our tighter run bound.
    const beyond = (M * pitch) / 2 - 0.125;
    const stream = splitWetCourse(mid.near, mid.body, signal);
    if (!stream) throw Error("Missing protected liquid");
    const overlap = box(proof.section, (-M * pitch) / 2 + beyond, (M * pitch) / 2);
    const water = new Survey().read(stream.fluid, overlap);
    expect(water?.faces.some((f) => clippedPatchElevation(f, overlap))).toBe(true);
    expect(dryWindow(proof.section, held, beyond, signal)).toBeUndefined();

    // Remove supporting contact under the first half pitch on its actual
    // donor, leaving the visible plane and every address unchanged.
    const broken = structuredClone(lo.body);
    const strip = box(proof.section, (M * pitch) / 2, (M * pitch) / 2 + pitch / 2);
    let moved = 0;
    for (let i = 0; i < broken.positions.length; i += 3) {
      const x = Number(broken.positions[i]) * L,
        z = Number(broken.positions[i + 2]) * L;
      if (
        x >= strip.x0 &&
        x <= strip.x1 &&
        z >= strip.z0 &&
        z <= strip.z1 &&
        broken.positions[i + 1] === proof.section.bed
      ) {
        broken.positions[i + 1] = proof.section.bed - 0.03125;
        moved++;
      }
    }
    expect(moved).toBeGreaterThan(0);
    expect(proposeBeds(proof, [{ ...lo, body: broken }, mid, hi], 0, signal)).toBeUndefined();
    expect(proposeBeds(proof, [mid, mid, hi], 0, signal)).toBeUndefined();

    const report = [];
    for (const level of [0, 1, 2] as const) {
      const models = proposeBeds(proof, held, level, signal);
      if (!models) throw Error("No closed candidate");
      const result = assessBeds(receiver, held, level, models, signal);
      if (!result) throw Error("No independent bearing");
      expect(result.area).toBe(26 * pitch);
      expect(result.volume).toBe((26 * pitch) / 8);
      expect(result.upper).toBe(-0.25);
      expect(result.lower).toBe(-0.375);
      expect(result.faces).toBeLessThan(8192);
      expect(result.bytes).toBe([8064, 6192, 4320][level]);
      expect(result.charges[2]).toBe(hi.charge);
      expect(assessBeds(other, held, level, models, signal)).toBeUndefined();
      expect(
        assessBeds(proof, held, level, models, signal, Math.max(...result.charges) - 1),
      ).toBeUndefined();
      const short = structuredClone(models),
        low = short[0],
        middle = short[1];
      if (!low || !middle) throw Error("Missing half-pitch");
      expect(
        assessBeds(
          proof,
          held,
          level,
          [{ ...low, frame: middle.frame }, ...short.slice(1)],
          signal,
        ),
      ).toBeUndefined();
      const body = middle.collision[0];
      body.positions[1] = Number(body.positions[1]) - 0.03125;
      expect(assessBeds(proof, held, level, short, signal)).toBeUndefined();
      const draw = low.geometry[0];
      draw.indices[0] = Number(draw.indices[1]);
      expect(assessBeds(proof, held, level, [low, ...models.slice(1)], signal)).toBeUndefined();
      report.push(models.map((m) => m.collision[0]));
    }
    expect(report[1]).toEqual(report[0]);
    expect(report[2]).toEqual(report[0]);
    work.abort();
    expect(proposeBeds(proof, held, 0, signal)).toBeUndefined();
    expect(journal.head()).toBe(initial.head);
    expect(journal.read()).toBe(initial.view);
    expect(journal.commandReceipts(0, 1)).toEqual([]);
    expect(journal.batches(undefined, 1)).toEqual([]);
  },
  40000,
);

it("requires original typed reciprocal consent and never dispatches the commissioned ground band to the writer", async () => {
  const kit = await studyKit();
  const { journal, grant, input, draft } = studySource(
    31007,
    kit.metadata.lock,
    8.5,
    3,
    false,
    false,
  );
  const start = journal.snapshot();
  const old = await siteForLock(collectorBankCatalog);
  const archived = studySource(31007, old.metadata.lock, 8.5, 3, false, false);
  expect(await reviewPreparedBand(archived.journal, old, archived.input(), signal)).toBeUndefined();
  expect(await reviewPreparedBand(journal, { ...kit }, input(), signal)).toBeUndefined();
  await expect(studyKit({ ...preparedDrySitePack })).rejects.toThrow();
  await expect(studyKit(preparedDrySitePack, { ...preparedJunctionSitePack })).rejects.toThrow();
  for (const command of [
    canonicalJson({ ...draft, expectedRevision: 0 }),
    input(grant(0), null),
    input(grant(0), grant(1, 13000, 250, 375, 0)),
    input(grant(0), grant(1, 12500)),
    input(grant(0, 13000, 250, 250), grant(1, 13000, 250, 250)),
    input(grant(0, 13100), grant(1, 13100)),
    input(grant(0, 30000), grant(1, 30000)),
    canonicalJson({ ...draft, constraints: [...draft.constraints, grant(0), grant(1)] }),
  ])
    expect(await reviewPreparedBand(journal, kit, command, signal)).toBeUndefined();
  expect(await reviewPreparedBand(journal, kit, input(), AbortSignal.abort())).toBeUndefined();
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const result = await host.handle(input(), signal);
  expect(result.kind).toBe("Unresolved");
  expect(journal.head()).toBe(start.head);
  expect(journal.read()).toBe(start.view);
  expect(journal.commandReceipts(0, 1)).toEqual([]);
  expect(journal.batches(undefined, 1)).toEqual([]);
}, 30000);
