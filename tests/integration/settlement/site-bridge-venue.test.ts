import { expect, it } from "vitest";
import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { openRequirementEditor } from "@scenurgy/world-host/requirement-editor";
import { WorldJournal } from "@scenurgy/world";
import {
  observeRiverSpans,
  solveSite,
  verifySite,
  sitePose,
  type SiteGeometry,
  type SitePlan,
  type SiteRequest,
  type Cell,
  type SiteSketch,
  type SiteSample,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteGeneration,
  venueSitePack,
  type SiteRecord,
} from "@scenurgy/settlement-pack/specialists";
import { planSite } from "../../../apps/client/compute/site";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { packs, session } from "./promenade-session";
import { dirs, excursion, front, route } from "./site-footpath";
import type { CourseReader } from "@scenurgy/settlement-pack/specialists/course";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { examine } from "./venue-mesh";
import { fingerprint } from "./wet-rim";

const edition = [venueSitePack, ...packs];
const signal = new AbortController().signal;
const suffix = "706bac83-cbc1-4041-89bb-97837cea4127";

const samples = [
  { seed: 1080263311, pitch: 2.73, transpose: false },
  { seed: 987643513, pitch: 3.58, transpose: true },
] as const;

/** @param sample - Distinct axis, pitch, material era and declared direction.
 * @returns A dogleg and a second independently viable bridge over one channel. */
function roads(sample: (typeof samples)[number]) {
  const { pitch, transpose } = sample;
  const size = 25;
  const at = (x: number, z: number): Cell => (transpose ? [z, x] : [x, z]);
  const fields: SiteSample[] = [];
  for (let i = 0; i < size; i++) {
    for (const x of [11, 13]) fields.push({ at: at(x, i), layer: "water", value: 0 });
    if (i !== 7 && i !== 16) fields.push({ at: at(12, i), layer: "road", value: 0 });
  }
  // The two deck territories deliberately overlap at both valid banks.
  // This long course touches the competing road only at its end vertices.
  const bends = [
    at(5, 7),
    at(5, 13),
    at(8, 13),
    at(8, 16),
    at(15, 16),
    at(15, 12),
    at(17, 12),
    at(17, 7),
  ];
  const zone = (id: string, low: number, high: number) => ({
    id,
    vertices: [at(11, low), at(14, low), at(14, high), at(11, high)],
  });
  const form: SiteSketch = {
    size,
    cellSize: pitch,
    style: { period: transpose ? 0.24 : 0.82, richness: 0.61, hue: 229 },
    relief: 0.49,
    vegetation: 0.22,
    rivers: 0,
    lakes: 0,
    samples: fields,
    zones: [zone("canal", 3, 20), zone("concession", 6, 18), zone("north", 7, 8)],
    features: [{ id: "rush", kind: "river" }],
    decks: [
      { id: "iron", river: "rush", zones: ["canal", "concession"] },
      { id: "tile", river: "rush", zones: ["canal"] },
    ],
    courses: [
      { id: "stairs", layer: "road", vertices: transpose ? [...bends].reverse() : bends },
      { id: "tram", layer: "road", vertices: [at(5, 7), at(17, 7)] },
    ],
    items: [
      { id: "beacon", form: "waterSource", pin: at(2, 9) },
      { id: "atelier", form: "shelter", pin: at(21, 11) },
      { id: "lathe", form: "work" },
    ],
    links: [
      {
        kind: "connect",
        from: "beacon",
        to: "atelier",
        distance: 1,
        via: "iron",
        along: { course: "stairs", first: transpose ? 6 : 1, last: transpose ? 1 : 6 },
      },
    ],
  };
  return { form, bends, at };
}
/** @param form - Bounded site document. @returns Its linked player field. */
const fields = (form: SiteSketch) => new Map([["sketch", JSON.stringify(form)]]);
/** @param sample - Untuned, recorded world seed and survey.
 * @returns The reviewed spatial draft plus a manually linked service. */
async function prepare(sample: (typeof samples)[number]) {
  const { form, bends, at } = roads(sample);
  const seed = parseWorldSeed(sample.seed);
  const installation = await installSiteProviders(edition);
  const editor = siteAuthoring(() => Promise.resolve(installation));
  const draft = await editor.author(seed, suffix, fields(form));
  const { metadata, authority } = await editor.admission(draft);
  const panel = await openRequirementEditor(draft.command, metadata, authority);
  const final = await panel.apply({
    op: "site:servedBy",
    id: "benchwork",
    args: ['{"ref":"atelier"}', '{"ref":"lathe"}'],
    priority: { strength: "hard" },
  });
  const ticket = await editor.review(draft, final.command);
  const link = await editor.editFields?.link?.(ticket);
  if (!link) throw Error("Manual service lost");
  expect((await link.author(seed, suffix, link.fields)).hash).toBe(ticket.hash);
  const head = await editor.genesis(ticket);
  return { head, form, bends, at, ticket, link, installation };
}

type Submission = Awaited<ReturnType<typeof prepare>>;
/** Keep the actual near frame, its transient provenance and metre-derived station observations. */
type Achieved = {
  readonly geometry: SiteGeometry;
  readonly challenge: string;
  readonly stations: Cell[];
};
/** @param read - Real native host lease, never a simulated walk.
 * @param seen - Telemetry from the role-to-role promenade. It deliberately
 * stops at the host's road approach. No test observer extends this lease.
 * @returns A transparent recorder; fresh measurements on both deliveries. */
function observe(read: CourseReader, seen: Achieved[]): CourseReader {
  return async (job, stop) => {
    const lease = await read(job, stop);
    if (!lease) return;
    const { size, cellSize } = job.plan;
    const stations: Cell[] = [];
    // Capture only positions reached by a completed step at a station centre,
    // not segments inferred from a promised route or from the sweep intent.
    const record = (pose: ReturnType<typeof lease.move>) => {
      if (pose) {
        const x = pose.centre[0] / cellSize + (size - 1) / 2,
          z = pose.centre[2] / cellSize + (size - 1) / 2;
        const u = Math.round(x),
          v = Math.round(z);
        if (Math.hypot(u - x, v - z) < 1e-5) stations.push([u, v]);
      }
      return pose;
    };
    return {
      ...lease,
      reset: (p) => record(lease.reset(p)),
      move: (a) => record(lease.move(a)),
      dispose() {
        lease.dispose();
        seen.push({ geometry: lease.geometry, challenge: job.challenge, stations });
      },
    };
  };
}

/** @param source - Authoring session with one linked advanced service.
 * @returns A cold reconstruction from a real, separately cooked frame. */
async function publish(source: Submission) {
  const { head, ticket, installation } = source;
  const journal = new WorldJournal(head);
  const seen: Achieved[] = [];
  await session(async (read, worker, log) => {
    const span = log.start("test.bridge.venue");
    let accepted = false;
    try {
      const host = await siteGeneration(
        journal,
        (r, s, o) => planSite(worker.pool, r, log, log.inject(span), s, o, head.catalog),
        { installation, course: observe(read, seen) },
      );
      const result = await host.handle(ticket.command, signal);
      if (result.kind !== "Committed") throw Error(canonicalJson(result));
      expect(result.outcome.hash).toBe(ticket.hash);
      expect(journal.head().revision).toBe(1);
      expect(worker.packets.at(-1)).toBeGreaterThan(0);
      accepted = true;
    } finally {
      log.finish(span, accepted ? "ok" : "error");
    }
  }, edition);
  const saved = journal.captureRootCheckpoint();
  const reopened = WorldJournal.recover(head, structuredClone(saved));
  const linked = await installSiteProviders([...edition].reverse());
  expect(linked.metadata.lock).toBe(head.catalog);
  let cold: SiteRecord | undefined;
  await session(async (read) => {
    cold = await restoreSite(reopened, undefined, linked, { read: observe(read, seen), signal });
  }, edition);
  const [first, again] = seen;
  if (!first || !again || !cold) throw Error("Lost native evidence");
  expect(seen).toHaveLength(2);
  expect(again.challenge).not.toBe(first.challenge);
  expect(again.stations).toEqual(first.stations);
  expect(fingerprint(again.geometry)).toBe(fingerprint(first.geometry));
  const sources = reopened
    .batchAtRevision(1)
    ?.events.flatMap((e) =>
      e.kind === "Asset.Bind" && "siteSource" in e.binding.recipe.construction
        ? [e.binding.recipe.construction.siteSource]
        : [],
    );
  expect(sources).toEqual([expect.objectContaining({ ir: ticket.ir, priorRevision: 0 })]);
  return { cold, again, reopened, saved };
}

/** @param bends - Original directed vertices; not flattened paint.
 * @returns Every required station, including all four corners and both banks. */
function run(bends: readonly Cell[]) {
  const cells: Cell[] = [];
  for (const [u, v] of bends.slice(1, -1)) {
    const prior = cells.at(-1);
    if (!prior) {
      cells.push([u, v]);
      continue;
    }
    const [x, z] = prior;
    if (x !== u && z !== v) throw Error("Not cardinal");
    const dx = Math.sign(u - x),
      dz = Math.sign(v - z);
    for (let i = 1; i <= Math.abs(u - x) + Math.abs(v - z); i++)
      cells.push([x + dx * i, z + dz * i]);
  }
  return cells;
}

it.each(samples)(
  "walks the assigned bent course, through the sill and up to the occupied work surface and back for $seed",
  async (sample) => {
    const source = await prepare(sample);
    const { at, bends } = source;
    const { cold, again, reopened, saved } = await publish(source);
    const { request, plan, edges } = cold;
    const origin = plan.placed.find((p) => p.id === "beacon");
    const host = plan.placed.find((p) => p.id === "atelier");
    const work = plan.placed.find((p) => p.id === "lathe");
    if (!host || !work || !origin) throw Error("Lost duty");
    expect(host.pavedEntry).toBe(true);
    expect(work.bay?.owner).toBe(host.id);
    const seat = plan.placed.find((p) => p.id === work.joint?.peer);
    if (!seat) throw Error("Missing rest dependency");
    expect(seat.bay?.owner).toBe(host.id);
    expect(seat.joint?.peer).toBe(work.id);
    expect(edges).toContainEqual({
      from: "site:lathe",
      to: "site:" + seat.id,
      relation: "site:servedBy",
    });
    expect(edges).toContainEqual({
      from: "site:atelier",
      to: "site:lathe",
      relation: "site:servedBy",
    });
    const spans = observeRiverSpans(request, plan);
    expect(spans?.get("iron")).toMatchObject({ river: "rush", channel: at(12, 16), routes: 1 });
    expect(spans?.get("tile")?.channel).toEqual(at(12, 7));
    const start = front(origin),
      end = front(host);
    const lane = run(bends);
    const a = lane[0],
      b = lane.at(-1);
    if (!a || !b) throw Error("No movement");
    // Front stations lie outside both reservations. The two short approaches
    // can be independently recovered by a shortest path; the whole trip cannot.
    const path = [start, ...route(plan, start, a), ...lane.slice(1), ...route(plan, b, end)];
    const shortcut = route(plan, start, end);
    // In one orientation the shortcut also crosses iron but cuts the final
    // bend. In the other, it uses the wrong deck. Mere reachability and
    // even the selected bridge alone cannot prove the ordered manoeuvre.
    expect(shortcut).toContainEqual(at(12, sample.transpose ? 7 : 16));
    expect(shortcut).not.toContainEqual(at(15, 12));
    const second = [
      start,
      ...route(plan, start, at(11, 7)),
      at(12, 7),
      at(13, 7),
      ...route(plan, at(13, 7), end),
    ];
    expect(shortcut.length + 1).toBeLessThan(path.length);
    expect(new Set(path.map((p) => p.join(","))).size).toBe(path.length);
    expect(path).toEqual(again.stations);
    const tile = ([x, z]: Cell) => plan.tiles[z * plan.size + x];
    expect(path.filter((p) => tile(p)?.water)).toEqual([at(12, 16)]);
    expect(second.filter((p) => tile(p)?.water)).toEqual([at(12, 7)]);
    const { geometry } = again;
    expect(examine(geometry, plan, host).gap).toBeLessThan(1e-5);
    const surfaces = await readSiteSurfaces(geometry, plan, signal);
    if (!surfaces) throw Error("Missing solid owner");
    const ticks = await excursion(
      plan,
      surfaces,
      signal,
      start,
      0,
      ({ point, move, tick, pose }) => {
        // A road flag neither proves the intended material nor distinguishes a
        // floating deck from the underlying terrain. Compare upward construction
        // with optical attribution at the actual standing pose (4 mm native tolerance).
        const street = (p: Cell) => {
          const t = tile(p);
          if (!t?.road) throw Error("Gap");
          expect(pose().support).toBe("survey:land");
          const optical = surfaces.inspect(pose().centre, [0, -1, 0], 1.3);
          expect(optical?.owner).toBeNull();
          expect(t.bridge ? ["deck-plank", "bridge-deck"] : ["path"]).toContain(optical?.part);
          const feet = pose().centre[1] - siteWalker.height / 2 - siteWalker.skinMetres;
          expect(Math.abs(feet - (t.bridge ? 0.12 : t.y + 0.045))).toBeLessThan(0.004);
        };
        street(start);
        for (const p of path.slice(1)) {
          move(point(p));
          street(p);
        }
        const [dx, dz] = dirs[host.turn],
          [x, z] = point(host.at);
        // The inner point is 19 cm inside the parcel, on the sloped upper
        // strip. The support must change owners on the way in AND on return.
        const inside: Cell = [
          x + dx * ((host.depth * plan.cellSize) / 2 - 0.19),
          z + dz * ((host.depth * plan.cellSize) / 2 - 0.19),
        ];
        const check = (part: string) => {
          expect(pose().support).toBe("site:atelier");
          expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.3)).toMatchObject({
            owner: host.id,
            part,
          });
        };
        move(inside);
        check("threshold");
        // Leave the aisle beside the pair, not through either body. The real
        // joint inset moves the desk off the nominal station by up to metres.
        const p = sitePose(work, plan.cellSize),
          half = (plan.size * plan.cellSize) / 2;
        const tx = p.x - half,
          tz = p.z - half,
          stand = 1.4;
        const aisle: Cell = [dx === 0 ? x : tx + dx * stand, dz === 0 ? z : tz + dz * stand];
        const side: Cell = [tx + dx * stand, tz + dz * stand];
        move(aisle);
        check("floor");
        move(side);
        check("floor");
        const [u, y, v] = pose().centre;
        // Use the player eye lift. Aim four centimetres off centre to avoid a
        // board gap on the traditional worktop, then challenge its actual body.
        const eye = [u, y + 0.62, v] as const;
        expect(
          surfaces.inspect(eye, [tx - u + 0.04, work.y + 0.78 - eye[1], tz - v + 0.04], 2),
        ).toMatchObject({ owner: work.id, part: "worktop" });
        let held = false;
        for (let n = 0; n < Math.ceil(stand / siteWalker.stepMetres); n++) {
          const step = tick([-dx, -dz]);
          if (step.kind === "Moved") continue;
          expect(step).toMatchObject({ kind: "Blocked", owner: "site:lathe", reason: "obstacle" });
          held = true;
          break;
        }
        expect(held).toBe(true);
        const [nearX, , nearZ] = pose().centre;
        expect(Math.hypot(nearX - tx, nearZ - tz)).toBeLessThan(stand - siteWalker.stepMetres);
        move(side);
        move(aisle);
        move(inside);
        check("threshold");
        for (const p of [...path].reverse()) {
          move(point(p));
          street(p);
        }
        // Only AFTER completing the requested round trip, use the same live
        // controller to show that the competing bridge is genuinely walkable.
        for (const p of [...second.slice(1), ...second.slice(0, -1).reverse()]) {
          move(point(p));
          street(p);
        }
      },
    );

    expect(ticks).toBeGreaterThan(
      (2 * (path.length + second.length - 2) * plan.cellSize) / siteWalker.stepMetres,
    );
    expect(reopened.captureRootCheckpoint()).toEqual(saved);
  },
  35000,
);

it("does not grant a role an entrance from a road alone or borrow a sibling's deck for a linked workshop", async () => {
  const { installation, form, head, link, ticket } = await prepare(samples[0]);
  const narrow: SiteSketch = {
    ...form,
    decks: form.decks?.map((d) => (d.id === "iron" ? { ...d, zones: ["north"] } : d)) ?? [],
  };
  const marker: SiteSketch = {
    ...form,
    items: form.items.map((i) => (i.id === "beacon" ? { ...i, form: "light" } : i)),
  };
  for (const denied of [narrow, marker]) {
    const changed = await link.author(ticket.seed, suffix, fields(denied));
    expect(changed.hash).not.toBe(ticket.hash);
    expect(changed.command).toContain("benchwork");
    const journal = new WorldJournal(head);
    const before = journal.snapshot();
    const candidates: { request: SiteRequest; plan: SitePlan }[] = [];
    let leases = 0;
    const host = await siteGeneration(
      journal,
      (r) => {
        const result = solveSite(r, { stock: installation.stock });
        if (result.kind === "Witness") candidates.push({ request: r, plan: result.plan });
        return Promise.resolve(result);
      },
      {
        installation,
        course: () => {
          leases++;
          return Promise.resolve(undefined);
        },
      },
    );
    const result = await host.handle(changed.command, signal);
    expect(result).toMatchObject({
      kind: "Unresolved",
      reason: denied === narrow ? "RejectedAssignment" : "SearchExhausted",
    });
    // A lamp can own a connected dry access station without being an
    // entrance role. Probe the actual successful proposals, not the reason
    // alone: exhausted alternatives are not an impossibility certificate.
    expect(candidates.length > 0).toBe(denied === marker);
    for (const { request, plan } of candidates) {
      expect(verifySite(request, plan, installation.stock)).toBe(true);
      const lamp = plan.placed.find((p) => p.id === "beacon");
      if (!lamp) throw Error("Lost role");
      expect(lamp.entrance).toBe(false);
      const [x, z] = front(lamp);
      expect(plan.tiles[z * request.size + x]).toMatchObject({ road: true, water: false });
      expect(observeRiverSpans(request, plan)?.get("iron")?.routes).toBe(1);
    }
    expect(leases).toBe(0);
    expect(journal.read()).toBe(before.view);
    expect(journal.head()).toEqual(before.head);
    expect(journal.batches(undefined, 2)).toEqual([]);
  }
}, 25000);
