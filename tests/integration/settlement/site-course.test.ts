import { buildSiteGeometry, observeRiverSpans } from "@scenurgy/settlement-pack";
import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { Cell, SiteSketch } from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  restoreSite,
  riparianSitePack,
  siteAuthority,
  siteDraft,
  siteGeneration,
  traverseSitePack,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import {
  observeCoursePassage,
  type CoursePassage,
} from "@scenurgy/settlement-pack/specialists/course";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { siteForLock, stockSite } from "../../../apps/client/composition/site-installation";
import { materializeSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { excursion } from "./site-footpath";

const signal = new AbortController().signal;
const east: CoursePassage = { from: "rest", to: "fount", course: "course.low", first: 1, last: 2 };
const north = { ...east, course: "course.high" };
function sketch(wet: boolean, transpose = false): SiteSketch {
  const at = (x: number, z: number): Cell => (transpose ? [z, x] : [x, z]);
  return {
    size: 19,
    cellSize: wet ? 1.35 : 2.7,
    style: { period: 0.64, richness: 0.38, hue: 31 },
    relief: 1.3,
    vegetation: 0.28,
    rivers: 0,
    lakes: 0,
    courses: [
      { id: "low", layer: "road", vertices: [at(3, 8), at(5, 8), at(13, 8), at(15, 8)] },
      ...(wet
        ? []
        : [
            {
              id: "high",
              layer: "road" as const,
              vertices: [at(3, 8), at(3, 4), at(15, 4), at(15, 8)],
            },
          ]),
    ],
    ...(wet && {
      zones: [{ id: "slot", vertices: [at(7, 8), at(12, 8), at(12, 9), at(7, 9)] }],
      features: [{ id: "flow", kind: "river" as const, zones: ["slot"], crossing: true as const }],
    }),
    samples: [],
    items: [
      { id: "rest", form: "rest", pin: at(2, 8) },
      { id: "fount", form: "waterSource", pin: at(16, 8) },
    ],
    links: [
      { from: east.from, to: east.to, kind: "connect", distance: 1, ...(wet && { via: "flow" }) },
    ],
  };
}
async function source(survey: SiteSketch, legacy = false, kit?: SiteInstallation) {
  const installation =
    kit ??
    (await (legacy
      ? stockSite()
      : siteForLock("5d986077686b698d6b689fa88a88e722c8b7d450a87945551e435c309b1f6262")));
  const root = {
    world: parseDurableId("walk:origin", ""),
    timeline: parseDurableId("walk:one", ""),
    seed: parseWorldSeed(183926),
    catalog: installation.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const draft = siteDraft(root, survey);
  const gate = new GenerationGateway(installation.metadata, siteAuthority(root, installation));
  const ready = await gate.admit(draft);
  if (ready.kind !== "Admitted") throw Error("Missing admitted generation");
  return { installation, root, ir: ready.ir, hash: ready.hash, draft, gate };
}
async function physical(wet: boolean, transpose = false, survey = sketch(wet, transpose)) {
  const command = await source(survey);
  const { root, installation, draft } = command;
  const world = new WorldJournal(root);
  const host = await siteGeneration(world, undefined, { installation });
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  expect(result.outcome.hash).toBe(command.hash);
  const cold = WorldJournal.recover(root, structuredClone(world.captureRootCheckpoint()));
  const { plan, request } = await restoreSite(cold, undefined, installation);
  const log = new Telemetry("test.course", false),
    span = log.start("test.course.materialize"),
    worker = transport(log);
  let ok = false;
  try {
    const geometry = await materializeSite(
      worker.pool,
      request,
      plan,
      log,
      log.inject(span),
      signal,
      "near",
      root.catalog,
    );
    expect(worker.detached()).toBe(true);
    const surfaces = await readSiteSurfaces(geometry, plan, signal);
    const contact = surfaces?.contacts.find((c) => c.owner === null);
    if (!surfaces || !contact) throw Error("Missing transferred support");
    ok = true;
    return { ...command, request, plan, geometry, surfaces, contact };
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}

type Input = Awaited<ReturnType<typeof physical>>;

/** Find one actual upward deck-cap or dry half-arm triangle at the requested
 * location by its geometry, then damage just that indexed face. Do not search
 * by position in a builder's submission order. The rest of each road and all
 * other stock survive intact. */
function sever(input: Input, cell: Cell, transpose: boolean, deck: boolean) {
  const { geometry, contact } = structuredClone({
    geometry: input.geometry,
    contact: input.contact,
  });
  const step = input.plan.cellSize;
  const part = deck ? "bridge-deck" : "path";
  const point = (source: Pick<typeof contact, "positions" | "indices">, j: number) => {
    const i = 3 * Number(source.indices[j]);
    return [0, 1, 2].map((k) => Number(source.positions[i + k]));
  };
  for (const batch of geometry.batches)
    for (const run of batch.parts) {
      if (run.part !== part || run.owner !== null) continue;
      for (let j = run.firstFace * 3; j < (run.firstFace + run.faceCount) * 3; j += 3) {
        const triangle = [j, j + 1, j + 2].map((i) => point(batch, i));
        const local = (k: 0 | 2) =>
          triangle.reduce((s, v) => s + Number(v[k]), 0) / (3 * step) + 9 - cell[k === 0 ? 0 : 1];
        const u = local(transpose ? 2 : 0),
          v = local(transpose ? 0 : 2);
        if (
          deck
            ? Math.hypot(u, v) > 0.24 || !triangle.every((p) => p[1] === Math.fround(0.12))
            : u < 0.26 || u > 0.49 || Math.abs(v) > 0.245
        )
          continue;
        for (let f = 0; f < contact.indices.length; f += 3)
          if (triangle.every((v, t) => point(contact, f + t).every((value, k) => value === v[k]))) {
            batch.indices[j + 1] = Number(batch.indices[j]);
            contact.indices[f + 1] = Number(contact.indices[f]);
            return { geometry, contact };
          }
      }
    }
  throw Error("Missing corresponding indexed support faces");
}

/** Walk the witnessed order and its inverse with no respawn, splice or snap. */
async function walk(input: Input, stations: readonly Cell[], deck?: Cell) {
  const start = stations[0];
  if (!start) throw Error("Empty path");
  let seen = 0;
  const ticks = await excursion(
    input.plan,
    input.surfaces,
    signal,
    start,
    0,
    ({ point, move, pose }) => {
      for (const c of [...stations.slice(1), ...stations.slice(0, -1).reverse()]) {
        move(point(c));
        if (deck && deck[0] === c[0] && deck[1] === c[1]) {
          expect(input.surfaces.inspect(pose().centre, [0, -1, 0], 3)).toMatchObject({
            owner: null,
            part: "bridge-deck",
          });
          seen++;
        }
      }
    },
  );
  expect(seen).toBe(deck ? 2 : 0);
  expect(ticks).toBeGreaterThan(250);
}

it.each([false, true])(
  "measures a consecutive directed arm despite a real competing road (transpose %s)",
  async (transpose) => {
    const input = await physical(false, transpose);
    const direct = observeCoursePassage(east, input),
      detour = observeCoursePassage(north, input);
    const reverse = observeCoursePassage(
      { ...east, first: 2, last: 1, from: east.to, to: east.from },
      input,
    );
    if (direct.kind !== "Witness" || detour.kind !== "Witness" || reverse.kind !== "Witness")
      throw Error("Unavailable course");
    const axis = (u: number, v: number): Cell => (transpose ? [v, u] : [u, v]);
    expect(direct.stations.slice(direct.entry, direct.exit + 1)).toEqual(
      Array.from({ length: 9 }, (_, i) => axis(5 + i, 8)),
    );
    expect(detour.stations.slice(detour.entry, detour.exit + 1)).toEqual(
      Array.from({ length: 13 }, (_, i) => axis(3 + i, 4)),
    );
    expect(reverse.stations).toEqual([...direct.stations].reverse());
    expect(direct.supportFaces).toBe(2 * direct.stations.length + 8 * (direct.stations.length - 1));
    await walk(input, detour.stations);
    const { geometry, contact } = sever(input, axis(9, 8), transpose, false);
    for (const damage of [{ geometry }, { contact }]) {
      const cut = { ...input, ...damage };
      expect(observeCoursePassage(east, cut)).toMatchObject({
        kind: "Unresolved",
        stage: "support",
      });
      // This route is real, independently traversed above and still sound.
      // A shortest-path search over nominal road cells would miss the cut.
      expect(observeCoursePassage(north, cut)).toEqual(detour);
    }
  },
);

it.each([false, true])(
  "requires the specified deck and BOTH bearings inside the slice (transpose %s)",
  async (transpose) => {
    const input = await physical(true, transpose);
    const goal = { ...east, crossing: "flow" };
    const deck = observeRiverSpans(input.request, input.plan)?.get("flow");
    const v = observeCoursePassage(goal, input);
    if (!deck || v.kind !== "Witness") throw Error("Unmeasured named deck");
    expect(v.supportFaces).toBe(10 * v.stations.length - 8 + 4 * (deck.stations.length - 2));
    await walk(input, v.stations, deck.channel);
    const { geometry, contact } = sever(input, deck.channel, transpose, true);
    for (const damage of [{ geometry }, { contact }])
      expect(observeCoursePassage(goal, { ...input, ...damage })).toMatchObject({
        kind: "Unresolved",
        stage: "support",
      });
    expect(observeCoursePassage({ ...goal, first: 0, last: 1 }, input)).toMatchObject({
      kind: "Unresolved",
      stage: "route",
    });
    expect(observeCoursePassage({ ...goal, crossing: "other" }, input)).toMatchObject({
      kind: "Unresolved",
      stage: "source",
    });
    expect(observeCoursePassage(east, input).kind).toBe("Unresolved");
  },
);

it("requires the pinned clear rim in each indexed stream of a named 1.35 m crossing", async () => {
  const packs = [districtSitePack, traverseSitePack, riparianSitePack];
  const old = await installSiteProviders(packs);
  const installation = await installSiteProviders([
    ...packs,
    { namespace: "tread", version: "1.0.0", symbols: [], recipes: [], roadProfile: "clear-rim/v1" },
  ]);
  const { root, ir, draft } = await source(sketch(true), false, installation);
  const journal = new WorldJournal(root);
  const host = await siteGeneration(journal, undefined, { installation });
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const { request, plan } = await restoreSite(cold, undefined, installation);
  const read = async (kit: SiteInstallation) => {
    const geometry = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
    const surfaces = await readSiteSurfaces(geometry, plan, signal);
    const contact = surfaces?.contacts.find((c) => c.owner === null);
    if (!contact) throw Error("Missing indexed land");
    return { geometry, contact };
  };
  const evidence = { request, plan, ir, installation, ...(await read(installation)) };
  const goal = { ...east, crossing: "flow" };
  expect(observeCoursePassage(goal, evidence).kind).toBe("Witness");
  // Keep the exact same stations, ramp heights and centreline. Substituting
  // even one older stream must fail at support, not just lock comparison.
  const { geometry, contact } = await read(old);
  for (const mismatch of [{ geometry }, { contact }])
    expect(observeCoursePassage(goal, { ...evidence, ...mismatch })).toMatchObject({
      kind: "Unresolved",
      stage: "support",
    });
});

it("refuses aliases, unsupported levels, stale grants, another owner and an ambiguous direction", async () => {
  const input = await physical(false);
  const probe = (change: Partial<CoursePassage>) =>
    observeCoursePassage({ ...east, ...change }, input);
  for (const change of [
    { level: "upper" },
    { level: "lower" },
    { first: 1.1 },
    { last: 88 },
    { first: 2 },
    { course: "only-label" },
    { to: "other" },
    { first: 2, last: 1 },
  ] as const)
    expect(probe(change).kind).toBe("Unresolved");
  const plain = sketch(false);
  const { ir } = await source({
    ...plain,
    courses: [
      ...(plain.courses ?? []),
      {
        id: "alias",
        layer: "road",
        vertices: [
          [12, 8],
          [6, 8],
        ],
      },
    ],
  });
  expect(observeCoursePassage(east, { ...input, ir })).toMatchObject({
    kind: "Unresolved",
    stage: "source",
  });
  expect(observeCoursePassage(east, { ...input, installation: await stockSite() })).toMatchObject({
    kind: "Unresolved",
    stage: "source",
  });
  const contact = { ...input.contact, owner: "rest" };
  expect(observeCoursePassage(east, { ...input, contact })).toMatchObject({
    kind: "Unresolved",
    stage: "support",
  });
  const geometry = {
    ...input.geometry,
    batches: input.geometry.batches.map((b) => ({
      ...b,
      parts: b.parts.map((p) => (p.part === "path" ? { ...p, owner: "rest" } : p)),
    })),
  };
  expect(observeCoursePassage(east, { ...input, geometry })).toMatchObject({
    kind: "Unresolved",
    stage: "support",
  });
});
it("never advertises the observation as a registered solver operation", async () => {
  for (const legacy of [true, false]) {
    const { gate, draft } = await source(sketch(false), legacy);
    const along = author.require(
      "ride",
      "promenade:along",
      author.ref(east.from),
      author.ref(east.to),
      author.shape(east.course),
      east.first,
      east.last,
    );
    await expect(
      gate.admit({ ...draft, constraints: [...draft.constraints, along] }),
    ).rejects.toMatchObject({ code: "UnknownVocabulary" });
  }
});

it("replays the authored bend and both DDA corner choices, not the union of painted cells", async () => {
  const course = {
    id: "switch",
    layer: "road" as const,
    vertices: [
      [15, 8],
      [10, 8],
      [8, 6],
      [6, 8],
      [3, 8],
    ] as const,
  };
  const input = await physical(false, false, { ...sketch(false), cellSize: 2, courses: [course] });
  const forced = { ...east, course: "course.switch", first: 3, last: 1 };
  const v = observeCoursePassage(forced, input);
  if (v.kind !== "Witness") throw Error(canonicalJson(v));
  expect(v.stations.slice(v.entry, v.exit + 1)).toEqual([
    [6, 8],
    [7, 8],
    [7, 7],
    [8, 7],
    [8, 6],
    [9, 6],
    [9, 7],
    [10, 7],
    [10, 8],
  ]);
  await walk(input, v.stations);
  const { ir } = await source({
    ...sketch(false),
    cellSize: 2,
    courses: [
      {
        ...course,
        vertices: [
          [15, 8],
          [10, 8],
          [8, 6],
          [10, 8],
          [3, 8],
        ],
      },
    ],
  });
  expect(observeCoursePassage(forced, { ...input, ir })).toMatchObject({
    kind: "Unresolved",
    stage: "source",
  });
});

it("does not absorb an extra unrelated wet run into a named deck", async () => {
  const input = await physical(true, false, { ...sketch(true), rivers: 1 });
  expect(input.plan.rivers).toHaveLength(2);
  expect(observeRiverSpans(input.request, input.plan)?.get("flow")?.routes).toBe(1);
  expect(observeCoursePassage({ ...east, crossing: "flow" }, input)).toMatchObject({
    kind: "Unresolved",
    stage: "route",
    reason: "Unsupported",
  });
});

it("accepts a cyclic physical reindex but not a flipped or displaced second surface", async () => {
  const input = await physical(false);
  const good = observeCoursePassage(east, input);
  expect(good.kind).toBe("Witness");
  const contact = structuredClone(input.contact),
    ids = contact.indices;
  for (let i = 0; i < ids.length; i += 3) {
    const v = Number(ids[i]);
    ids[i] = Number(ids[i + 1]);
    ids[i + 1] = Number(ids[i + 2]);
    ids[i + 2] = v;
  }
  expect(observeCoursePassage(east, { ...input, contact })).toEqual(good);
  const shifted = structuredClone(contact);
  for (let i = 1; i < shifted.positions.length; i += 3)
    shifted.positions[i] = Number(shifted.positions[i]) + 0.001;
  expect(observeCoursePassage(east, { ...input, contact: shifted })).toMatchObject({
    kind: "Unresolved",
    stage: "support",
  });
  for (let i = 0; i < ids.length; i += 3) {
    const v = Number(ids[i]);
    ids[i] = Number(ids[i + 1]);
    ids[i + 1] = v;
  }
  expect(observeCoursePassage(east, { ...input, contact })).toMatchObject({
    kind: "Unresolved",
    stage: "support",
  });
  const batches = input.geometry.batches.filter((b) => b.parts.some((p) => p.part === "path"));
  const geometry = { ...input.geometry, batches: [...input.geometry.batches, ...batches] };
  expect(observeCoursePassage(east, { ...input, geometry })).toMatchObject({
    kind: "Unresolved",
    stage: "support",
  });
  const shape = input.ir.shapes[east.course];
  if (shape?.kind !== "path") throw Error("Missing source");
  const ir = {
    ...input.ir,
    shapes: {
      ...input.ir.shapes,
      [east.course]: { ...shape, vertices: Array<Cell>(65).fill([4, 8]) },
    },
  };
  expect(observeCoursePassage(east, { ...input, ir })).toMatchObject({
    kind: "Unresolved",
    stage: "source",
    reason: "BudgetExceeded",
  });
});
