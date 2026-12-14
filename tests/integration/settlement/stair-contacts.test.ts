import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  siteFlights,
  siteRangeBehavior,
  type SiteGeometry,
  type SitePlan,
  type SitePlacement,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteOrientationPack,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteStackFitOut } from "@scenurgy/settlement-pack/fit-out";
import { fitStoreys } from "@scenurgy/buildings-pack/stack-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { stepped, vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { walkSteps } from "./walk-steps";

const signal = new AbortController().signal;
const install = (guest = stepped()) =>
  installSiteProviders([siteOrientationPack, fitStoreys(partitions, guest)]);

async function create(guest = stepped(), east = true, floors = 2) {
  const kit = await install(guest);
  const root = {
    world: parseDurableId("test:stairs", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(east ? 66402 : 50617),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 25,
    cellSize: 2.6,
    style: { period: east ? 0.24 : 0.91, richness: east ? 0.15 : 0.92, hue: 156 },
    relief: 0.13,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      {
        id: "host",
        form: "built:Housing",
        uses: ["built:use.Habitable"],
        floors,
        pin: [12, 12],
        facing: east ? "east" : "south",
      },
      { id: "tap", form: "well", pin: east ? [21, 12] : [12, 21] },
    ],
    links: [{ from: "host", to: "tap", kind: "connect", distance: 1 }],
  });
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  const result = await runner.handle(canonicalJson(draft), signal);
  return { journal, root, result };
}

/** Actual landing centres, never a cached route or an inferred story height. */
function centre(mesh: SiteGeometry, key: string): Vec3 {
  let x = Infinity,
    X = -Infinity,
    y = Infinity,
    z = Infinity,
    Z = -Infinity;
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      if (run.owner !== "host" || run.part !== key) continue;
      expect(siteRangeBehavior(batch, run)).toMatchObject({ opaque: true, solid: true });
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i++) {
        const j = batch.indices[i];
        if (j === undefined) throw Error("No landing vertex");
        const a = Number(batch.positions[j * 3]),
          b = Number(batch.positions[j * 3 + 1]),
          c = Number(batch.positions[j * 3 + 2]);
        x = Math.min(x, a);
        X = Math.max(X, a);
        z = Math.min(z, c);
        Z = Math.max(Z, c);
        y = Math.min(y, b);
      }
    }
  if (!Number.isFinite(x + X + y + z + Z)) throw Error("No landing: " + key);
  return [(x + X) / 2, y, (z + Z) / 2];
}

async function walk(plan: SitePlan, mesh: SiteGeometry, host: SitePlacement, n: number) {
  const order = ["cell.front.floor.deck"];
  for (let i = 0; i < host.floors - 1; i++) {
    const next = String(i + 1);
    order.push(
      "stride." + String(i) + ".origin",
      "stride." + String(i) + ".tread." + String(n),
      "cell.f" + next + ".rear.floor.deck",
      "cell.f" + next + ".core.floor.deck",
      "cell.f" + next + ".front.floor.deck",
    );
  }
  const path = order.map((k) => centre(mesh, k));
  return walkSteps(plan, mesh, host, path, n);
}

it("climbs and descends each physical tread from the street under the unmodified resident controller", async () => {
  for (const [count, east, floors] of [
    [18, true, 2],
    [20, false, 3],
  ] as const) {
    const guest = stepped(count),
      { journal, result, root } = await create(guest, east, floors);
    expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const kit = await install(guest);
    await expect(restoreSite(cold, undefined, await install(vertical))).rejects.toThrow();
    for (const detail of ["near", "far"] as const) {
      const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
        detail,
        signal,
        maxBytes: 8 * 1024 * 1024,
      });
      const host = plan.placed.find((i) => i.id === "host");
      if (!host) throw Error("No actual host");
      expect(host.turn).toBe(east ? 1 : 0);
      const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
      const proof = readback?.open(request, plan, root.catalog, detail, signal);
      if (!proof) throw Error("Missing optical membership");
      expect(siteFlights(mesh, plan)).toBeUndefined();
      proof.accept(0, mesh);
      expect(proof.finish(mesh)).toBeGreaterThan(0);
      const links = siteFlights(mesh, plan);
      expect(links?.flights).toHaveLength(floors - 1);
      for (const flight of links?.flights ?? [])
        expect(flight).toMatchObject({
          owner: "host",
          axis: east ? "x" : "z",
          direction: -1,
          count,
        });
      expect(
        mesh.batches
          .flatMap((b) => b.parts)
          .some((s) => /^link\.rise\d+\.bay\.\d+\.floor\.deck$/u.test(s.part)),
      ).toBe(false);
      if (detail === "near") expect(await walk(plan, mesh, host, count)).toBeGreaterThan(250);
      expect(siteFlights(structuredClone(mesh), plan)).toBeUndefined();
      expect(() => siteFlights(mesh, { ...plan })).toThrow(/Wrong flight frame/u);
      // Mutating a single transferred vertex must invalidate membership,
      // even though every owner, part name and face count still matches.
      const batch = mesh.batches.find((b) => b.parts.some((p) => p.part === "stride.0.tread.3"));
      const run = batch?.parts.find((p) => p.part === "stride.0.tread.3");
      const v = run && batch?.indices[run.firstFace * 3];
      if (!batch || !run || v === undefined) throw Error("No real step");
      const corners = batch.indices.slice(run.firstFace * 3, (run.firstFace + run.faceCount) * 3);
      expect(new Set(Array.from(corners, (k) => batch.colors[4 * k])).size).toBe(2);
      batch.positions[v * 3 + 1] = Number(batch.positions[v * 3 + 1]) + 0.018;
      expect(() => siteFlights(mesh, plan)).toThrow(/Displaced stair contact/u);
    }
  }
}, 30000);

it("rejects a low obstruction, a hidden slope, a reversed riser or a missing contact even only at far detail", async () => {
  const good = stepped(18);
  for (const failure of ["duct", "ramp", "backward", "ghost"] as const) {
    let witnessed = false;
    const faulty: SiteStackFitOut = {
      ...good,
      provider: "spec:" + failure,
      build(frame, h, style, seed) {
        if (frame.fine) {
          good.build(frame, h, style, seed);
          return;
        }
        if (failure === "ghost" || failure === "backward") {
          const forward = frame.mesh.face.bind(frame.mesh);
          const wrapped: typeof forward = (...args) => {
            if (args[1] === "stride.0.riser.4") {
              if (failure === "ghost") args[9] = false;
              else args[4] = [...args[4]].reverse();
              witnessed = true;
            }
            forward(...args);
          };
          frame.mesh.face = wrapped;
          try {
            good.build(frame, h, style, seed);
          } finally {
            frame.mesh.face = forward;
          }
          return;
        }
        good.build(frame, h, style, seed);
        const a = h.storeys[0]?.[0],
          b = h.storeys[1]?.[0];
        if (a === undefined || b === undefined) throw Error("No floor pair");
        const y = (a + b) / 2 + (failure === "duct" ? 1.55 : 0),
          delta = failure === "ramp" ? 0.04 : 0;
        for (const [x, X] of h.wells) {
          frame.face(
            "overrun",
            "metal",
            0x777777,
            [x, y + delta, -0.08],
            [X, y + delta, -0.08],
            [X, y - delta, 0.08],
            [x, y - delta, 0.08],
          );
          witnessed = true;
        }
      },
    };
    const broken = await create(faulty);
    expect(witnessed, failure).toBe(true);
    expect(broken.result.kind, failure).toBe("Unresolved");
    expect(broken.journal.head().revision).toBe(0);
  }
}, 30000);

it("pins a different riser count even at the same storey count, and refuses more than 64 steps", async () => {
  expect(() => stepped(16)).toThrow();
  const a = await install(stepped(18)),
    b = await install(stepped(20));
  expect(a.metadata.lock).not.toEqual(b.metadata.lock);
  const over = await create(stepped(24), false, 4);
  expect(over.result.kind).toBe("Unresolved");
  expect(over.journal.head().revision).toBe(0);
});
