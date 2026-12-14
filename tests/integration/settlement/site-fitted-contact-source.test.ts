import { assert, expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { furnishApartments } from "@scenurgy/buildings-pack/shared-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { steppedCells } from "@scenurgy/levels-pack/shared-fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";
import homeware from "@scenurgy/indoor-props-pack/site-stock";
import publicSpace from "@scenurgy/public-space-pack/site-stock";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  siteFlights,
  solveSite,
  stockExtents,
  verifySite,
  type SiteItem,
  type SiteRequest,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  fittedContactSourceSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteOrientationPack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";

import { apartmentWalk } from "./apartment-walk";
import { altered } from "./site-source";
import { walkSteps } from "./walk-steps";
import { excursion, front, route } from "./site-footpath";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";

const host = furnishApartments(partitions, vertical, steppedCells(18));
const packs = [host, siteOrientationPack, furniture, homeware, publicSpace];
const signal = new AbortController().signal;
const realSurvey: SiteSketch = {
  size: 41,
  cellSize: 2.15,
  relief: 0.12,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  style: { period: 0.72, richness: 0.42, hue: 184 },
  items: [
    { id: "host", form: "built:MultiFamily", floors: 2, pin: [21, 17], facing: "south" },
    { id: "visitor-clock", form: "civic-fixtures:PublicClock", pin: [17, 36], facing: "north" },
    { id: "ground", form: "furnish:LinenChest", pin: [16, 13] },
    { id: "upper", form: "props:Hamper", pin: [16, 13] },
  ],
  links: [
    { from: "host", to: "visitor-clock", kind: "connect", distance: 1 },
    { from: "host", to: "visitor-clock", kind: "apart", distance: 20 },
  ],
};

type Demand = "plain" | "hard-near" | "wrong-storey" | "wrong-owner" | "missing-edge";

/** @returns The original bounded survey, submitted to the real Site coordinator. */
async function publish(
  edition: readonly SiteProviderPack[],
  demand: Demand = "plain",
  beforeVerify?: () => void,
) {
  const kit = await installSiteProviders(edition);
  const root = {
    world: parseDurableId("fitted:region", ""),
    timeline: parseDurableId("fitted:original", ""),
    seed: parseWorldSeed(409723),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const before = journal.snapshot();
  const draft = siteDraft(root, realSurvey);
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      ...(["ground", "upper"] as const).flatMap((role, i) => [
        ...(i && demand === "missing-edge"
          ? []
          : [
              author.require(
                "service." + role,
                "site:servedBy",
                author.ref("host"),
                author.ref(role),
              ),
            ]),
        author.require(
          "floor." + role,
          "built:inUnit",
          author.ref(i && demand === "wrong-owner" ? "visitor-clock" : "host"),
          author.ref(role),
          String(i && demand === "wrong-storey" ? 3 : 1 + i) + ".left.1",
        ),
      ]),
      ...(demand === "hard-near"
        ? [author.require("exact-near", "site:near", author.ref("host"), author.ref("upper"), 5)]
        : []),
    ],
  };
  const requests: SiteRequest[] = [];
  const writer = await siteGeneration(
    journal,
    (r, s) => {
      requests.push(r);
      return Promise.resolve(solveSite(r, { stock: kit.stock, signal: s }));
    },
    {
      installation: kit,
      ...(beforeVerify && {
        compose(execution) {
          return {
            ...execution,
            verify(candidate, context) {
              beforeVerify();
              return execution.verify(candidate, context);
            },
          };
        },
      }),
    },
  );
  const result = await writer.handle(canonicalJson(command), signal);
  return { result, requests, kit, root, journal, before };
}

it("retains the legacy exact stop for the identical pinned fine-pitch survey", async () => {
  const old = await publish(packs);
  expect(old.kit.metadata.lock).toBe(
    "f179499311309c64a97ea351b2b3ab238e535c13eccdd722d2c25e2bf319ece6",
  );
  expect(old.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(old.requests[0]?.links.slice(0, 2)).toEqual([
    { from: "host", to: "ground", kind: "near", distance: 5 },
    { from: "host", to: "upper", kind: "near", distance: 5 },
  ]);
  expect(old.journal.read()).toBe(old.before.view);
  expect(old.journal.batches(undefined, 1)).toEqual([]);
});

const fitted = [...packs, fittedContactSourceSitePack];

it("checks a dry road and two distant native socket floors through ordinary World and cold delivery", async () => {
  const original = await publish(fitted);
  expect(original.result, canonicalJson(original.result)).toMatchObject({ kind: "Committed" });
  expect(original.requests[0]?.links).toEqual(realSurvey.links);
  const saved = original.journal.captureRootCheckpoint();
  const cold = WorldJournal.recover(original.root, structuredClone(saved));
  const reader = await installSiteProviders([...fitted].reverse());
  expect(reader.metadata.lock).toBe(original.root.catalog);
  expect(reader.metadata.packPin("relational-source")?.version).toMatch(/^1\.2\.0-/u);
  const source = cold
    .batchAtRevision(1)
    ?.events.flatMap((event) =>
      event.kind === "Asset.Bind" && "siteSource" in event.binding.recipe.construction
        ? [event.binding.recipe.construction.siteSource]
        : [],
    );
  expect(source).toHaveLength(1);
  expect(source?.[0]).toMatchObject({ priorRevision: 0, choices: [] });
  for (const detail of ["near", "far"] as const) {
    const { request, plan, readback, edges } = await restoreSite(
      cold,
      undefined,
      reader,
      undefined,
      {
        detail,
        signal,
        maxBytes: 8 * 1024 * 1024,
      },
    );
    expect(request.links).toEqual(realSurvey.links);
    expect(edges).toEqual(
      ["ground", "upper"].map((role) => ({
        relation: "site:servedBy",
        from: "site:host",
        to: "site:" + role,
      })),
    );
    const get = (id: string) => {
      const item = plan.placed.find((p) => p.id === id);
      assert(item);
      return item;
    };
    const venue = get("host"),
      clock = get("visitor-clock"),
      lower = get("ground"),
      upper = get("upper");
    expect(venue).toMatchObject({
      form: "built:CommonApartments",
      at: [21, 17],
      turn: 0,
      floors: 2,
    });
    expect(clock).toMatchObject({ form: "civic-fixtures:Clock", at: [17, 36], turn: 2 });
    expect(lower).toMatchObject({ at: [16, 13], socket: { name: "1.left.1", owner: venue.id } });
    expect(upper).toMatchObject({ at: lower.at, socket: { name: "2.left.1", owner: venue.id } });
    expect(Math.abs(venue.at[0] - upper.at[0]) + Math.abs(venue.at[1] - upper.at[1])).toBe(9);
    const road = route(plan, front(clock), front(venue));
    expect(road.length).toBeGreaterThan(6);
    expect(
      road.every(([x, z]) => {
        const tile = plan.tiles[x + z * plan.size];
        return tile?.road && !tile.water && !tile.bridge;
      }),
    ).toBe(true);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, reader.stock);
    const proof = readback?.open(request, plan, cold.head().catalog, detail, signal);
    assert(proof);
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const flight = siteFlights(mesh, plan)?.flights[0];
    assert(flight);
    expect(flight).toMatchObject({ owner: venue.id, count: 18 });
    for (const [piece, level] of [
      [lower, 0],
      [upper, 1],
    ] as const) {
      const physical = mesh.owners.find((p) => p.id === piece.id)?.bounds;
      assert(physical);
      expect(physical.min[1]).toBeCloseTo(flight.first[1] + level * flight.count * flight.rise, 5);
      expect(physical.max[1]).toBeGreaterThan(physical.min[1] + 0.2);
    }
    expect(
      mesh.batches.some((b) =>
        b.parts.some((p) => p.owner === clock.id && p.part.includes("dial")),
      ),
    ).toBe(true);
    if (detail === "near") {
      const start = front(clock);
      const surfaces = await readSiteSurfaces(mesh, plan, signal);
      assert(surfaces);
      expect(
        await excursion(plan, surfaces, signal, start, 0, (walk) => {
          for (const cell of [...road, ...road.slice(0, -1).reverse(), start]) {
            walk.move(walk.point(cell));
            const stance = walk.pose();
            expect(stance.support).toBe("survey:land");
            expect(surfaces.inspect(stance.centre, [0, -1, 0], 1.3)?.part).toBe("path");
          }
        }),
      ).toBeGreaterThan(2 * road.length);
      const stairs = apartmentWalk(plan, mesh, venue, 4, true).map((p) => p.point);
      expect(
        await walkSteps(plan, mesh, venue, stairs, 18, ["upper"], undefined, 5),
      ).toBeGreaterThan(400);
      const orbit = apartmentWalk(plan, mesh, venue, 4).map((p) => p.point);
      await expect(walkSteps(plan, mesh, venue, orbit, 18)).rejects.toThrow(
        /Blocked.*obstacle.*site:host/u,
      );
    }
  }
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}, 15_000);

/** @param attempt - A failed command on the exact empty authored World. */
function unmodified(attempt: Awaited<ReturnType<typeof publish>>) {
  expect(attempt.journal.head()).toBe(attempt.before.head);
  expect(attempt.journal.read()).toBe(attempt.before.view);
  expect(attempt.journal.batches(undefined, 1)).toEqual([]);
  expect(attempt.journal.commandReceipts(undefined, 1)).toEqual([]);
}

it.each(["hard-near", "wrong-owner", "wrong-storey", "missing-edge"] as const)(
  "refuses %s without publishing the independent street or any other native stock",
  async (demand) => {
    const attempt = await publish(fitted, demand);
    expect(attempt.result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    unmodified(attempt);
    if (demand === "hard-near") {
      // Identical operands to the old generated link; only the original
      // explicit requirement remains. A different floor proof cannot weaken it.
      expect(attempt.requests[0]?.links).toEqual([
        { kind: "near", from: "host", to: "upper", distance: 5 },
        ...realSurvey.links,
      ]);
    }
    if (demand === "missing-edge" || demand === "wrong-owner") expect(attempt.requests).toEqual([]);
  },
);

/** @param remove - Missing observed native property or explicit negative evidence.
 * @param enabled - Actual read failure may enter only at the later writer fence. */
function bearingFixture(remove: boolean, enabled: () => boolean): SiteProviderPack {
  return {
    ...host,
    recipes: host.recipes.map((row) =>
      !row.socketOperation
        ? row
        : {
            ...row,
            version: row.version + (remove ? ".unavailable-observation" : ".negative-observation"),
            build(frame, ...args) {
              const mesh = frame.mesh,
                write = mesh.face.bind(mesh);
              if (!frame.fine && mesh.observeSlots && enabled())
                mesh.face = (...faces) => {
                  if (faces[1] === "w0.f1.slab.floor") {
                    if (remove) faces.length = 9;
                    else faces[9] = false;
                  }
                  write(...faces);
                };
              try {
                row.build(frame, ...args);
              } finally {
                mesh.face = write;
              }
            },
          },
    ),
  };
}

it.each([
  { when: "read", missing: true, reason: "IncompleteContext" },
  { when: "read", missing: false, reason: "RejectedAssignment" },
  { when: "F11", missing: true, reason: "IncompleteContext" },
] as const)(
  "keeps $when missing=$missing at $reason rather than certifying bearing",
  async ({ when, missing, reason }) => {
    let late = false;
    const edition = [bearingFixture(missing, () => when === "read" || late), ...fitted.slice(1)];
    const attempt = await publish(
      edition,
      "plain",
      when === "F11"
        ? () => {
            late = true;
          }
        : undefined,
    );
    expect(attempt.result).toMatchObject({ kind: "Unresolved", reason });
    expect(late).toBe(when === "F11");
    unmodified(attempt);
  },
);

it("uses only the exact enrolled reader and the authenticated original socket bound to its own birth", async () => {
  await expect(
    installSiteProviders([...packs, { ...fittedContactSourceSitePack }]),
  ).rejects.toThrow("Relational source requires the exact installed proof reader");
  const { result, kit, root, journal } = await publish(fitted);
  expect(result).toMatchObject({ kind: "Committed" });
  const saved = journal.captureRootCheckpoint();
  const oldKit = await installSiteProviders(packs);
  await expect(
    restoreSite(WorldJournal.recover(root, structuredClone(saved)), undefined, oldKit),
  ).rejects.toThrow("Unsupported site edition");
  const absent = await altered(saved, ({ siteSource, ...rest }) => {
    assert(siteSource);
    return rest;
  });
  await expect(restoreSite(WorldJournal.recover(root, absent), undefined, kit)).rejects.toThrow();
  const moved = await altered(saved, (record) => {
    // The two enclosed rooms have the same floor plan. A physically feasible
    // exchange cannot replace either exact original owner/storey binding.
    const lower = record.plan.placed.find((item) => item.id === "ground"),
      upper = record.plan.placed.find((item) => item.id === "upper");
    assert(lower && upper);
    const swapped = (p: SiteItem) =>
      p.socket
        ? { ...p, socket: { ...p.socket, name: p.id === lower.id ? "2.left.1" : "1.left.1" } }
        : p;
    const request = { ...record.request, items: record.request.items.map(swapped) };
    const { cellSize, seed } = request;
    const small = stockExtents(lower, cellSize, seed, undefined, kit.stock);
    const tall = stockExtents(upper, cellSize, seed, undefined, kit.stock);
    assert(small && tall);
    const plan = {
      ...record.plan,
      placed: record.plan.placed.map((p) => {
        if (p === lower) return { ...p, ...swapped(p), y: upper.y + tall.min[1] - small.min[1] };
        if (p === upper) return { ...p, ...swapped(p), y: lower.y + small.min[1] - tall.min[1] };
        return p;
      }),
    };
    expect(verifySite(request, plan, kit.stock)).toBe(true);
    return { ...record, request, plan };
  });
  await expect(restoreSite(WorldJournal.recover(root, moved), undefined, kit)).rejects.toThrow(
    "RejectedAssignment",
  );
  expect(journal.captureRootCheckpoint()).toEqual(saved);
}, 12000);
