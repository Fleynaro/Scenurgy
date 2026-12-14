import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { excursion, front, route } from "./site-footpath";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { Telemetry } from "@scenurgy/telemetry";
import { transport } from "../assets/site-transport";
import { siteOutputBytes } from "../../../apps/client/compute/site/packet";
import { materializeSite } from "../../../apps/client/compute/site";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  habitatSitePack,
  districtSitePack,
  traverseSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { expect, it } from "vitest";
import {
  sitePedestrian,
  verifySite,
  observeRiverSpans,
  type SiteSketch,
  type Cell,
  type SiteSample,
} from "@scenurgy/settlement-pack";
const size = 27;
const eyeLift = 0.62; // Same offset over the standing capsule centre as the site camera.
const deckHeight = 0.12,
  pathLift = 0.045; // Physical design targets, not renderer samples.
const signal = new AbortController().signal;
const courses = ["reed", "cedar"] as const;
const samples = [
  [485575102, 3.575, 12, false, false],
  [1899301744, 2.65, 23, true, false],
  [2077305025, 3.25, 30, false, true],
] as const;
/** Use an optional installation rather than a convenient gallery. Both
 * predicates bind the same trip, not two roads that may miss one another.
 * @param seed - Preselected world identity. @param cellSize - Metres per station.
 * @param relief - Unreserved uplift ceiling in metres. @param turn - Transpose the reach.
 * @param outlets - Require north/south drainage by keeping the other borders dry.
 * @returns Reopened World and its actual transferred near scene. */
async function trial(
  seed: number,
  cellSize: number,
  relief: number,
  turn: boolean,
  outlets: boolean,
) {
  const packs = [habitatSitePack, districtSitePack, traverseSitePack];
  const install = await installSiteProviders(packs);
  const root = {
    world: parseDurableId("path:reach", ""),
    timeline: parseDurableId("path:record", ""),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: install.metadata.lock,
    seed: parseWorldSeed(seed),
  };
  const journal = new WorldJournal(root);
  const style = { period: 0.27, hue: 168, richness: 0.51 };
  const orient = (p: Cell): Cell => (turn ? [p[1], p[0]] : p);
  const borders: SiteSample[] = [];
  if (outlets)
    for (let z = 0; z < size; z++)
      for (const x of [0, size - 1]) borders.push({ at: [x, z], layer: "water", value: 0 });
  const sketch: SiteSketch = {
    size,
    cellSize,
    relief,
    vegetation: 0.68,
    rivers: 0,
    lakes: 0,
    style,
    samples: [
      ...borders,
      { at: orient([1, 1]), layer: "rock", value: 0.77 },
      { at: orient([size - 2, size - 2]), layer: "forest", value: 0.92 },
    ],
    zones: [
      {
        id: "reach",
        vertices: (
          [
            [4, 5],
            [22, 5],
            [22, 20],
            [4, 20],
          ] as const
        ).map(orient),
      },
    ],
    features: courses.map((id) => ({ id, kind: "river", crossing: true, zones: ["reach"] })),
    items: [
      { id: "porter", form: "rest" },
      { id: "pond", form: "light" },
    ],
    links: courses.map((via) => ({
      from: "porter",
      to: "pond",
      via,
      distance: 1,
      kind: "connect",
    })),
  };
  const host = await siteGeneration(journal, undefined, { installation: install });
  const result = await host.handle(canonicalJson(siteDraft(root, sketch)), signal);
  if (result.kind !== "Committed")
    throw Error("seed " + String(seed) + ": " + canonicalJson(result));
  const saved = journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(root, structuredClone(saved));
  const linked = await installSiteProviders(packs.reverse());
  const { plan, request } = await restoreSite(cold, undefined, linked);
  expect(verifySite(request, plan, linked.stock)).toBe(true);
  const spans = observeRiverSpans(request, plan);
  const [ground] = cold.read().byType("site:Surface", undefined, 2);
  if (!ground) throw Error("Lost terrain");
  expect(cold.read().asset(ground.id)?.recipe).toMatchObject({
    provider: "habitat:basin",
    packageDigest: linked.metadata.packPin("habitat")?.digest,
  });
  expect(linked.metadata.lock).toBe(install.metadata.lock);
  expect(Math.max(...plan.tiles.map((t) => t.y))).toBeGreaterThan(relief * 0.65);
  for (const name of courses) expect(spans?.get(name)?.routes).toBe(1);
  const t = new Telemetry("test.watershed", false),
    span = t.start("test.watershed.reopen");
  const stream = transport(t, linked);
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
      linked.metadata.lock,
    );
    expect(stream.detached()).toBe(true);
    expect(stream.packets.filter(Boolean).length).toBeGreaterThan(1);
    expect(Math.max(...stream.packets)).toBeLessThanOrEqual(siteOutputBytes);
    verified = true;
    return { plan, mesh, spans, cold, saved, outlets };
  } finally {
    stream.pool.dispose();
    t.finish(span, verified ? "ok" : "error");
  }
}
const index = ([x, z]: Cell) => x + size * z;
/** @param scene - Cold physical and optical stock under one unchanged checkpoint.
 * @param skew - Exercise non-centred walking inside the declared lateral margin.
 * @returns Resolves after crossing each requested channel and returning to the first frontage. */
async function travel(scene: Awaited<ReturnType<typeof trial>>, skew: number) {
  const { plan, mesh, spans, saved, cold, outlets } = scene;
  const surfaces = await readSiteSurfaces(mesh, plan, signal);
  if (!surfaces) throw Error("No surface readback");
  const port = (name: string) => {
    const p = plan.placed.find((p) => p.id === name);
    if (!p) throw Error("Missing front");
    return front(p);
  };
  const a = port("porter"),
    b = port("pond"),
    path = [a, ...route(plan, a, b)];
  // An inland turn at a deck or a second bridge elsewhere on that river
  // cannot stand in for this through passage. Measure every station in order.
  const pathIndex = new Map(path.map((cell, i) => [index(cell), i]));
  const chosen = courses.map((name) => {
    const span = spans?.get(name);
    if (!span) throw Error("No span over " + name);
    const order = span.stations.map((p) => pathIndex.get(index(p)) ?? -1);
    const channel = pathIndex.get(index(span.channel)) ?? -1;
    expect(order.slice(1, -1)).toContain(channel);
    expect(channel).toBeGreaterThan(0);
    const [first, second] = order;
    if (first === undefined || second === undefined) throw Error("Missing bridge bearings");
    if (first > second) order.reverse();
    const departure = order[0];
    if (departure === undefined) throw Error("No departure bank");
    for (const [i, position] of order.entries()) {
      expect(position).toBeGreaterThanOrEqual(0);
      expect(position).toBe(departure + i);
      const p = path[position];
      if (!p) throw Error("Named station absent from the through walk");
      expect(plan.tiles[index(p)]?.bridge).toBe(i > 0 && i < order.length - 1);
    }
    if (outlets) expect(new Set(span.stations.map((p) => p[1])).size).toBe(1);
    return channel;
  });
  expect(chosen[0]).not.toEqual(chosen[1]);
  // Compare with the level deck rather than equating the mountain height
  // with a path climb: a route can correctly stay in a lower wet valley.
  // Require at least one full capsule diameter of actual vertical travel.
  let minFeet = Infinity,
    maxFeet = -Infinity;
  const ticks = await excursion(plan, surfaces, signal, a, skew, ({ point, move, tick, pose }) => {
    const views = new Set<string>();
    const spansSeen = new Set<number>();
    /** @param p - The station just reached on foot, in grid coordinates.
     * Check standing height and what can be seen from the real player eye,
     * not from a camera placed above a tree. Inspect a rail on the way out. */
    const station = (p: Cell) => {
      const t = plan.tiles[index(p)];
      if (!t?.road) throw Error("No path");
      expect(pose().support).toBe("survey:land");
      const leg = surfaces.inspect(pose().centre, [0, -1, 0], 1.5);
      if (
        !leg ||
        leg.owner !== null ||
        !(t.bridge ? ["deck-plank", "bridge-deck"] : ["path"]).includes(leg.part)
      )
        throw Error("Sight failure " + JSON.stringify({ p, leg, t }));
      const feet = pose().centre[1] - siteWalker.height / 2 - siteWalker.skinMetres;
      minFeet = Math.min(minFeet, feet);
      maxFeet = Math.max(maxFeet, feet);
      // A merged, quantised Havok shape is not the metre-double survey.
      // Require the native support to be within 2 mm of its construction
      // target, well below both the 22 mm contact skin and 45 mm path lift.
      expect(Math.abs(feet - (t.bridge ? deckHeight : t.y + pathLift))).toBeLessThan(0.002);
      const [x, y, z] = pose().centre;
      const eye = [x, y + eyeLift, z] as const;
      // A fixed near-horizontal panorama can skip a bank directly under
      // the bridge. Also aim at the water datum half and one station away,
      // accounting for both changing walking height and authored spacing.
      const down = -eye[1] / plan.cellSize;
      for (let a = 0; a < 12; a++) {
        for (const slope of [down * 2, down, -0.22, 0.08]) {
          const look = surfaces.inspect(
            eye,
            [Math.sin((a * Math.PI) / 6), slope, Math.cos((a * Math.PI) / 6)],
            70,
          );
          if (look) views.add(look.part.startsWith("plant:") ? "plant" : look.part);
        }
      }
      const row = pathIndex.get(index(p)) ?? -1;
      const crossing = chosen.indexOf(row);
      if (crossing < 0 || spansSeen.has(crossing)) return;
      spansSeen.add(crossing);
      const last = path[row - 1];
      if (!last) throw Error("No inland approach");
      const [dx, dz] = [p[0] - last[0], p[1] - last[1]] as const;
      const sign = crossing ? 1 : -1;
      const side: Cell = [sign * dz, -sign * dx];
      // The two rail halves stop short of the hub centre. Walk near the
      // actual continuous rail, look both at and beyond it, then press into
      // the obstacle, reverse and return to the same hub without teleporting.
      const distance = plan.cellSize * 0.22;
      const along: Cell = [x + dx * distance, z + dz * distance];
      move(along);
      const [nearX, nearY, nearZ] = pose().centre;
      const sideView = new Set<string>();
      for (let degrees = 6; degrees <= 74; degrees += 2) {
        const sight = surfaces.inspect(
          [nearX, nearY + eyeLift, nearZ],
          [side[0], -Math.tan((degrees * Math.PI) / 180), side[1]],
          8,
        );
        if (sight) sideView.add(sight.part);
      }
      expect(sideView.has("bridge-rail")).toBe(true);
      expect(sideView.has("water") || sideView.has("shallows")).toBe(true);
      const budget = Math.ceil(plan.cellSize / 2 / siteWalker.stepMetres);
      let n = 0;
      for (; n < budget; n++) {
        const step = tick(side);
        if (step.kind !== "Moved") {
          expect(step).toMatchObject({
            kind: "Blocked",
            reason: "obstacle",
            owner: "survey:land",
          });
          break;
        }
      }
      expect(n).toBeLessThan(budget);
      expect(n).toBeGreaterThan(0);
      move(along);
      move(point(p));
    };
    station(a);
    for (const p of [...path.slice(1), ...path.slice(0, -1).reverse()]) {
      move(point(p));
      station(p);
    }
    expect(spansSeen.size).toBe(courses.length);
    for (const part of ["water", "plant", "bank", "ground"])
      expect(views.has(part), part).toBe(true);
  });
  // Visit every edge of the path in both directions, including the two rail probes.
  expect(maxFeet - minFeet).toBeGreaterThan(2 * siteWalker.radius);
  expect(ticks).toBeGreaterThan((2 * (path.length - 1) * plan.cellSize) / siteWalker.stepMetres);
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}
it.each(samples)(
  "walks across two tributaries %i",
  async (seed, pitch, relief, turn, outlets) => {
    await travel(
      await trial(seed, pitch, relief, turn, outlets),
      sitePedestrian.lateralMarginM * 0.6 * (turn ? -1 : 1),
    );
  },
  30000,
);
