import { it, expect } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { siteDraft } from "@scenurgy/settlement-pack/specialists";
import {
  buildInterchange,
  buildRoadway,
  roadSettings,
  type RoadNetwork,
} from "@scenurgy/routes-pack/roadway";
import type { Point } from "@scenurgy/routes-pack/core";
import {
  nativeBridgeSite,
  nativeBridgeGeneration,
} from "../../../apps/client/composition/transport/native-bridge";
import { readIndexedRoadSite } from "../../../apps/client/composition/transport/grade-replay";
import { nominateSitePavementEnd } from "../../../apps/client/composition/transport/pavement-ends";
import { measureWetCollector } from "../../../apps/client/composition/transport/collector-span";
import { wetBridgeSketch } from "./native-bridge-fixture";

const id = (x: string) => parseDurableId("citybank:" + x, "");
const signal = new AbortController().signal;
const variants = [
  { seed: 31007, pitch: 8.5, lane: 3, base: 1.5, size: 20, row: 7, rotate: false },
  { seed: 9811, pitch: 9, lane: 3.25, base: 1.75, size: 19, row: 6, rotate: true },
] as const;

it.each(variants)(
  "measures a detached wet two-lane cross-section at seed $seed",
  async ({ seed, pitch, lane, base, size, row, rotate }) => {
    const { site, demand } = wetBridgeSketch({
      pitch,
      size,
      rotate,
      height: base,
      seed,
      widthMm: 3000,
      slabMm: 500,
    });
    const [kit, host] = await Promise.all([nativeBridgeSite(), nativeBridgeGeneration()]);
    const genesis = {
      world: id("bank"),
      timeline: id("birth"),
      seed: parseWorldSeed(seed),
      catalog: kit.metadata.lock,
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const journal = new WorldJournal(genesis);
    const result = await host.handle(journal, siteDraft(genesis, site), signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const saved = journal.captureRootCheckpoint(),
      cold = WorldJournal.recover(genesis, structuredClone(saved)),
      { head, view } = cold.snapshot();
    const source = await readIndexedRoadSite(
      cold,
      kit,
      () => cold.head() === head && cold.read() === view,
      signal,
      true,
      true,
    );
    if (!source?.wet) throw Error("missing retained wet soil");
    for (const station of demand.stations)
      expect(
        nominateSitePavementEnd(source.plan, station, pitch * 1000, 2750, 150),
      ).toBeUndefined();
    const wet = source.wet;
    const bank = (row + 0.5 - size / 2) * pitch,
      mid = (9 - size / 2) * pitch,
      lo = mid - 2 * pitch,
      hi = mid + 2 * pitch,
      top = base + 0.75;
    const point = (s: number, y = top): Point => (rotate ? [bank, y, s] : [s, y, bank]);
    const graph: RoadNetwork = {
      nodes: [
        { id: "first", at: point(lo) },
        { id: "last", at: point(hi) },
      ],
      edges: [
        {
          id: "wet",
          from: "first",
          to: "last",
          bridge: {
            piers: 0,
            depth: 0.5,
            girderDepth: 0,
            girderCount: 0,
            railHeight: 0,
            railRows: 0,
          },
        },
      ],
    };
    const settings = roadSettings({
      lanes: 2,
      laneWidth: lane,
      walkLeft: 1.25,
      walkRight: 1.25,
      shoulder: 0,
      curb: 0,
      thickness: 0.25,
      gradeLimit: 0.05,
      edgeLine: 0,
      reflectorPitch: 0,
      doubleLine: 0,
      gap: 0,
      crackDensity: 0,
      // No division paint in the rotated survey: two lanes must come from their actual strips.
      stripe: rotate ? 0 : 0.12,
    });
    const limits = { bearingMm: 750, headroomMm: 2750, clearanceMm: 1000 };
    const fingerprints = new Set<string>(),
      sizes: number[] = [];
    for (const lod of [0, 1, 2] as const) {
      const bridge = await buildInterchange(graph, settings, lod, signal);
      const approach = (at: number) =>
        buildRoadway(
          { origin: point(at), length: pitch * 0.5, heading: rotate ? 0 : 90 },
          { ...settings, thickness: 0.75 },
          lod,
          signal,
        );
      const a = await approach(lo - pitch * 0.5),
        b = await approach(hi);
      const result = measureWetCollector(source, bridge, [b, a], limits, signal);
      expect(result).toMatchObject({
        axis: rotate ? 2 : 0,
        spanM: 4 * pitch,
        laneM: lane,
        walkM: 1.25,
        seatM: 0.75,
        bedM: base,
        topM: top,
        freeboardM: base,
        headroomM: 2.75,
        approachM: [pitch * 0.5, pitch * 0.5],
      });
      expect(result?.faces).toBeLessThanOrEqual(8192);
      expect(measureWetCollector(source, bridge, [a, b], limits, signal)).toEqual(result);

      sizes.push(bridge.meshes.reduce((n, v) => n + v.indices.length / 3, 0));
      fingerprints.add(bridge.digest);
      const read = (candidate = bridge, first = a, survey = source) =>
        measureWetCollector(survey, candidate, [first, b], limits, signal);
      expect(read(bridge, b)).toBeUndefined();
      expect(read({ ...bridge, ports: bridge.ports.slice(0, -1) })).toBeUndefined();
      expect(
        read(bridge, {
          ...a,
          ports: a.ports.map((p) =>
            p.surface === "road" ? { ...p, profile: { ...p.profile, lanes: 1 } } : p,
          ),
        }),
      ).toBeUndefined();
      const cut = structuredClone(a);
      const draw = cut.meshes.find((m) => m.material === "routes:walk");
      if (!draw) throw Error("No sidewalk surface");
      draw.indices.fill(0, 0, 3);
      expect(read(bridge, cut)).toBeUndefined();
      const gap = structuredClone(bridge);
      gap.contact.fill(0, 0, 9);
      expect(read(gap)).toBeUndefined();
      const missingSide = structuredClone(bridge);
      const slab = missingSide.meshes.find((m) => m.material === "routes:slab");
      if (!slab) throw Error("No native structural slab");
      // The first two faces are the underside. Break the vertical outer web only.
      slab.indices.fill(0, 6, 9);
      expect(read(missingSide)).toBeUndefined();
      if (lod === 0) {
        const short = {
          ...a,
          ports: a.ports.map((p) => (p.surface === "walk" ? { ...p, width: p.width - 0.125 } : p)),
        };
        expect(read(bridge, short)).toBeUndefined();
        const obstruction: (typeof source.obstructions)[number] = {
          owner: null,
          span: { min: [...point(mid - 0.25, top + 1)], max: [...point(mid + 0.25, top + 3)] },
        };
        expect(
          read(bridge, a, { ...source, obstructions: [...source.obstructions, obstruction] }),
        ).toBeUndefined();
        const sunken = await buildRoadway(
          {
            origin: point(lo - pitch * 0.5, top - 0.125),
            length: pitch * 0.5,
            heading: rotate ? 0 : 90,
          },
          { ...settings, thickness: 0.625 },
          lod,
          signal,
        );
        expect(read(bridge, sunken)).toBeUndefined();
        const piers = await buildInterchange(
          {
            ...graph,
            edges: [
              {
                id: "pier",
                from: "first",
                to: "last",
                bridge: { piers: 1, depth: 0.5, girderCount: 0, railHeight: 0 },
              },
            ],
          },
          settings,
          lod,
          signal,
        );
        expect(read(piers)).toBeUndefined();
        const empty = {
          ...source,
          wet: { ...wet, fluid: { ...wet.fluid, indices: new Uint16Array() } },
        };
        expect(read(bridge, a, empty)).toBeUndefined();
        const lower = structuredClone(wet);
        for (const [i, v] of lower.ground.collision.positions.entries())
          if (i % 3 === 1) lower.ground.collision.positions[i] = v - 0.125;
        expect(read(bridge, a, { ...source, wet: lower })).toBeUndefined();
        expect(
          measureWetCollector(
            source,
            bridge,
            [a, b],
            { ...limits, clearanceMm: base * 1000 + 125 },
            signal,
          ),
        ).toBeUndefined();
        expect(() =>
          measureWetCollector(source, bridge, [a, b], limits, AbortSignal.abort()),
        ).toThrow();
      }
    }
    expect(fingerprints.size).toBe(1);
    expect(new Set(sizes).size).toBe(3);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  },
  25000,
);
