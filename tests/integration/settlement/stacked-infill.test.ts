import { expect, it } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  sitePose,
  siteRangeBehavior,
  sitePathLiftM,
  stockExtents,
  parcelCells,
  type SiteGeometry,
  type SitePlan,
  type SitePlacement,
  type SiteItem,
} from "@scenurgy/settlement-pack";
import type { SiteStackFitOut, SiteOpenStack } from "@scenurgy/settlement-pack/fit-out";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { fitStoreys } from "@scenurgy/buildings-pack/stack-fit-out";
import { fitDwelling } from "@scenurgy/buildings-pack/fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";

const signal = new AbortController().signal;
async function publish(
  floors: number,
  guest = vertical,
  period = 0.14,
  richness = 0.36,
  seed = 31224,
  pitch = 2.6,
) {
  const kit = await installSiteProviders([fitStoreys(partitions, guest), furniture]);
  const root = {
    world: parseDurableId("test:storeys", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 23,
    cellSize: pitch,
    style: { period, richness, hue: 216 },
    relief: 0.12,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      { id: "host", form: "built:Housing", uses: ["built:use.Habitable"], floors, pin: [8, 12] },
      { id: "study", form: "furnish:WritingDesk" },
      { id: "water", form: "well", pin: [19, 8] },
    ],
    links: [{ from: "host", to: "water", kind: "connect", distance: 1 }],
  });
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      author.require("fitted", "site:servedBy", author.ref("host"), author.ref("study")),
    ],
  };
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  const result = await runner.handle(canonicalJson(command), signal);
  return { journal, root, result };
}

function stations(mesh: SiteGeometry, host: SitePlacement) {
  const centre = (key: string): { key: string; point: Vec3 } => {
    const slot = "cell." + key + ".floor.deck";
    let x = Infinity,
      y = Infinity,
      z = Infinity,
      X = -Infinity,
      Z = -Infinity;
    for (const batch of mesh.batches)
      for (const run of batch.parts) {
        if (run.owner !== host.id || run.part !== slot) continue;
        expect(siteRangeBehavior(batch, run)).toMatchObject({ opaque: true, solid: true });
        for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
          const v = batch.indices[i];
          if (v === undefined) throw Error("Missing landing index");
          const a = batch.positions[3 * v],
            b = batch.positions[3 * v + 1],
            c = batch.positions[3 * v + 2];
          if (a === undefined || b === undefined || c === undefined)
            throw Error("Incomplete landing");
          x = Math.min(x, a);
          X = Math.max(X, a);
          z = Math.min(z, c);
          Z = Math.max(Z, c);
          y = Math.min(y, b);
        }
      }
    if (!Number.isFinite(x + X + y + z + Z)) throw Error("Absent " + slot);
    return { key: slot, point: [(x + X) / 2, y, (z + Z) / 2] };
  };
  const route = [centre("front")];
  for (let i = 0; i < host.floors - 1; i++) {
    const next = String(i + 1),
      prefix = "f" + next + ".";
    route.push(
      centre("out" + String(i)),
      centre("in" + next),
      centre(prefix + "rear"),
      centre(prefix + "core"),
      centre(prefix + "front"),
    );
  }
  return route;
}

async function walk(plan: SitePlan, mesh: SiteGeometry, host: SitePlacement) {
  const route = stations(mesh, host);
  return withGalleryGround(plan, mesh, (ground, surfaces) => {
    const origin = (plan.size * plan.cellSize) / 2,
      p = sitePose(host, plan.cellSize);
    const edge = ((host.depth + 1) * plan.cellSize) / 2,
      angle = (p.turn * Math.PI) / 2;
    const x = p.x - origin + Math.round(Math.sin(angle)) * edge,
      z = p.z - origin + Math.round(Math.cos(angle)) * edge;
    const start = ground.controller.reset(ground.current(), [x, host.y + 1.15, z]);
    if (start.kind !== "Placed") throw Error("No dry approach");
    let u = 0,
      v = 0,
      count = 0;
    for (const station of [
      ...route,
      ...route.slice(0, -1).reverse(),
      { key: "street", point: [x, host.y + sitePathLiftM, z] as Vec3 },
    ]) {
      const [X, Y, Z] = station.point;
      const du = Math.round((X - x) / siteWalker.stepMetres) - u,
        dv = Math.round((Z - z) / siteWalker.stepMetres) - v;
      if (!!du === !!dv) throw Error("No aligned path to " + station.key);
      for (let step = 0; step < Math.abs(du) + Math.abs(dv); step++) {
        ground.advance();
        const move = ground.controller.step(ground.current(), [Math.sign(du), Math.sign(dv)]);
        if (move.kind !== "Moved")
          throw Error(
            [
              station.key,
              step,
              JSON.stringify(move),
              JSON.stringify(ground.controller.snapshot()),
            ].join(" "),
          );
        count++;
      }
      u += du;
      v += dv;
      const end = ground.controller.snapshot();
      if (!end) throw Error("Player lost support");
      if (station.key === "street")
        expect(Math.hypot(end.centre[0] - x, end.centre[2] - z)).toBeLessThan(0.0001);
      else {
        expect(end.support).toBe("site:" + host.id);
        expect(
          Math.abs(end.centre[1] - siteWalker.height / 2 - siteWalker.skinMetres - Y),
        ).toBeLessThan(0.003);
        expect(surfaces.inspect(end.centre, [0, -1, 0], 1)).toMatchObject({
          owner: host.id,
          part: station.key,
        });
      }
    }
    return count;
  });
}

it("walks an actual dry threshold, each fitted native landing and the return after cold recovery", async () => {
  for (const [floors, period, richness, seed, step] of [
    [2, 0.14, 0.36, 31224, 2.6],
    [4, 0.94, 0.88, 88701, 3.25],
  ] as const) {
    const { journal, root, result } = await publish(floors, vertical, period, richness, seed, step);
    expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const kit = await installSiteProviders([furniture, fitStoreys(partitions, vertical)]);
    let expected: ReturnType<typeof stations> | undefined;
    for (const detail of ["near", "far"] as const) {
      const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        signal,
        maxBytes: 8 * 1024 * 1024,
      });
      const host = plan.placed.find((p) => p.id === "host"),
        desk = plan.placed.find((p) => p.id === "study");
      if (!host || !desk) throw Error("No fitted home");
      expect(host).toMatchObject({ form: "built:StackedHouse", floors });
      expect(desk.bay?.owner).toBe(host.id);
      expect(desk.y - host.y).toBeCloseTo(sitePathLiftM, 6);
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const proof = readback?.open(request, plan, root.catalog, detail, signal);
      if (!proof) throw Error("No cold survey delivery");
      proof.accept(0, mesh);
      expect(proof.finish(mesh)).toBeGreaterThan(0);
      const route = stations(mesh, host);
      if (detail === "near") {
        expected = route;
        expect(await walk(plan, mesh, host)).toBeGreaterThan(280 * (floors - 1));
      } else expect(route).toEqual(expected);
    }
  }
}, 30000);

it("rejects a far-only ceiling across the occupied incline and never downgrades a hard floor count", async () => {
  let obstructed = false;
  const faulty: SiteStackFitOut = {
    ...vertical,
    provider: "spec:blocked",
    build(frame, h, style, seed) {
      vertical.build(frame, h, style, seed);
      if (frame.fine) return;
      const from = h.storeys[1]?.[0],
        to = h.storeys[2]?.[0];
      if (from === undefined || to === undefined) throw Error("Missing upper pair");
      // A low duct above the middle of the second incline. It crosses no
      // threshold or landing and leaves all floor and jamb triangles intact.
      const level = (from + to) / 2 + 1.2;
      for (const [a, b] of h.wells) {
        frame.face(
          "overrun",
          "metal",
          0x878787,
          [a, level, -0.06],
          [b, level, -0.06],
          [b, level, 0.06],
          [a, level, 0.06],
        );
      }
      obstructed = true;
    },
  };
  const broken = await publish(3, faulty);
  expect(obstructed).toBe(true);
  expect(broken.result.kind).toBe("Unresolved");
  expect(broken.journal.head().revision).toBe(0);
  const tall = await publish(5);
  expect(tall.result.kind).toBe("Unresolved");
  expect(tall.journal.head().revision).toBe(0);
});

it("requires real indexed landings, a legal clear band and an explicit height schedule at each distance", async () => {
  const records: { shell: SiteOpenStack; mesh: SiteGeometry }[] = [];
  const observer: SiteStackFitOut = {
    ...vertical,
    provider: "spec:observer",
    verify(shell, mesh) {
      if (records.length < 2) records.push({ shell, mesh: structuredClone(mesh) });
      return vertical.verify(shell, mesh);
    },
  };
  const { stock } = await installSiteProviders([fitStoreys(partitions, observer)]);
  const row = stock.form("built:StackedHouse");
  if (!row?.verify) throw Error("Missing explicit stack");
  const pitch = 2.35;
  const item: SiteItem = {
    id: "tenement",
    form: row.form,
    support: "land",
    entrance: true,
    floors: 3,
    style: { period: 0.47, richness: 0.63, hue: 71 },
    ...parcelCells(row, pitch),
  };
  expect(stockExtents(item, pitch, 367, undefined, stock)).toBeDefined();
  expect(records.map((r) => r.mesh.detail)).toEqual(["near", "far"]);
  for (const { shell, mesh } of records.slice()) {
    expect(shell.storeys).toHaveLength(3);
    expect(() => vertical.verify({ ...shell, wells: [] }, mesh)).toThrow();
    expect(vertical.verify({ ...shell, wells: [[-0.4, 0.4]] }, mesh)).toBe(false);
    expect(() =>
      vertical.verify(
        {
          ...shell,
          storeys: shell.storeys.map(([y, clear], i) => [y, i === 1 ? 1.5 : clear] as const),
        },
        mesh,
      ),
    ).toThrow();
    // Displace only the upper landing. No declaration, envelope or count
    // changed, but the final real seam can no longer authorize the route.
    for (const batch of mesh.batches) {
      const changed = new Set<number>();
      for (const run of batch.parts) {
        if (run.part !== "cell.in2.floor.deck") continue;
        for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
          const index = batch.indices[i];
          if (index === undefined || changed.has(index)) continue;
          changed.add(index);
          const y = batch.positions[index * 3 + 1];
          if (y === undefined) throw Error("Missing landing vertex");
          batch.positions[index * 3 + 1] = y + 0.035;
        }
      }
    }
    expect(row.verify(item, mesh)).toBe(false);
  }
});

it("picks either free band without changing the old lock or accepting a stale elevation reader", async () => {
  const old = await installSiteProviders([fitDwelling(partitions), furniture]);
  const now = fitStoreys(partitions, vertical);
  expect(old.stock.form("built:StackedHouse")).toBeUndefined();
  const { journal, root, result } = await publish(3, vertical, 0.45, 0.5, 90403, 2.75);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, old)).rejects.toThrow();
  const changed = await installSiteProviders([
    fitStoreys(partitions, { ...vertical, version: "1.0.1" }),
    furniture,
  ]);
  await expect(restoreSite(cold, undefined, changed)).rejects.toThrow();
  const kit = await installSiteProviders([now, furniture]);
  expect(
    (await restoreSite(cold, undefined, kit)).plan.placed.find((p) => p.id === "host")?.floors,
  ).toBe(3);
  expect((await installSiteProviders([furniture, fitDwelling(partitions)])).metadata.lock).toBe(
    old.metadata.lock,
  );
  const row = kit.stock.form("built:StackedHouse");
  if (!row) throw Error("Missing vertical supplier");
  const signs = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const pitch = 1.8 + 0.3 * (i % 5);
    const item: SiteItem = {
      id: "sweep",
      form: row.form,
      support: "land",
      entrance: true,
      floors: 2 + (i % 3),
      style: { period: i % 2, richness: Math.floor(i / 2) % 2, hue: 29 * i },
      ...parcelCells(row, pitch),
    };
    const sides: number[] = [];
    const bounds = stockExtents(
      item,
      pitch,
      531 + i * 147,
      undefined,
      kit.stock,
      (slot, points) => {
        if (slot === "cell.out0.floor.deck") {
          const point = points[0];
          if (!point) throw Error("No landing hub");
          sides.push(Math.sign(point[0]));
        }
      },
    );
    expect(bounds, JSON.stringify(item)).toBeDefined();
    expect(sides).toHaveLength(8);
    expect(new Set(sides).size).toBe(1);
    signs.add(sides[0] ?? 0);
  }
  expect([...signs].sort()).toEqual([-1, 1]);
}, 20000);
