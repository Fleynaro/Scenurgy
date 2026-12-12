import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { observeRiverSpans, type Cell, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  reachSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import {
  promenadeSitePack,
  type CourseReader,
  type CourseLease,
} from "@scenurgy/settlement-pack/specialists/course";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { courseReader } from "../../../apps/client/rendering/site/course";
import { altered } from "./site-source";
import { payload } from "../../../apps/client/compute/site/packet";
import { excursion } from "./site-footpath";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { planSite, materializeSite } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
const signal = new AbortController().signal;
function bodies(scene: Scene) {
  const physics = scene.getPhysicsEngine();
  if (!(physics instanceof PhysicsEngine)) throw Error("Lost V2 engine");
  return physics.getBodies();
}
const packs = [promenadeSitePack, districtSitePack, reachSitePack];
const head = (catalog: string) => ({
  world: parseDurableId("trip:market", ""),
  timeline: parseDurableId("trip:entry", ""),
  seed: parseWorldSeed(551262),
  catalog,
  revision: 0,
  nextSequence: 1,
  writerEpoch: 1,
});

/** Two separate satisfiable ways. Direction and bridge assignment belong
 * only to the optional explicit trip, not to the other painted road. */
function survey(wet: boolean, transpose: boolean): SiteSketch {
  const at = (x: number, z: number): Cell => (transpose ? [z, x] : [x, z]);
  const road = (id: string, z: number) => ({
    id,
    layer: "road" as const,
    vertices: [at(3, z), at(5, z), at(13, z), at(15, z)],
  });
  const zone = (id: string, z: number) => ({
    id,
    vertices: [at(8, z), at(11, z), at(11, z + 1), at(8, z + 1)],
  });
  return {
    size: 19,
    cellSize: transpose ? 1.45 : 2.53,
    style: { period: 0.52, richness: 0.39, hue: 103 },
    relief: 0.85,
    vegetation: 0.26,
    rivers: 0,
    lakes: 0,
    courses: [
      road("arc", 6),
      road("dock", 12),
      { id: "west", layer: "road", vertices: [at(3, 6), at(3, 12)] },
      { id: "east", layer: "road", vertices: [at(15, 6), at(15, 12)] },
    ],
    samples: wet
      ? Array.from({ length: 19 }, (_, z) =>
          [8, 10].map((x) => ({ at: at(x, z), layer: "water" as const, value: 0 })),
        ).flat()
      : [],
    ...(wet && {
      zones: [zone("head", 6), zone("tail", 12)],
      features: [{ id: "ice", kind: "river" as const }],
      decks: [
        { id: "arch", river: "ice", zones: ["head"] },
        { id: "ferry", river: "ice", zones: ["tail"] },
      ],
    }),
    items: [
      { id: "vendor", form: "rest", pin: at(2, 6) },
      { id: "civic", form: "waterSource", pin: at(16, 6) },
    ],
    links: [
      { from: "vendor", to: "civic", distance: 1, kind: "connect", ...(wet && { via: "arch" }) },
    ],
  };
}
const along = (course = "arc", from = 1, to = 2) =>
  author.require(
    "journey",
    "promenade:along",
    author.ref("vendor"),
    author.ref("civic"),
    author.shape("course." + course),
    from,
    to,
  );
function command(root: ReturnType<typeof head>, survey: SiteSketch, which = along()) {
  const draft = siteDraft(root, survey);
  return canonicalJson({ ...draft, constraints: [...draft.constraints, which] });
}

/** A real fresh controller, empty right-handed frame and separately linked
 * worker, discarded after each challenge including rejected proposals. */
async function session(
  run: (
    reader: CourseReader,
    worker: ReturnType<typeof transport>,
    log: Telemetry,
    scene: Scene,
  ) => Promise<void>,
) {
  const bytes = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(bytes).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  const log = new Telemetry("test.prom", false);
  const span = log.start("test.prom.scene");
  const worker = transport(log, await installSiteProviders([...packs].reverse()));
  let ok = false;
  try {
    await run(courseReader(scene, worker.pool, log, log.inject(span)), worker, log, scene);
    expect(bodies(scene)).toHaveLength(0);
    expect(worker.detached()).toBe(true);
    ok = true;
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
    scene.dispose();
    engine.dispose();
  }
}

it.each([false, true])(
  "measures consumer and cooked owner before commit, then again from cold (distinct decks %s)",
  async (wet) => {
    const installation = await installSiteProviders(packs),
      root = head(installation.metadata.lock),
      journal = new WorldJournal(root);
    const form = survey(wet, wet);
    const raw = command(root, form, along(wet ? "arc" : "dock"));
    const jobs = new Set<string>();
    const observations: number[][] = [];
    const probe =
      (read: CourseReader): CourseReader =>
      async (job, stop) => {
        expect(jobs.has(job.challenge)).toBe(false);
        jobs.add(job.challenge);
        const lease = await read(job, stop);
        if (!lease) return;
        let casts = 0,
          steps = 0;
        return {
          ...lease,
          cast(a, b) {
            casts++;
            return lease.cast(a, b);
          },
          move(a) {
            steps++;
            return lease.move(a);
          },
          dispose() {
            lease.dispose();
            observations.push([casts, steps]);
          },
        };
      };
    await session(async (read, worker, log) => {
      const span = log.start("test.prom.issue");
      try {
        const host = await siteGeneration(
          journal,
          (r, s, o) => planSite(worker.pool, r, log, log.inject(span), s, o, root.catalog),
          { installation, course: probe(read) },
        );
        const result = await host.handle(raw, signal);
        if (result.kind !== "Committed") throw Error(canonicalJson(result));
        expect(journal.head().revision).toBe(1);
        expect(jobs.size).toBe(1);
      } finally {
        log.finish(span, "ok");
      }
    });
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(root, structuredClone(saved));
    await expect(restoreSite(cold, undefined, installation)).rejects.toThrow();
    await session(async (read) => {
      const { plan, request } = await restoreSite(cold, undefined, installation, {
        read: probe(read),
        signal,
      });
      if (wet) {
        const spans = observeRiverSpans(request, plan);
        expect(spans?.get("arch")?.routes).toBe(1);
        expect(spans?.get("ferry")?.routes).toBeUndefined();
      }
    });
    expect(jobs.size).toBe(2);
    // One hit per literal upward face and a final current-frame recheck.
    expect(observations).toEqual(
      wet
        ? [
            [167, 224],
            [167, 224],
          ]
        : [
            [283, 700],
            [283, 700],
          ],
    );
  },
  20000,
);

/** A refusal cannot create an event, replace the view or partially admit
 * one of the requested roles. The normal unresolved claim stays transient. */
async function refusal(raw: string, reader?: CourseReader, world = "trip:market") {
  const installation = await installSiteProviders(packs);
  const journal = new WorldJournal({
    ...head(installation.metadata.lock),
    world: parseDurableId(world, ""),
  });
  const host = await siteGeneration(journal, undefined, {
    installation,
    ...(reader && { course: reader }),
  });
  const before = journal.snapshot();
  const result = await host.handle(raw, signal);
  expect(result.kind).toBe("Unresolved");
  expect(journal.head()).toEqual(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 2)).toEqual([]);
}

it("requires the assigned deck on the declared course while a parallel real crossing works", async () => {
  const installation = await installSiteProviders(packs),
    root = head(installation.metadata.lock);
  // Neither the course ID nor pitch is a fixture selector. Start with a
  // different, non-binary pitch and non-transposed form than the primary deck.
  const form = { ...survey(true, false), cellSize: 2.37 };
  const landing = along("dock");
  let opened = 0;
  await refusal(command(root, form, landing), () => {
    opened++;
    return Promise.resolve(undefined);
  });
  expect(opened).toBe(0);
  // Same placement domain, road and scope. Change only which distinct bridge
  // this pair must use. The companion course itself remains unchanged.
  const fixed = {
    ...form,
    links: [{ kind: "connect" as const, from: "vendor", to: "civic", via: "ferry", distance: 1 }],
  };
  const raw = command(root, fixed, landing);
  const world = new WorldJournal(root);
  await session(async (read, worker, log) => {
    const host = await siteGeneration(world, undefined, { installation, course: read });
    const result = await host.handle(raw, signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const current = WorldJournal.recover(root, structuredClone(world.captureRootCheckpoint()));
    const record = await restoreSite(current, undefined, installation, { read, signal });
    const crossings = observeRiverSpans(record.request, record.plan);
    expect(crossings?.get("ferry")?.routes).toBe(1);
    expect(crossings?.get("arch")?.routes).toBeUndefined();
    expect(crossings?.get("ferry")?.channel[1]).toBe(12);
    expect(crossings?.get("arch")?.channel[1]).toBe(6);
    // The rejected substitution is a genuinely usable sibling bridge in
    // the very same recovered installation. Exercise it independently.
    const competitor = crossings?.get("arch");
    const start = competitor?.stations[0];
    if (!competitor || !start) throw Error("Missing alternative deck");
    const span = log.start("test.prom.other");
    const mesh = await materializeSite(
      worker.pool,
      record.request,
      record.plan,
      log,
      log.inject(span),
      signal,
      "near",
      root.catalog,
    );
    log.finish(span, "ok");
    const surfaces = await readSiteSurfaces(mesh, record.plan, signal);
    if (!surfaces) throw Error("Missing competing surfaces");
    let visits = 0;
    const ticks = await excursion(
      record.plan,
      surfaces,
      signal,
      start,
      0,
      ({ move, point, pose }) => {
        for (const c of [
          ...competitor.stations.slice(1),
          ...competitor.stations.slice(0, -1).reverse(),
        ]) {
          move(point(c));
          if (c[0] === competitor.channel[0]) {
            visits++;
            expect(surfaces.inspect(pose().centre, [0, -1, 0], 2)?.part).toBe("bridge-deck");
          }
        }
      },
    );
    expect(visits).toBe(2);
    expect(ticks).toBeGreaterThan(70);
  });
}, 20000);

it("rejects missing authority, omitted companion, unsupported historical alias or ambiguous demand", async () => {
  const installation = await installSiteProviders(packs),
    root = head(installation.metadata.lock);
  const form = survey(false, false);
  await refusal(command(root, form));
  await expect(installSiteProviders([{ ...promenadeSitePack }])).rejects.toThrow();
  let count = 0;
  const unused: CourseReader = () => {
    count++;
    return Promise.resolve(undefined);
  };
  await refusal(command(root, { ...form, links: [] }), unused);
  await refusal(
    command(root, {
      ...form,
      links: [{ kind: "connect", from: "civic", to: "vendor", distance: 1 }],
    }),
    unused,
  );
  await refusal(command(root, form, along("arc", 2, 2)), unused);
  await refusal(command(root, form, along("arc", 0, 99)), unused);
  const draft = siteDraft(root, form);
  await refusal(
    canonicalJson({
      ...draft,
      constraints: [...draft.constraints, along(), { ...along("dock"), id: "extra" }],
    }),
    unused,
  );
  expect(count).toBe(0);
});

it("rejects damaged, reattributed or stale real cooked frames before any publication", async () => {
  const kit = await installSiteProviders(packs),
    root = head(kit.metadata.lock),
    raw = command(root, survey(true, true));
  await session(async (read, _worker, _log, scene) => {
    for (const issue of [
      "transfer",
      "contact",
      "stamp",
      "owner",
      "height",
      "stride",
      "recycled",
    ] as const) {
      let attempts = 0,
        disposed = 0,
        observed = 0;
      await refusal(raw, async (job, stop) => {
        const lease = await read(job, stop);
        if (!lease) throw Error("No control lease");
        attempts++;
        const change = () => {
          observed++;
        };
        if (issue === "transfer") {
          // Even an off-path colour changed after dispatch invalidates the page.
          const colors = lease.geometry.batches[0]?.colors;
          if (!colors) throw Error("Missing material stream");
          colors[0] = 0.9231;
          change();
        }
        if (issue === "contact") {
          for (let i = 1; i < lease.contact.positions.length; i += 3)
            lease.contact.positions[i] = Number(lease.contact.positions[i]) + 0.001;
          change();
        }
        return {
          ...lease,
          cast(from, to) {
            const hit = lease.cast(from, to);
            if (!hit) return;
            if (issue === "stamp") {
              change();
              return { ...hit, stamp: { ...hit.stamp, epoch: 2 } };
            }
            if (issue === "owner") {
              change();
              return { ...hit, owner: "site:civic" };
            }
            if (issue === "height") {
              change();
              return {
                ...hit,
                position: [hit.position[0], hit.position[1] + 0.006, hit.position[2]],
              };
            }
            return hit;
          },
          move(axes) {
            const pose = lease.move(axes);
            if (pose && issue === "stride" && pose.tick === 34) {
              change();
              return { ...pose, tick: pose.tick - 1 };
            }
            return pose;
          },
          async pause() {
            await lease.pause();
            if (issue === "recycled") {
              change();
              lease.dispose();
            }
          },
          dispose() {
            lease.dispose();
            disposed++;
          },
        };
      });
      expect(observed, issue).toBeGreaterThan(0);
      expect(attempts).toBeLessThanOrEqual(2);
      expect(disposed).toBe(attempts);
      expect(bodies(scene)).toHaveLength(0);
    }
  });
}, 20000);

it("cannot replay a stale page across Worlds or reuse it after a cold restart, even with intact typed arrays", async () => {
  const installation = await installSiteProviders(packs),
    root = head(installation.metadata.lock);
  const form = survey(false, false),
    raw = command(root, form);
  const journal = new WorldJournal(root);
  let earlier: CourseLease | undefined;
  await session(async (read) => {
    const host = await siteGeneration(journal, undefined, {
      installation,
      course: async (job, stop) => {
        earlier = await read(job, stop);
        return earlier;
      },
    });
    expect((await host.handle(raw, signal)).kind).toBe("Committed");
  });
  const saved = journal.captureRootCheckpoint();
  const twin = "trip:twin",
    other = { ...root, world: parseDurableId(twin, "") };
  let replayed = 0,
    queried = 0;
  const stale: CourseReader = (job) => {
    if (!earlier) throw Error("No earlier proof");
    expect(earlier.challenge).not.toBe(job.challenge);
    replayed++;
    // A copied complete response with a rewritten request header still has
    // the earlier worker digest. It must fail *before* querying native data.
    return Promise.resolve({
      ...earlier,
      challenge: job.challenge,
      cast() {
        queried++;
        throw Error("Retired owner queried");
      },
    });
  };
  await refusal(command(other, form), stale, twin);
  // Only the two bounded provider inspections, not an unbounded retry.
  expect(replayed).toBe(2);
  const current = WorldJournal.recover(root, structuredClone(saved));
  await expect(
    restoreSite(current, undefined, installation, { read: stale, signal }),
  ).rejects.toThrow();
  expect(replayed).toBe(3);
  expect(queried).toBe(0);
  expect(current.head().revision).toBe(1);
  // A dry survey has no crossing marker. Removing the entire source must
  // still be refused by this issuance, not treated as legacy road paint.
  for (const edit of ["remove", "owner", "path", "seed"]) {
    const damaged = await altered(saved, (r) => {
      const { siteSource, ...rest } = r;
      if (!siteSource) throw Error("Missing source");
      if (edit === "remove") return rest;
      if (edit === "owner") return { ...r, siteSource: { ...siteSource, ground: "vendor" } };
      const { ir } = siteSource;
      if (edit === "seed")
        return {
          ...r,
          siteSource: { ...siteSource, ir: { ...ir, effectiveSeed: parseWorldSeed(22) } },
        };
      const alternate = ir.shapes["course.dock"];
      if (!alternate) throw Error("Missing alternate");
      return {
        ...r,
        siteSource: {
          ...siteSource,
          ir: { ...ir, shapes: { ...ir.shapes, "course.arc": alternate } },
        },
      };
    });
    const recovered = WorldJournal.recover(root, damaged);
    await expect(
      restoreSite(recovered, undefined, installation, { read: stale, signal }),
    ).rejects.toThrow();
  }
  expect(replayed).toBe(3);
  expect(queried).toBe(0);
}, 20000);

it("does not reuse a cooked grant after a cancelled or foreign live frame", async () => {
  const installation = await installSiteProviders(packs),
    root = head(installation.metadata.lock);
  const form = survey(true, true),
    raw = command(root, form);
  const journal = new WorldJournal(root);
  await session(async (read, _worker, _log, scene) => {
    const host = await siteGeneration(journal, undefined, { installation, course: read });
    expect((await host.handle(raw, signal)).kind).toBe("Committed");
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const stop = new AbortController();
    let paused = false;
    await expect(
      restoreSite(cold, undefined, installation, {
        signal: stop.signal,
        read: async (job, life) => {
          const lease = await read(job, life);
          if (!lease) return;
          return {
            ...lease,
            async pause() {
              paused = true;
              stop.abort();
              await lease.pause();
            },
          };
        },
      }),
    ).rejects.toThrow();
    expect(paused).toBe(true);
    expect(bodies(scene)).toHaveLength(0);
    const normal = await restoreSite(cold, undefined, installation, { read, signal });
    expect(normal.request.crossings).toHaveLength(2);
    expect(cold.head().revision).toBe(1);
  });
}, 20000);

it("does not invent an obligatory walk from paint plus a connection, or accept a partial course job", async () => {
  const installation = await installSiteProviders([promenadeSitePack]);
  const root = head(installation.metadata.lock),
    journal = new WorldJournal(root);
  const ordinary = canonicalJson(siteDraft(root, survey(false, false)));
  // This exact edition reserves the source on genesis but requires a
  // physical read port only when the typed movement is actually present.
  const host = await siteGeneration(journal, undefined, { installation });
  expect((await host.handle(ordinary, signal)).kind).toBe("Committed");
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(cold, undefined, installation);
  const complete = {
    op: "geometry",
    request,
    plan,
    catalog: root.catalog,
    detail: "near",
    begin: 0,
    end: plan.size,
    firstSurface: 0,
    passage: "0".repeat(64),
  };
  expect(payload(complete)).toMatchObject({ passage: complete.passage });
  for (const missing of [
    { passage: "" },
    { detail: "far" },
    { begin: 1 },
    { end: 3 },
    { firstSurface: 1 },
    { op: "plan" },
  ])
    expect(() => payload({ ...complete, ...missing })).toThrow();
});
