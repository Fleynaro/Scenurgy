import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry, verifySite } from "@scenurgy/settlement-pack";
import type { Cell, SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { installedSite, restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

const style = { period: 0.95, richness: 0.7, hue: 187 };
const paint = (at: Cell, layer: SiteSample["layer"], value = 1): SiteSample => ({
  at,
  layer,
  value,
});

/** Exercise the director gateway, writer and cold re-verification on a bounded painted survey. */
async function generate(sketch: Partial<SiteSketch>, seed = 42) {
  const root = {
    world: parseDurableId("director:extent", ""),
    timeline: parseDurableId("director:root", ""),
    seed: parseWorldSeed(seed),
    catalog: (await installedSite()).metadata.lock,
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(root);
  const full: SiteSketch = {
    size: 9,
    cellSize: 1,
    relief: 0,
    rivers: 0,
    lakes: 0,
    style,
    vegetation: 0,
    items: [],
    links: [],
    samples: [],
    ...sketch,
  };
  const host = await siteGeneration(journal);
  const result = await host.handle(
    canonicalJson(siteDraft(root, full)),
    new AbortController().signal,
  );
  if (result.kind !== "Committed") {
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 1)).toEqual([]);
    return undefined;
  }
  return restoreSite(WorldJournal.recover(root, journal.captureRootCheckpoint()));
}

it("measures full lantern projections against world edges, both sides of a hard parcel and exclusions", async () => {
  const pin: Cell = [8, 4];
  const subject = { id: "beacon", form: "light" as const, pin };
  const tight = {
    items: [{ ...subject, region: [8, 4, 8, 4] as const }],
    samples: [paint([7, 4], "exclude"), paint([8, 3], "exclude")],
  };
  expect(await generate(tight)).toBeUndefined();
  const compact = await generate({ ...tight, style: { ...style, period: 0.2 } });
  expect(compact?.plan.placed[0]?.at).toEqual(pin);
  // Leave exactly one side for the asymmetric arm; the pin itself is immutable.
  const result = await generate(
    {
      items: [{ ...subject, region: [8, 4, 8, 5] }],
      samples: [paint([7, 4], "exclude"), paint([8, 3], "exclude")],
    },
    319,
  );
  if (!result) throw Error("The free side must allow the arm");
  for (const detail of ["near", "far"] as const) {
    const g = buildSiteGeometry(result.plan, detail);
    const extremum = [Infinity, Infinity, -Infinity, -Infinity];
    for (const batch of g.batches)
      for (const part of batch.parts) {
        if (part.owner !== subject.id) continue;
        for (let j = 3 * part.firstFace; j < 3 * (part.firstFace + part.faceCount); j++) {
          const index = (batch.indices[j] ?? -1) * 3;
          const x = (batch.positions[index] ?? NaN) + 4.5,
            z = (batch.positions[index + 2] ?? NaN) + 4.5;
          extremum[0] = Math.min(extremum[0] ?? Infinity, x);
          extremum[1] = Math.min(extremum[1] ?? Infinity, z);
          extremum[2] = Math.max(extremum[2] ?? -Infinity, x);
          extremum[3] = Math.max(extremum[3] ?? -Infinity, z);
        }
      }
    expect(extremum[0]).toBeGreaterThanOrEqual(8);
    expect(extremum[2]).toBeLessThanOrEqual(9);
    expect(extremum[1]).toBeGreaterThanOrEqual(4);
    expect(extremum[3]).toBeGreaterThan(5);
    expect(extremum[3]).toBeLessThan(6);
  }
  const piece = result.plan.placed[0];
  if (!piece) throw Error("Missing pinned lamp");
  expect(verifySite(result.request, { ...result.plan, placed: [{ ...piece, turn: 0 }] })).toBe(
    false,
  );
});

it("reserves an approach only for an intrinsic entrance, active operation or connection", async () => {
  const pin: Cell = [2, 2];
  const samples = [
    [1, 2],
    [3, 2],
    [2, 1],
    [2, 3],
  ].map(([x, z]) => paint([x ?? 0, z ?? 0], "exclude"));
  for (const form of ["rock", "well", "tree"] as const) {
    const result = await generate({ size: 5, samples, items: [{ id: "idle", form, pin }] });
    expect(result?.plan.placed[0]).toMatchObject({ at: pin, entrance: false });
  }
  for (const form of ["tent", "waterSource"] as const)
    expect(
      await generate({ size: 5, samples, items: [{ id: "active", form, pin }] }),
    ).toBeUndefined();
  const connected = {
    size: 7,
    items: [
      { id: "marker", form: "rock" as const, pin },
      { id: "signal", form: "lamp" as const, pin: [5, 4] as Cell },
    ],
    links: [{ from: "marker", to: "signal", kind: "connect" as const, distance: 1 }],
  };
  expect(await generate({ ...connected, samples })).toBeUndefined();
  const open = await generate({ ...connected, samples: samples.slice(1) });
  expect(open?.plan.tiles[2 * 7 + 1]?.road).toBe(true);
});

it("retains both painted-span axes when lengths tie and publishes only the viable orientation", async () => {
  for (const rotated of [false, true])
    for (const mirror of [-1, 1]) {
      const at = (a: number, b: number): Cell =>
        rotated ? [2 + b, 2 + mirror * a] : [2 + mirror * a, 2 + b];
      const original = {
        size: 5,
        relief: 1,
        samples: [
          paint(at(0, 0), "water"),
          paint(at(0, 0), "road"),
          paint(at(1, 0), "height"),
          paint(at(0, 1), "height", 0),
          paint(at(0, -1), "height", 0),
        ],
      };
      const broad = await generate(original),
        narrow = await generate({
          ...original,
          samples: [...original.samples, paint(at(1, 0), "road", 0)],
        });
      if (!broad || !narrow) throw Error("Both requests admit the same supported span");
      expect(verifySite(broad.request, narrow.plan)).toBe(true);
      const roads = broad.plan.tiles.flatMap((tile, i) =>
        tile.road ? [[i % 5, Math.floor(i / 5)]] : [],
      );
      expect(roads).toHaveLength(3);
      for (const cell of [at(0, -1), at(0, 0), at(0, 1)]) expect(roads).toContainEqual(cell);
      expect(broad.plan.tiles[12]?.bridge).toBe(true);
    }
});

it("backtracks a locally admissible painted bearing when a remote road lock makes its final grade impossible", async () => {
  const result = await generate({
    size: 5,
    relief: 1,
    samples: [
      paint([2, 2], "road"),
      paint([2, 2], "water"),
      paint([0, 2], "road"),
      paint([0, 2], "height"),
      paint([2, 1], "height", 0),
      paint([2, 3], "height", 0),
    ],
  });
  if (!result) throw Error("An independent north-south span is admissible");
  const { plan, request } = result;
  expect(plan.tiles.flatMap((tile, i) => (tile.road ? [i] : []))).toEqual([7, 10, 12, 17]);
  expect(plan.tiles[11]?.road).toBe(false);
  // Forge a route whose adjacent station-centre rise meets the old 0.4 criterion
  // while the shorter physical ramp and walker capsule cannot climb it.
  const raised = (i: number) => i === 7 || i === 17;
  expect(
    verifySite(
      {
        ...request,
        samples: request.samples.map((m) =>
          m.layer === "height" && m.at[0] === 2 ? { ...m, value: 0.4 } : m,
        ),
      },
      { ...plan, tiles: plan.tiles.map((tile, i) => (raised(i) ? { ...tile, y: 0.4 } : tile)) },
    ),
  ).toBe(false);
});

it.each(Array.from({ length: 20 }, (_, i) => i + 1))(
  "contains a pinned physical shell in a clearing beside a river, seed %i",
  async (seed) => {
    const size = 19;
    const result = await generate(
      {
        size,
        cellSize: 1,
        rivers: 1,
        vegetation: 0.65,
        style: { period: 0.85, richness: 0.7, hue: 99 },
        features: [
          { id: "stream", kind: "river" },
          { id: "glade", kind: "clearing", area: 37, near: { feature: "stream", distance: 1 } },
        ],
        items: [
          {
            id: "dwelling",
            form: seed % 2 ? "house" : "hall",
            pin: [9, 8],
            terrain: [
              { feature: "glade", kind: "inside", distance: 0 },
              ...(seed % 3 ? [{ feature: "stream", kind: "near" as const, distance: 1 }] : []),
            ],
          },
        ],
      },
      seed,
    );
    if (!result) throw Error("Missing mixed-scale witness");
    const { plan, request } = result,
      patch = plan.patches?.find((p) => p.id === "glade"),
      piece = plan.placed[0];
    if (!patch || !piece) throw Error("Missing retained shell or clearing");
    expect(piece.at).toEqual([9, 8]);
    const cells = new Set(patch.cells);
    for (const level of ["near", "far"] as const) {
      const bounds = buildSiteGeometry(plan, level).owners[0]?.bounds;
      if (!bounds) throw Error("Missing transferred owner");
      for (
        let z = Math.floor(bounds.min[2] + size / 2 + 1e-7);
        z < Math.ceil(bounds.max[2] + size / 2 - 1e-7);
        z++
      )
        for (
          let x = Math.floor(bounds.min[0] + size / 2 + 1e-7);
          x < Math.ceil(bounds.max[0] + size / 2 - 1e-7);
          x++
        )
          expect(cells.has(z * size + x)).toBe(true);
    }
    // The awning projects into the building's own shared entrance cell. Removing only
    // that cell leaves a connected, properly sized clearing beside the same river.
    const dx = [0, 1, 0, -1][piece.turn] ?? 0,
      dz = [1, 0, -1, 0][piece.turn] ?? 0;
    const reach = (piece.depth + 1) / 2,
      port = (piece.at[1] + dz * reach) * size + piece.at[0] + dx * reach;
    expect(cells.delete(port)).toBe(true);
    const candidates = plan.tiles.flatMap((t, i) =>
      !t.water &&
      !cells.has(i) &&
      i !== port &&
      [i - size, i + size, i - 1, i + 1].some((j) => cells.has(j))
        ? [i]
        : [],
    );
    const weaker = {
      ...request,
      featureLinks: request.featureLinks?.filter((l) => l.kind !== "inside") ?? [],
    };
    const changed = candidates
      .map((i) => ({
        ...plan,
        tiles: plan.tiles.map((tile, j) => (i === j ? { ...tile, vegetation: 0, rock: 0 } : tile)),
        patches: [{ id: patch.id, cells: [...cells, i] }],
      }))
      .find((p) => verifySite(weaker, p));
    if (!changed) throw Error("Missing matched evidence control");
    expect(verifySite(request, changed)).toBe(false);
  },
);
