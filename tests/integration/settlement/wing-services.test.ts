import { expect, it } from "vitest";
import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  parcelCells,
  sitePose,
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
import levels from "@scenurgy/levels-pack/site-stock";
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
