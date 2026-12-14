import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { excursion, front, route, dirs, pavedFront } from "./site-footpath";
import { Telemetry } from "@scenurgy/telemetry";
import { transport } from "../assets/site-transport";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { materializeSite } from "../../../apps/client/compute/site";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  observeRiverSpans,
  verifySite,
  type SiteSketch,
  type SiteSample,
  type Cell,
} from "@scenurgy/settlement-pack";
import { siteDraft, restoreSite } from "@scenurgy/settlement-pack/specialists";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";

const size = 35;
const signal = new AbortController().signal;
// The original experiment belongs to this released terrain implementation.
// Keep the exact requests and every physical assertion as historical controls.
const released = "abaeac005418eba2f603f21d04d2822d0684685f36caebd068ae0dba1f1fd840";
type Edition = "released" | "linked";
/** Keep the two opposite borders dry. The solver picks both independent
 * channel shapes, bridge extents and unpinned stock. A drawn dog-leg must
 * coexist with the service routes rather than replacing their constraints.
 * @param pitch - Physical spacing in metres. @param flip - Transpose every
 * map layer and rename all four service roles together.
 * @param edition - Historical sketch or active sketch with explicit transport joins. */
function input(pitch: number, flip: boolean, edition: Edition) {
  const orient = ([x, z]: Cell): Cell => (flip ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (const x of [0, size - 1]) samples.push({ at: orient([x, z]), value: 0, layer: "water" });
  const area = (id: string, x0: number, z0: number, x1: number, z1: number) => ({
    id,
    vertices: (
      [
        [x0, z0],
        [x1, z0],
        [x1, z1],
        [x0, z1],
      ] as const
    ).map(orient),
  });
  const [train, works, van, rock] = flip
    ? (["landing", "sorter", "shuttle", "gallery"] as const)
    : (["wagons", "forge", "supply", "cut"] as const);
  const survey: SiteSketch = {
    size,
    cellSize: pitch,
    style: { period: 0.67, richness: 0.46, hue: 134 },
    relief: 1.2,
    vegetation: 0.12,
    rivers: 0,
    lakes: 0,
    limits: [{ form: "move:Freight", max: 2 }],
    samples,
    zones: [
      area("basin", 2, 5, 33, 30),
      area("east", 25, 0, 35, 35),
      area("west", 0, 0, 10, 35),
      area("promenade", 1, 8, 34, 26),
    ],
    features: [
      { id: "saffron", kind: "river", crossing: true, zones: ["basin", "promenade"] },
      { id: "vermilion", kind: "river", crossing: true, zones: ["basin", "promenade"] },
    ],
    courses: [
      {
        id: "service",
        layer: "road",
        vertices: (
          [
            [4, 13],
            [4, 16],
            [17, 16],
            [17, 19],
            [30, 19],
            [30, 22],
          ] as const
        ).map(orient),
      },
    ],
    items: [
      { id: train, form: "move:Freight", uses: ["move:use.Rail"], zones: ["west"] },
      { id: works, form: "built:Industry", uses: ["built:use.Production"], zones: ["west"] },
      { id: van, form: "move:Freight", uses: ["move:use.Road"], zones: ["east"] },
      { id: rock, form: "hollow:Subterranean", zones: ["east"] },
    ],
    links: [
      { kind: "connect", from: train, to: works, distance: 1 },
      { kind: "connect", from: works, to: van, distance: 1 },
      { kind: "connect", from: van, to: rock, distance: 1 },
    ],
  };
  // Painting a street and connecting nearby businesses are independent
  // requirements. Only a hard route to a real frontage at each end joins
  // these components. Put each light just beyond its terminal, with a
  // single permitted street side. No pin is given to any former role.
  const course = survey.courses?.[0]?.vertices;
  if (!course) throw Error("No service street");
  /** @param id - New light's role. @param client - Role needing this terminal.
   * @param at - End vertex. @param neighbour - Inward point on the same axis.
   * @returns A single-cell lamp centred one step beyond the terminal. */
  const checkpoint = (id: string, client: string, at: number, neighbour: number) => {
    const terminal = course.at(at),
      next = course.at(neighbour);
    if (!terminal || !next) throw Error("No service terminal");
    const pin: Cell = [
      terminal[0] + Math.sign(terminal[0] - next[0]),
      terminal[1] + Math.sign(terminal[1] - next[1]),
    ];
    return { id, client, pin, terminal };
  };
  const lights =
    edition === "released"
      ? []
      : [checkpoint("quay", train, 0, 1), checkpoint("pit", rock, -1, -2)];
  const marks: SiteSample[] = [];
  for (const { pin, terminal } of lights) {
    marks.push({ at: terminal, layer: "water", value: 0 });
    for (const [dx, dz] of dirs) {
      const at: Cell = [pin[0] + dx, pin[1] + dz];
      if (index(at) !== index(terminal)) marks.push({ at, layer: "road", value: 0 });
    }
  }
  const linked: SiteSketch = {
    ...survey,
    samples: [...survey.samples, ...marks],
    items: [...survey.items, ...lights.map(({ id, pin }) => ({ id, pin, form: "light" as const }))],
    links: [
      ...survey.links,
      ...lights.map(({ client, id }) => ({
        from: client,
        to: id,
        kind: "connect" as const,
        distance: 1,
      })),
    ],
  };
  return { survey: linked, train, works, van, rock, lights, course };
}
/** @param seed - Original World identity, never a solver retry seed.
 * @param pitch - Ground spacing. @param flip - Independent survey variant.
 * @param edition - Exact historical or active explicitly connected test.
 * @returns The near stock through the deployment's public worker boundary
 * after recovering the durable World. No direct builder or solver fallback. */
async function trial(seed: number, pitch: number, flip: boolean, edition: Edition) {
  const installation = edition === "released" ? await siteForLock(released) : await bundledSite();
  expect(installation.metadata.lock === released).toBe(edition === "released");
  const root = {
    world: parseDurableId("probe:crossing", ""),
    timeline: parseDurableId("probe:transfer", ""),
    seed: parseWorldSeed(seed),
    catalog: installation.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const scenario = input(pitch, flip, edition);
  const draft = siteDraft(root, scenario.survey);
  const host = await installedWorldGeneration();
  if (!flip) {
    // Both required freight services must remain distinct. A single-slot
    // ceiling changes only one bound. The temporary retry fence is not a
    // durable placement, but it must prevent checkpointing the open claim.
    const denied = new WorldJournal(root);
    const saved = denied.snapshot();
    const no = await host.handle(
      denied,
      canonicalJson(
        siteDraft(root, { ...scenario.survey, limits: [{ form: "move:Freight", max: 1 }] }),
      ),
      signal,
    );
    expect(no).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(denied.head()).toEqual(saved.head);
    expect(denied.read()).toBe(saved.view);
    expect(denied.batches(undefined, 5)).toEqual([]);
    expect(() => denied.captureRootCheckpoint()).toThrow("unresolved command claims");
  }
  const gate = scenario.lights.at(-1);
  if (gate) {
    // The surveyed road can carry a bridge, but a light cannot nominate
    // a wet hub as its dry frontage. Other legal links remain unchanged.
    const blocked = {
      ...scenario.survey,
      samples: scenario.survey.samples.map((sample) =>
        sample.layer === "water" && index(sample.at) === index(gate.terminal)
          ? { ...sample, value: 1 }
          : sample,
      ),
    };
    const no = new WorldJournal(root),
      before = no.snapshot();
    const denied = await host.handle(no, canonicalJson(siteDraft(root, blocked)), signal);
    if (denied.kind !== "Unresolved") throw Error("Accepted a submerged gate");
    // Bounded search can run out of candidates without proving infeasibility.
    // An absent provider or work-budget failure is not the expected rejection.
    expect(["RejectedAssignment", "SearchExhausted"]).toContain(denied.reason);
    expect(no.read()).toBe(before.view);
    expect(no.head()).toEqual(before.head);
    expect(no.batches(undefined, 5)).toEqual([]);
  }
  const result = await host.handle(journal, canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan } = await restoreSite(cold, undefined, installation);
  expect(verifySite(request, plan, installation.stock)).toBe(true);
  const before = cold.snapshot();
  expect(await host.handle(cold, canonicalJson(draft), signal)).toMatchObject({
    kind: "GenerationFinalized",
  });
  expect(cold.head()).toEqual(before.head);
  expect(cold.read()).toBe(before.view);
  expect(plan.rivers).toHaveLength(2);
  for (const { id, client, terminal } of scenario.lights) {
    expect(request.links).toContainEqual({ kind: "connect", from: client, to: id, distance: 1 });
    const light = plan.placed.find((i) => i.id === id);
    if (!light || light.form !== "lamp") throw Error("Missing real terminal light");
    expect(front(light)).toEqual(terminal);
    expect(plan.tiles[index(terminal)]).toMatchObject({ road: true, water: false });
  }
  const spans = observeRiverSpans(request, plan);
  expect(new Set(spans?.keys())).toEqual(new Set(["saffron", "vermilion"]));
  const t = new Telemetry("test.cross", false),
    span = t.start("test.cross.reopen");
  const stream = transport(t);
  let verified = false;
  try {
    const mesh = await materializeSite(
      stream.pool,
      request,
      plan,
      t,
      t.inject(span),
      signal,
      "near",
      installation.metadata.lock,
    );
    expect(stream.detached()).toBe(true);
    expect(stream.packets.filter(Boolean).length).toBeGreaterThan(1);
    expect(Math.max(...stream.packets)).toBeLessThanOrEqual(siteOutputBytes);
    verified = true;
    return { scenario, plan, mesh };
  } finally {
    stream.pool.dispose();
    t.finish(span, verified ? "ok" : "error");
  }
}
const index = ([x, z]: Cell) => x + size * z;
/** One player from the first forecourt to the vault and back. All Y
 * coordinates after the initial spawn come from actual native support. */
async function travel({ scenario: s, plan, mesh }: Awaited<ReturnType<typeof trial>>) {
  const surfaces = await readSiteSurfaces(mesh, plan, signal);
  if (!surfaces) throw Error("No surfaces");
  const body = (id: string, form: string) => {
    const p = plan.placed.find((p) => p.id === id);
    if (!p || p.form !== form) throw Error("Wrong output: " + id);
    return p;
  };
  const train = front(body(s.train, "move:Boxcar")),
    works = front(body(s.works, "built:Factory")),
    van = front(body(s.van, "move:Lorry")),
    cave = body(s.rock, "hollow:Cavern"),
    mouth = front(cave);
  const first = route(plan, train, works),
    second = route(plan, works, van),
    final = route(plan, van, mouth);
  const outbound = [...first, ...second, ...final];
  const inbound: Cell[] = [];
  // Do not simply reverse the outward solver route. Reconstruct the return
  // via the authored service road even where a shorter bypass exists.
  let current = mouth;
  const reverse = [...s.course].reverse();
  for (const [i, via] of reverse.concat([train]).entries()) {
    const leg = route(plan, current, via);
    if (i > 0 && i < reverse.length) {
      // Every straight authored segment must be used in order. An equally
      // connected detour on another bridge cannot replace the service walk.
      const dx = via[0] - current[0],
        dz = via[1] - current[1];
      expect(leg).toEqual(
        Array.from({ length: Math.abs(dx) + Math.abs(dz) }, (_, j) => [
          current[0] + (j + 1) * Math.sign(dx),
          current[1] + (j + 1) * Math.sign(dz),
        ]),
      );
    }
    inbound.push(...leg);
    current = via;
  }
  for (const path of [outbound, inbound]) {
    const crossed = new Set(path.filter((p) => plan.tiles[index(p)]?.bridge).map(index));
    for (const river of plan.rivers) expect(river.some((p) => crossed.has(index(p)))).toBe(true);
  }
  await excursion(plan, surfaces, signal, train, 0, ({ point, move, pose }) => {
    const seen = new Set<string>();
    const walk = (path: Cell[]) => {
      for (const p of path) {
        move(point(p));
        expect(pose().support).toBe("survey:land");
        const marker = s.lights.find(({ terminal }) => index(terminal) === index(p));
        if (marker) {
          const { pin, terminal, id } = marker;
          expect(
            surfaces.inspect(
              pose().centre,
              [pin[0] - terminal[0], 0, pin[1] - terminal[1]],
              plan.cellSize + 0.1,
            ),
          ).toMatchObject({ owner: id, part: "shaft" });
          seen.add(id);
        }
        if (plan.tiles[index(p)]?.bridge) {
          const item = surfaces.inspect(pose().centre, [0, -1, 0], 1.4);
          if (!item || item.owner !== null || !["bridge-deck", "deck-plank"].includes(item.part))
            throw Error(JSON.stringify({ item, p }));
        }
      }
    };
    // The supplier decides the size of its door or bay apron. Actually
    // step onto the indexed slab, recheck native and optical attribution,
    // then return to the street. A centreline-only walk would miss a gap.
    const visit = (id: string, street: Cell) => {
      move(pavedFront(mesh, id));
      expect(pose().support).toBe("site:" + id);
      expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.4)).toMatchObject({
        owner: id,
        part: "frontage.walk",
      });
      move(point(street));
      expect(pose().support).toBe("survey:land");
    };
    visit(s.train, train);
    walk(first);
    visit(s.works, works);
    walk(second);
    visit(s.van, van);
    walk(final);
    const [x, z] = point(cave.at);
    const [dx, dz] = dirs[cave.turn];
    const below = 0.67 * (((cave.depth - 1) * plan.cellSize) / 2 - 0.5);
    move([x - dx * below, z - dz * below]);
    expect(pose().support).toBe("site:" + s.rock);
    expect(pose().centre[1]).toBeLessThan(cave.y - 1.5);
    expect(surfaces.inspect(pose().centre, [0, -1, 0], 3)).toMatchObject({
      owner: s.rock,
      part: "floor",
    });
    expect(surfaces.inspect(pose().centre, [0, 1, 0], 4)).toMatchObject({
      owner: s.rock,
      part: "vault",
    });
    move(point(mouth));
    seen.clear();
    walk(inbound);
    expect(seen).toEqual(new Set(s.lights.map((l) => l.id)));
  });
}
// Drawn before authoring. Preserve both identities and all failed cases.
for (const edition of ["released", "linked"] as const)
  it.each([
    [1794011393, 4.25, false],
    [1097259612, 3.125, true],
  ] as const)(
    edition + " walks from freight transshipment across two named waterways into a cavern %i",
    async (seed, pitch, flip) => {
      await travel(await trial(seed, pitch, flip, edition));
    },
    60000,
  );
