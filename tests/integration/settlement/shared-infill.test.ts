import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  stockExtents,
  parcelCells,
  type SiteGeometry,
  type SiteItem,
} from "@scenurgy/settlement-pack";
import type { SiteSharedFitOut } from "@scenurgy/settlement-pack/fit-out";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { fitApartments } from "@scenurgy/buildings-pack/shared-fit-out";
import { fitStoreys } from "@scenurgy/buildings-pack/stack-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { commonAccess } from "@scenurgy/levels-pack/shared-fit-out";
import { apartmentWalk as stations } from "./apartment-walk";
import { walkFittedPath } from "./gallery-walk";

const signal = new AbortController().signal;
const install = (part = commonAccess) =>
  installSiteProviders([fitApartments(partitions, vertical, part)]);
async function publish(
  floors: number,
  guest = commonAccess,
  richness = 0.34,
  period = 0.81,
  seed = 90403,
) {
  const kit = await install(guest);
  const root = {
    world: parseDurableId("test:common", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 25,
    cellSize: 2.8,
    style: { period, richness, hue: 120 },
    relief: 0.12,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      {
        id: "wing",
        form: "built:MultiFamily",
        uses: ["built:use.SharedAccess"],
        floors,
        pin: [10, 12],
      },
      { id: "well", form: "well", pin: [20, 12] },
    ],
    links: [{ from: "wing", to: "well", kind: "connect", distance: 1 }],
  });
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  const result = await runner.handle(canonicalJson(draft), signal);
  return { journal, root, result };
}

it("walks from the public approach up a retained native slab opening to private rooms on both banks after cold restore", async () => {
  for (const [floors, richness, period, seed, count] of [
    [3, 0.34, 0.81, 90403, 4],
    [2, 0.87, 0.13, 411, 2],
  ] as const) {
    const { root, journal, result } = await publish(floors, commonAccess, richness, period, seed);
    expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const kit = await install();
    let expected: ReturnType<typeof stations> | undefined;
    for (const detail of ["near", "far"] as const) {
      const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        signal,
        maxBytes: 8 * 1024 * 1024,
      });
      const host = plan.placed.find((p) => p.id === "wing");
      if (!host) throw Error("No shared wing");
      expect(host).toMatchObject({ form: "built:CommonApartments", floors });
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const proof = readback?.open(request, plan, root.catalog, detail, signal);
      if (!proof) throw Error("No authenticated stock");
      proof.accept(0, mesh);
      expect(proof.finish(mesh)).toBeGreaterThan(0);
      const route = stations(plan, mesh, host, count);
      if (detail === "near") {
        expected = route;
        expect(await walkFittedPath(plan, mesh, host, route)).toBeGreaterThan(350 * (floors - 1));
      } else expect(route).toEqual(expected);
    }
  }
}, 30000);

it("rejects an oversized shaft, a distant-only obstruction of one private cell and a false fifth landing atomically", async () => {
  const attempted = new Set<string>();
  const blocker: SiteSharedFitOut = {
    ...commonAccess,
    provider: "spec:duct",
    build(frame, h, cut, style, seed) {
      commonAccess.build(frame, h, cut, style, seed);
      if (frame.fine) return;
      const y = h.storeys[2]?.[0];
      if (y === undefined) throw Error("No top floor");
      const x = h.banks[0],
        z = ((h.stations[0] ?? h.halfDepth) - h.halfDepth) / 2;
      // A small opaque sheet just INSIDE a private cell. All external
      // and common landings still work. Traversing only the ramp is not proof.
      frame.face(
        "unreportedPlate",
        "metal",
        0x868686,
        [x - 0.55, y + 0.15, z - 0.4],
        [x - 0.55, y + 1.6, z - 0.4],
        [x - 0.55, y + 1.6, z + 0.4],
        [x - 0.55, y + 0.15, z + 0.4],
      );
      attempted.add("room");
    },
  };
  const widening: SiteSharedFitOut = {
    ...commonAccess,
    provider: "spec:wider",
    reserve(h) {
      const [a, b, c, d] = commonAccess.reserve(h);
      attempted.add("width");
      return [a - 0.04, b, c, d];
    },
  };
  const closed: SiteSharedFitOut = {
    ...commonAccess,
    provider: "spec:blocked",
    build(frame, h, cut, style, seed) {
      commonAccess.build(frame, h, cut, style, seed);
      const y = h.storeys[1]?.[0];
      if (y === undefined) throw Error("No upper storey");
      const [a, b, c, d] = cut;
      // Reinstate the formerly closed upper slab but keep all the true
      // edges of the new opening. AABB/landing tests still agree.
      frame.face("unperforated", "stone", 0xaeaeae, [a, y, c], [a, y, d], [b, y, d], [b, y, c]);
      attempted.add("closed");
    },
  };
  for (const bad of [blocker, widening, closed, commonAccess]) {
    const { result, journal } = await publish(bad === commonAccess ? 5 : 3, bad);
    expect(result.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
  expect(attempted).toEqual(new Set(["room", "width", "closed"]));
});

it("distinguishes a duplicate triangle and a damaged folded leaf from a genuine perforated native shell", async () => {
  const records: SiteGeometry[] = [];
  const guest: SiteSharedFitOut = {
    ...commonAccess,
    provider: "spec:review",
    verify(h, cut, mesh) {
      if (records.length < 2) records.push(structuredClone(mesh));
      expect(() => commonAccess.verify(h, [cut[0], cut[1], cut[2], cut[3] - 0.1], mesh)).toThrow();
      return commonAccess.verify(h, cut, mesh);
    },
  };
  const kit = await install(guest);
  const row = kit.stock.form("built:CommonApartments");
  if (!row?.verify) throw Error("No apartment receiver");
  const pitch = 2.45;
  const item: SiteItem = {
    id: "block",
    form: row.form,
    floors: 4,
    entrance: true,
    support: "land",
    style: { period: 0.51, richness: 0.36, hue: 71 },
    ...parcelCells(row, pitch),
  };
  expect(stockExtents(item, pitch, 651, undefined, kit.stock)).toBeDefined();
  expect(records.map((p) => p.detail)).toEqual(["near", "far"]);
  for (const mesh of records.slice()) {
    expect(row.verify(item, mesh)).toBe(true);
    for (const part of [
      "w0.f2.slab.floor",
      "w0.f2.slab.trim",
      "w0.f0.e0.entry.left.panel",
      "common.f1.b0u1.divider.wall",
    ]) {
      // Reuse a triangle without changing the range, slot, label,
      // aggregate shell bounds, or transfer size of this owner.
      const broken = structuredClone(mesh);
      let changed = false;
      for (const batch of broken.batches) {
        const run = batch.parts.find((p) => p.part.startsWith(part));
        if (!run) continue;
        const j = run.firstFace * 3;
        batch.indices.copyWithin(j, j + 3, j + 6);
        changed = true;
        break;
      }
      expect(changed, part).toBe(true);
      expect(row.verify(item, broken), part).toBe(false);
    }
  }
}, 15000);

it("keeps earlier pins isolated; an empty-shell supplier has no authority to cut solid apartment floors", async () => {
  expect(() =>
    fitApartments(partitions, vertical, vertical as unknown as SiteSharedFitOut),
  ).toThrow();
  const old = await installSiteProviders([fitStoreys(partitions, vertical)]);
  expect(old.stock.form("built:CommonApartments")).toBeUndefined();
  const { root, journal, result } = await publish(2);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const changed = await install({ ...commonAccess, version: "1.0.1" });
  await expect(restoreSite(cold, undefined, old)).rejects.toThrow();
  await expect(restoreSite(cold, undefined, changed)).rejects.toThrow();
  const earlier = fitStoreys(partitions, vertical).recipes.find(
    (r) => r.type === "built:Apartments",
  );
  expect(earlier).toBeDefined();
  expect(
    fitApartments(partitions, vertical, commonAccess).recipes.find(
      (r) => r.type === "built:Apartments",
    ),
  ).toBe(earlier);
});
