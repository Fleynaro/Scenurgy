import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { author, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  parcelCells,
  sitePose,
  type SitePoint,
  siteRangeBehavior,
  siteStockRegistry,
  stockExtents,
  verifySite,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import levels, { legacyRoomsV1 } from "@scenurgy/levels-pack/site-stock";
import furniture from "@scenurgy/furniture-pack/site-stock";
import props from "@scenurgy/indoor-props-pack/site-stock";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const suppliers = [levels, furniture, props];

/** @param floors - Hard number of usable floor elevations.
 * @param standard - Use the same installed Standard catalog as ordinary Composer.
 * @returns One ordinary publication attempt. The architecture knows no
 * article names and the dependents know nothing about the floor supplier. */
async function publish(floors: number, standard = false) {
  const kit = standard ? await bundledSite() : await installSiteProviders(suppliers);
  const root = {
    world: parseDurableId("test:inside", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(387),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const raw = siteDraft(root, {
    size: 22,
    cellSize: 3,
    style: { richness: 0.63, hue: 9, period: 0.61 },
    samples: [],
    vegetation: 0,
    relief: 0,
    rivers: 0,
    lakes: 0,
    links: [{ kind: "connect", from: "venue", to: "supply", distance: 1 }],
    items: [
      { id: "venue", form: "rooms:Interior", floors },
      { id: "desk", form: "furnish:WritingDesk" },
      { id: "seat", form: "furnish:SpindleChair" },
      { id: "case", form: "props:TravelChest" },
      { id: "supply", form: "well" },
    ],
  });
  const command = {
    ...raw,
    constraints: [
      ...raw.constraints,
      author.require("use", "site:servedBy", author.ref("venue"), author.ref("desk")),
      author.require("mate", "site:servedBy", author.ref("desk"), author.ref("seat")),
      author.require("inside", "site:servedBy", author.ref("venue"), author.ref("case")),
    ],
  };
  const signal = new AbortController().signal;
  const result = standard
    ? await (await installedWorldGeneration()).handle(journal, command, signal)
    : await (
        await siteGeneration(journal, undefined, { installation: kit })
      ).handle(command, signal);
  return { journal, root, result };
}

it("uses Levels, Furniture and Indoor Props in the installed Standard World", async () => {
  const { journal, root, result } = await publish(2, true);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { plan } = await restoreSite(cold, undefined, kit);
  expect(plan.placed.find(({ id }) => id === "venue")).toMatchObject({
    form: "rooms:Wing",
    floors: 2,
  });
  for (const owner of ["desk", "seat", "case"])
    expect(plan.placed.find(({ id }) => id === owner)?.bay?.owner).toBe("venue");
}, 30000);

it("assigns real Levels and independent furnishings, verifies both emitted tiers after cold recovery", async () => {
  const { journal, root, result } = await publish(2);
  expect(result.kind).toBe("Committed");
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const kit = await installSiteProviders([...suppliers].reverse());
  const triangles: number[] = [];
  for (const detail of ["near", "far"] as const) {
    const signal = new AbortController().signal;
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: 8 * 1024 * 1024,
      signal,
    });
    const find = (id: string) => {
      const p = plan.placed.find((x) => x.id === id);
      if (!p) throw Error("Missing " + id);
      return p;
    };
    const hall = find("venue");
    expect(hall).toMatchObject({ form: "rooms:Wing", floors: 2 });
    expect(plan.tiles.some((tile) => tile.road)).toBe(true);
    const desk = sitePose(find("desk"), plan.cellSize),
      seat = sitePose(find("seat"), plan.cellSize);
    expect(Math.hypot(desk.x - seat.x, desk.z - seat.z)).toBeCloseTo(0.94);
    expect((desk.turn + 2) % 4).toBe(seat.turn);
    for (const id of ["case", "desk", "seat"]) {
      expect(find(id).bay?.owner).toBe(hall.id);
      expect(find(id).y - hall.y).toBeCloseTo(0.09);
    }

    // A historical early return on nested stock silently skipped every
    // readback receipt for these three occupants. Only a complete terminal
    // join can issue their sealed physical/optical policies.
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("Missing terminal stock readback");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    triangles.push(mesh.batches.reduce((n, b) => n + b.indices.length / 3, 0));
    const parts = mesh.batches.flatMap((batch) =>
      batch.parts.map((range) => ({
        ...range,
        ...siteRangeBehavior(batch, range),
      })),
    );
    for (const [owner, part] of [
      ["desk", "top.surface"],
      ["seat", "seat.saddle"],
      ["case", "coffer"],
      ["venue", "link.entry.approach"],
    ]) {
      expect(parts.find((p) => p.owner === owner && p.part === part)).toMatchObject({
        solid: true,
        opaque: true,
      });
    }
    const panes = parts.filter(
      (p) => p.owner === "venue" && p.part.startsWith("cell.") && p.part.endsWith(".glass"),
    );
    expect(panes.length).toBeGreaterThan(0);
    expect(panes.every((p) => p.solid && !p.opaque)).toBe(true);
    const exteriors = parts.filter((p) => p.owner === "venue" && p.part.startsWith("outer."));
    // Outside faces share the actual aperture and optical class, but must
    // not double collision triangles or create an overlapping walk plane.
    expect(exteriors.some((p) => p.part === "outer.cell.core.ceiling.wall")).toBe(true);
    expect(exteriors.every((p) => !p.solid && !p.part.endsWith(".deck"))).toBe(true);
    const glass = exteriors.filter(
      (p) => p.part.startsWith("outer.cell.") && p.part.endsWith(".glass"),
    );
    expect(glass.every((p) => !p.opaque)).toBe(true);
    expect(glass.reduce((n, p) => n + p.faceCount, 0)).toBe(
      panes.reduce((n, p) => n + p.faceCount, 0),
    );
    const steps = parts.filter((p) => p.owner === "venue" && p.part.endsWith(".tread.deck"));
    expect(steps.length).toBeGreaterThan(30);
    expect(steps.every((p) => p.solid)).toBe(true);

    if (detail === "far") continue;
    // Two services share identical floor evidence, but must still be allowed
    // independently. Changing even one clearance reopens the measurement.
    let builds = 0;
    const intercept = (bad: boolean) =>
      kit.stock.rows.map((r) =>
        r.form !== "rooms:Wing"
          ? r
          : {
              ...r,
              build: (...args: Parameters<typeof r.build>) => {
                const [frame] = args;
                builds++;
                r.build(...args);
                if (bad && !frame.fine)
                  frame.face(
                    "intrusion",
                    "metal",
                    0x473520,
                    [-1, 0, 5],
                    [1, 0, 5],
                    [1, 2.2, 5],
                    [-1, 2.2, 5],
                  );
              },
            },
      );
    const policy = kit.stock.policy;
    expect(verifySite(request, plan, siteStockRegistry(intercept(false), [], policy))).toBe(true);
    expect(builds).toBe(4); // two tiers of one host floor plus its independent stock survey
    builds = 0;
    const resize = (margin: number) =>
      siteStockRegistry(intercept(false), [], {
        ...policy,
        contacts: policy.contacts.map((c) =>
          c.dependency === "site:Storage" && c.interior
            ? { ...c, interior: { ...c.interior, margin } }
            : c,
        ),
      });
    expect(verifySite(request, plan, resize(0.49))).toBe(true);
    expect(builds).toBe(6);
    expect(verifySite(request, plan, resize(10))).toBe(false);
    // This partition is *outside* the rectangle used to place the furniture.
    // The strips must catch it independently of the interior overlap test.
    expect(verifySite(request, plan, siteStockRegistry(intercept(true), [], policy))).toBe(false);
  }
  expect(triangles[0]).toBeGreaterThan(triangles[1] ?? Infinity);
}, 30000);

it("cannot trade away a pinned third floor or publish its contents alone", async () => {
  const { journal, result } = await publish(3);
  expect(result.kind).toBe("Unresolved");
  expect(journal.head().revision).toBe(0);
});

it("admits every linked article at both tiers across independent style, pitch and seed extremes", async () => {
  const { stock } = await installSiteProviders(suppliers);
  for (const r of suppliers.flatMap((pack) => pack.recipes)) {
    const id = (name: string) => parseLocalId(name, "");
    // Exercise every recipe with its required input; never invent a
    // no-graph fallback just so an independent inventory sweep can run.
    const topology = r.graphOperation
      ? {
          operation: r.graphOperation,
          graph: {
            kind: "graph" as const,
            directed: true,
            nodes: ["a", "b", "c", "d", "e"].map(id),
            edges: [
              { id: id("one"), from: id("a"), to: id("b") },
              { id: id("three"), from: id("b"), to: id("d") },
              { id: id("two"), from: id("a"), to: id("c") },
              { id: id("z"), from: id("b"), to: id("e") },
            ],
          },
        }
      : undefined;
    for (const [seed, pitch, period, richness] of [
      [913, 1, 1, 0],
      [36113, 1.3, 0, 1],
      [301, 4, 0.42, 0.36],
      [90, 10, 1, 1],
    ] as const) {
      const counts = { near: 0, far: 0 };
      const result = stockExtents(
        {
          id: "probe",
          ...(topology && { topology }),
          form: r.form,
          entrance: r.entrance,
          floors: period === 1 ? r.maxFloors : 1,
          support: "land",
          style: { period, richness, hue: seed % 360 },
          ...parcelCells(r, pitch),
        },
        pitch,
        seed,
        undefined,
        stock,
        (_part, points, lod) => {
          counts[lod] += points.length - 2;
        },
      );
      expect(result, r.form).toBeDefined();
      expect(counts.far).toBeGreaterThan(0);
      expect(counts.near).toBeGreaterThanOrEqual(counts.far);
    }
  }
}, 15000);
type Face = readonly [SitePoint, SitePoint, SitePoint];
const winding = ([a, b, c]: Face) => (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);

/** @param face - Real triangle on one bank of a stair bay.
 * @param y - Elevation. @param z - Local station.
 * @returns Transverse intercept on that triangle. AABB depth alone would
 * miss a flat diagonal plank crossing a bulging shoulder between rings. */
function across(face: Face, y: number, z: number) {
  const [a, b, c] = face,
    den = winding(face);
  if (!den) return;
  const u = ((y - a[1]) * (c[2] - a[2]) - (z - a[2]) * (c[1] - a[1])) / den;
  const v = ((b[1] - a[1]) * (z - a[2]) - (b[2] - a[2]) * (y - a[1])) / den;
  if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) return;
  return a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]);
}

/** @param pack - Installed pin, not a requested style.
 * @returns Independent mesh evidence from both LODs of a rising adapter.
 * A single masonry course spans sill through crown on unglazed sections;
 * a much shorter painted dado remains on the distant representation. */
async function probeLining(pack: typeof levels) {
  const { stock, metadata } = await installSiteProviders([pack]);
  const r = pack.recipes.find((r) => r.form === "rooms:Wing");
  if (!r) throw Error("Missing wing");
  const banks = new Map<string, { wall: Face[]; facing: Face[] }>();
  const digest = createHash("sha256");
  const measured = stockExtents(
    {
      id: "venue",
      form: r.form,
      entrance: true,
      floors: 2,
      support: "land",
      style: { period: 0.61, richness: 0.63, hue: 9 },
      ...parcelCells(r, 3),
    },
    3,
    387,
    undefined,
    stock,
    (...args) => {
      digest.update(JSON.stringify(args));
      const [part, [a, b, c], detail, , , , solid] = args;
      const segment = /^link\.rear\.bay\.\d+\.(left|right)\./u.exec(part)?.[0];
      if (!segment || !a || !b || !c) return;
      const key = detail + segment;
      const bank = banks.get(key) ?? { wall: [], facing: [] };
      if (solid) bank.wall.push([a, b, c]);
      else if (part.includes(".block.") || part.endsWith(".dado.wainscot"))
        bank.facing.push([a, b, c]);
      banks.set(key, bank);
    },
  );
  expect(measured).toBeDefined();
  let reversals = 0,
    drift = 0;
  const counts = { near: 0, far: 0 };
  for (const [key, bank] of banks)
    for (const face of bank.facing) {
      const centre = (axis: 0 | 1 | 2) => (face[0][axis] + face[1][axis] + face[2][axis]) / 3;
      const x = centre(0),
        y = centre(1),
        z = centre(2);
      if (winding(face) * x >= 0) reversals++;
      const hits = bank.wall.map((w) => across(w, y, z)).filter((n) => n !== undefined);
      if (!hits.length) throw Error("Missing support on " + key);
      drift = Math.max(drift, Math.min(...hits.map((wall) => Math.abs(x - wall))));
      counts[key.startsWith("near") ? "near" : "far"]++;
    }
  return { counts, reversals, drift, lock: metadata.lock, digest: digest.digest("hex") };
}

it("wraps trim around both banks of the measured stair without rewriting old room pins", async () => {
  const before = await probeLining(legacyRoomsV1),
    after = await probeLining(levels);
  expect(before.digest).toBe("2d4ed4619877317b940bd39befa19893431b7e5853c9056584841c1dbe2d2563");
  expect(before.lock).not.toEqual(after.lock);
  expect(before.drift).toBeGreaterThan(0.3);
  expect(before.reversals).toBeGreaterThan(0);
  expect(after.reversals).toBe(0);
  expect(after.counts.far).toBeGreaterThan(0);
  expect(after.counts.near).toBeGreaterThan(after.counts.far);
  // Facing at this palette is < 5 cm proud including grout and trim.
  expect(after.drift).toBeLessThan(0.05);
});
