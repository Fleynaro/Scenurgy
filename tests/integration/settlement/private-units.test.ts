import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  parcelCells,
  stockExtents,
  siteFlights,
  siteRangeBehavior,
  verifySite,
  type SiteItem,
  type SitePlacement,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteOrientationPack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { furnishApartments, fitApartments } from "@scenurgy/buildings-pack/shared-fit-out";
import { partitions } from "@scenurgy/levels-pack/fit-out";
import { vertical } from "@scenurgy/levels-pack/stack-fit-out";
import { commonAccess, privateCells, steppedCells } from "@scenurgy/levels-pack/shared-fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";
import { walkSteps } from "./walk-steps";
import { walkFittedPath } from "./gallery-walk";
import { apartmentWalk } from "./apartment-walk";
import { altered } from "./site-source";

const signal = new AbortController().signal;
const host = () => furnishApartments(partitions, vertical, privateCells);
const install = (provider = host()) =>
  installSiteProviders([provider, siteOrientationPack, furniture]);
interface Piece {
  id: string;
  unit: string;
  pin?: readonly [number, number];
  form?: `${string}:${string}`;
  detach?: boolean;
}

async function publish(pieces: readonly Piece[], provider = host(), richness = 0.34) {
  const kit = await install(provider);
  const root = {
    world: parseDurableId("test:unit", ""),
    timeline: parseDurableId("test:origin", ""),
    seed: parseWorldSeed(90403),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 25,
    cellSize: 2.8,
    style: { period: 0.81, richness, hue: 120 },
    relief: 0.12,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    items: [
      { id: "wing", form: "built:MultiFamily", floors: 3, pin: [10, 12], facing: "east" },
      { id: "well", form: "well", pin: [20, 12] },
      ...pieces.map(({ id, pin, form }) => ({
        id,
        form: form ?? ("furnish:LinenChest" as const),
        ...(pin && { pin }),
      })),
    ],
    links: [{ from: "wing", to: "well", kind: "connect", distance: 1 }],
  });
  const command = {
    ...draft,
    constraints: [
      ...draft.constraints,
      ...pieces.flatMap(({ id, unit, detach }) => [
        ...(!detach
          ? [author.require("service." + id, "site:servedBy", author.ref("wing"), author.ref(id))]
          : []),
        author.require("slot." + id, "built:inUnit", author.ref("wing"), author.ref(id), unit),
      ]),
    ],
  };
  const runner = await siteGeneration(journal, undefined, { installation: kit });
  return { journal, root, result: await runner.handle(canonicalJson(command), signal) };
}

it("walks round distinct native chests stacked in the same column of two private rooms after cold World recovery", async () => {
  const { journal, root, result } = await publish([
    { id: "lower", unit: "2.left.1" },
    { id: "upper", unit: "3.left.1" },
  ]);
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const save = structuredClone(journal.captureRootCheckpoint());
  const cold = WorldJournal.recover(root, save);
  const kit = await install();
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      signal,
      maxBytes: 8 * 1024 * 1024,
    });
    const owner = plan.placed.find((p) => p.id === "wing"),
      lower = plan.placed.find((p) => p.id === "lower"),
      upper = plan.placed.find((p) => p.id === "upper");
    if (!owner || !lower || !upper) throw Error("Missing hosted stock");
    for (const [piece, address] of [
      [lower, "2.left.1"],
      [upper, "3.left.1"],
    ] as const) {
      expect(piece).toMatchObject({
        form: "furnish:LinenChest",
        bay: { owner: "wing" },
        socket: { operation: "built:inUnit", owner: "wing", name: address },
      });
    }
    expect(owner).toMatchObject({ form: "built:CommonApartments", turn: 1 });
    expect(upper.at).toEqual(lower.at);
    expect(upper.y - lower.y).toBeGreaterThan(2.9);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("Missing authentic geometry");
    proof.accept(0, mesh);
    expect(proof.finish(mesh)).toBeGreaterThan(0);
    const route = apartmentWalk(plan, mesh, owner, 4);
    if (detail === "near") {
      expect(await walkFittedPath(plan, mesh, owner, route)).toBeGreaterThan(700);
      // A valid face in another room (or an arbitrary runtime offset)
      // cannot substitute for the original bearing.
      for (const change of [
        { y: lower.y },
        { y: upper.y + 0.02 },
        { at: [lower.at[0], 9] as const },
      ]) {
        const placed = plan.placed.map((p) => (p === upper ? { ...p, ...change } : p));
        expect(verifySite(request, { ...plan, placed }, kit.stock)).toBe(false);
      }
    }
  }
  // Alter both request and plan together. Each object still fits its
  // newly claimed room, but the original authenticated command disagrees.
  const swap = <T extends SiteItem>(p: T): T => {
    if (!p.socket) return p;
    return { ...p, socket: { ...p.socket, name: p.id === "lower" ? "3.left.1" : "2.left.1" } };
  };
  const bad = await altered(save, (record) => {
    const { plan, request } = record;
    const flip = (p: SitePlacement) => {
      const other = plan.placed.find((q) => q.id === (p.id === "lower" ? "upper" : "lower"));
      return p.socket && other ? { ...swap(p), y: other.y } : p;
    };
    const proposed = { ...plan, placed: plan.placed.map(flip) };
    const demands = { ...request, items: request.items.map(swap) };
    expect(verifySite(demands, proposed, kit.stock)).toBe(true);
    return { ...record, plan: proposed, request: demands };
  });
  await expect(restoreSite(WorldJournal.recover(root, bad), undefined, kit)).rejects.toThrow();
  await expect(
    restoreSite(cold, undefined, await install(fitApartments(partitions, vertical, commonAccess))),
  ).rejects.toThrow();
}, 30000);

it("seats a different upper bank independently; a blocked threshold, missing obligation or two conflicting pins never publish", async () => {
  const desk: Piece = { id: "archive", unit: "2.right.2", form: "furnish:Bookcase" };
  const good = await publish([desk]);
  expect(good.result, JSON.stringify(good.result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(
    good.root,
    structuredClone(good.journal.captureRootCheckpoint()),
  );
  const { plan } = await restoreSite(cold, undefined, await install());
  const bookcase = plan.placed.find((p) => p.id === desk.id);
  if (!bookcase) throw Error("No archive");
  expect(bookcase).toMatchObject({ form: desk.form, socket: { name: desk.unit } });
  expect(bookcase.at[0]).toBeGreaterThan(10);
  expect(bookcase.at[1]).toBeLessThan(12);
  const pinned = { ...desk, pin: bookcase.at };
  for (const pieces of [
    [pinned, { ...pinned, id: "other" }],
    [{ ...pinned, detach: true }],
    [{ ...desk, unit: "4.right.2" }],
    [{ ...pinned, unit: "2.left.2" }],
  ]) {
    const { journal, result } = await publish(pieces);
    expect(result.kind).not.toBe("Committed");
    expect(journal.head().revision).toBe(0);
  }
  // With two cells per floor the opening and reserve are at z=0.
  // This is inside the bank on a valid slab, but bisects the exit lane.
  const { journal, result } = await publish(
    [{ ...desk, pin: [10, 9], unit: "2.right.1" }],
    host(),
    0.8,
  );
  expect(result.kind).toBe("Unresolved");
  expect(journal.head().revision).toBe(0);
}, 30000);

it("distinguishes a far-only optical floor from missing contact evidence, keeping the previous stock geometry", async () => {
  for (const value of [false, undefined] as const) {
    const bundle = host();
    let tampered = 0;
    const provider: SiteProviderPack = {
      ...bundle,
      recipes: bundle.recipes.map((row) =>
        !row.socketOperation
          ? row
          : {
              ...row,
              version: row.version + (value === false ? ".ghost" : ".absent"),
              build(frame, ...rest) {
                const { mesh } = frame,
                  write = mesh.face.bind(mesh);
                if (!frame.fine && mesh.observeSlots)
                  mesh.face = function (...args) {
                    // Keep every triangle, material, slot and owner the same.
                    if (args[1] === "w0.f1.slab.floor") {
                      tampered++;
                      if (value === false) args[9] = false;
                      else args.length = 9;
                    }
                    write(...args);
                  };
                try {
                  row.build(frame, ...rest);
                } finally {
                  mesh.face = write;
                }
              },
            },
      ),
    };
    const { journal, result } = await publish([{ id: "archive", unit: "2.right.1" }], provider);
    expect(tampered).toBeGreaterThan(0);
    expect(result, JSON.stringify(result)).toMatchObject({
      kind: "Unresolved",
      reason: value === false ? "RejectedAssignment" : "IncompleteContext",
    });
    expect(journal.head().revision).toBe(0);
  }
}, 20000);

it("requires the exact local opening and keeps a failed reader distinct from a mismatched transom", async () => {
  for (const broken of [true, false]) {
    const provider = furnishApartments(partitions, vertical, {
      ...privateCells,
      version: broken ? "1.1.1" : "1.1.2",
      locate(h, address) {
        if (broken) throw Error("No donor reader");
        const grant = privateCells.locate(h, address);
        const wrong = privateCells.locate(h, "2.left.1");
        return (
          grant &&
          wrong && {
            ...grant,
            gate: { ...grant.gate, slot: wrong.gate.slot },
          }
        );
      },
    });
    const { journal, result } = await publish([{ id: "archive", unit: "2.right.1" }], provider);
    expect(result, JSON.stringify(result)).toMatchObject({
      kind: "Unresolved",
      reason: broken ? "IncompleteContext" : "RejectedAssignment",
    });
    expect(journal.head().revision).toBe(0);
  }
}, 20000);

it("retains furnished floorplates and visits both upper chests via actual discrete common stairs", async () => {
  const risers = 18;
  const provider = furnishApartments(partitions, vertical, steppedCells(risers));
  const { journal, root, result } = await publish(
    [
      { id: "lower", unit: "2.left.1" },
      // Also specify a director pin with clearance to walk round all
      // four sides. A plain storage constraint allows a back against a wall.
      { id: "upper", unit: "3.right.1", pin: [8, 9] },
    ],
    provider,
  );
  expect(result, JSON.stringify(result)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, await install())).rejects.toThrow();
  const kit = await install(provider);
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      signal,
      maxBytes: 8 * 1024 * 1024,
    });
    const host = plan.placed.find((p) => p.id === "wing");
    if (!host) throw Error("Missing apartment wing");
    expect(host).toMatchObject({ turn: 1, floors: 3, form: "built:CommonApartments" });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    if (!proof) throw Error("Missing signed delivery");
    proof.accept(0, mesh);
    proof.finish(mesh);
    const bindings = siteFlights(mesh, plan);
    expect(bindings?.flights).toHaveLength(2);
    const seats = new Map<string, number>();
    for (const batch of mesh.batches)
      for (const r of batch.parts) {
        if (r.owner !== host.id) continue;
        expect(r.part).not.toMatch(/^link\.rise\d+\.bay\.\d+\.floor\.deck$/u);
        if (!r.part.startsWith("stride.") || !r.part.endsWith(".floor")) continue;
        expect(siteRangeBehavior(batch, r)).toMatchObject({ opaque: true, solid: true });
        const body = bindings?.member(r);
        expect(body?.flight.owner).toBe(host.id);
        expect(body?.lower).toBe(r.part.endsWith(".origin.floor"));
        seats.set(r.part, (seats.get(r.part) ?? 0) + r.faceCount);
      }
    expect(Object.fromEntries(seats)).toEqual({
      "stride.0.origin.floor": 2,
      "stride.0.tread.18.floor": 2,
      "stride.1.origin.floor": 2,
      "stride.1.tread.18.floor": 2,
    });
    const y = bindings?.flights[0]?.first[1];
    if (y === undefined) throw Error("No approach");
    for (const [id, address, level] of [
      ["lower", "2.left.1", 1],
      ["upper", "3.right.1", 2],
    ] as const) {
      const item = plan.placed.find((p) => p.id === id);
      expect(item).toMatchObject({ form: "furnish:LinenChest", socket: { name: address } });
      const f = bindings?.flights[level - 1];
      if (!f) throw Error("No top bearing");
      expect(item?.y).toBeCloseTo(f.first[1] + f.rise * f.count, 5);
      if (!item) throw Error("No chest");
      const moved = plan.placed.map((p) => (p === item ? { ...item, y } : p));
      expect(verifySite(request, { ...plan, placed: moved }, kit.stock)).toBe(false);
    }
    const path = apartmentWalk(plan, mesh, host, 4).map((p) => p.point);
    if (detail === "near")
      expect(await walkSteps(plan, mesh, host, path, risers, ["lower", "upper"])).toBeGreaterThan(
        700,
      );
  }
}, 30000);

it("refuses an unbound plate, a duplicated ground tread or a far-only optical landing before late publication", async () => {
  const guest = steppedCells(20);
  const pieces = [{ id: "chest", unit: "2.left.1" }];
  for (const error of ["missing", "duplicate", "ghost"] as const) {
    const raw = furnishApartments(partitions, vertical, guest);
    let touched = 0;
    const offer: SiteProviderPack = {
      ...raw,
      recipes: raw.recipes.map((row) =>
        !row.stepPanelInsetM
          ? row
          : {
              ...row,
              version: row.version + "." + error,
              build(frame, ...args) {
                const mesh = frame.mesh,
                  write = mesh.face.bind(mesh);
                if (!frame.fine)
                  mesh.face = (...a) => {
                    if (error === "duplicate" && a[1] === "stride.0.tread.0") {
                      write(...a);
                      touched++;
                    } else if (error !== "duplicate" && a[1] === "stride.1.tread.20.floor") {
                      touched++;
                      if (error === "missing") return;
                      a[9] = false;
                    }
                    write(...a);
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
    const { journal, result } = await publish(pieces, offer);
    expect(touched, error).toBeGreaterThan(0);
    expect(result.kind, error).toBe("Unresolved");
    expect(journal.head().revision, error).toBe(0);
  }
  const wrong = furnishApartments(partitions, vertical, {
    ...guest,
    stepSeat: { count: 18, insetM: 0.29 },
  });
  const { journal, result } = await publish(pieces, wrong);
  expect(result.kind).not.toBe("Committed");
  expect(journal.head().revision).toBe(0);
}, 30000);

it("seats independent riser counts on two to four occupied plates across different room partitions", async () => {
  for (const [count, period, richness, floors] of [
    [17, 0.13, 0.79, 2],
    [18, 0.83, 0.12, 3],
    [20, 0.6, 0.66, 4],
    [24, 0.1, 0.2, 2],
    [21, 1, 1, 4],
    [19, 0, 0, 4],
  ] as const) {
    const supplier = steppedCells(count);
    const tiers: string[] = [];
    const provider = furnishApartments(partitions, vertical, {
      ...supplier,
      verify(h, cut, mesh) {
        const verified = supplier.verify(h, cut, mesh);
        if (verified) tiers.push(mesh.detail);
        return verified;
      },
    });
    const { stock } = await installSiteProviders([provider]);
    const row = stock.form("built:CommonApartments");
    if (!row) throw Error("Missing candidate");
    const pitch = 2.4;
    const item: SiteItem = {
      id: "house",
      form: row.form,
      support: "land",
      style: { period, richness, hue: 91 },
      floors,
      entrance: true,
      ...parcelCells(row, pitch),
    };
    expect(stockExtents(item, pitch, 531 + count, undefined, stock)).toBeDefined();
    expect(tiers).toEqual(["near", "far"]);
  }
}, 15000);
