import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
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
import { commonAccess, privateCells } from "@scenurgy/levels-pack/shared-fit-out";
import furniture from "@scenurgy/furniture-pack/site-stock";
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
