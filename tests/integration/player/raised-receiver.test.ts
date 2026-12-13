import { assert, expect, it } from "vitest";
import { author, canonicalJson, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  verifySite,
  type SitePlacement,
  siteStockRegistry,
  stockExtents,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { rootedSitePack, raisedGallerySitePack } from "@scenurgy/settlement-pack/specialists/input";
import { calibratedRooms, linkedRooms, stackedRooms } from "@scenurgy/levels-pack/site-stock";
import { installPinnedSiteProviders } from "../../../apps/client/composition/site-installation";
import { sampledRoomsCompanions } from "../../../apps/client/composition/site/sampled-rooms.edition";
import { siteOutputBytes } from "../../../apps/client/compute/site";
import { walkRooms } from "../settlement/room-walk";

const signal = new AbortController().signal;
const lower = (31 * 50) / 512,
  upper = (31 * 46) / 512;
const offered = linkedRooms(lower, upper, 1);
const installed = (pack = offered) =>
  installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([ns]) => ns !== "habitat"),
    [pack, rootedSitePack],
  );
function graph(...arcs: string[]) {
  return {
    kind: "graph",
    directed: true,
    nodes: [...new Set(arcs.join(""))].sort(),
    edges: arcs.map((id) => ({ id, from: id.slice(0, 1), to: id.slice(1) })),
  };
}
async function publish(
  kind?: "orphan" | "misaligned" | "closed" | "reversed",
  kitArg?: Awaited<ReturnType<typeof installed>>,
  receiver: "rooms:Annex" | "hollow:RockLedge" = "rooms:Annex",
) {
  const kit = kitArg ?? (await installed());
  const root = playerGenesis(
    allocatePlayerDraft(parseWorldSeed(38017), "e5959731-5096-4346-b26e-0006c5509133"),
    kit.metadata.lock,
  );
  const journal = new WorldJournal(root);
  const sketch = siteDraft(root, {
    size: 31,
    cellSize: 4,
    style: { period: 0.57, richness: 0.62, hue: 186 },
    relief: 1,
    vegetation: 0.1,
    rivers: 0,
    lakes: 0,
    samples: [
      { at: [15, 16], layer: "height", value: 0.0975 },
      { at: [17, 4], layer: "height", value: 0.0975 },
    ],
    items: [
      { id: "tower", form: "rooms:Interior", floors: 3, pin: [15, 16], facing: "south" },
      ...(kind === "orphan"
        ? []
        : [
            {
              id: "annex",
              form: receiver,
              pin: [kind === "misaligned" ? 18 : 17, 4],
              facing: "south",
            } as const,
          ]),
      { id: "point", form: "well", pin: [15, 29], facing: "south" },
    ],
    links: [{ from: "tower", to: "point", kind: "connect", distance: 1 }],
  });
  const input = canonicalJson({
    ...sketch,
    shapes: {
      ...sketch.shapes,
      plan: graph("ab", "bc", "cd", "de"),
      ...(kind !== "closed" && {
        outlet:
          kind === "reversed"
            ? { ...graph("dc"), edges: [{ id: "cd", from: "d", to: "c" }] }
            : graph("cd"),
      }),
    },
    constraints: [
      ...sketch.constraints,
      ...(kind
        ? []
        : [
            author.require("level", "rooms:upperDatum", author.ref("tower"), {
              value: 6,
              unit: "m",
            }),
          ]),
      author.require("flow", "rooms:circulation", author.ref("tower"), author.shape("plan")),
      ...(kind === "closed"
        ? []
        : [author.require("join", "rooms:upperExit", author.ref("tower"), author.shape("outlet"))]),
    ],
  });
  const generation = await siteGeneration(journal, undefined, { installation: kit });
  const result = await generation.handle(input, signal);
  return { kit, root, journal, result };
}

it("walks through the selected upstairs socket to another owner and back after a cold World recovery", async () => {
  const { kit, root, journal, result } = await publish();
  expect(result, JSON.stringify(result).slice(0, 600)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  for (const pack of [stackedRooms, calibratedRooms(lower, upper)]) {
    const prior = await installed(pack);
    await expect(restoreSite(cold, undefined, prior)).rejects.toThrow();
  }
  for (const detail of ["far", "near"] as const) {
    const { request, plan, readback } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: siteOutputBytes,
      signal,
    });
    const tower = plan.placed.find((p) => p.id === "tower"),
      annex = plan.placed.find((p) => p.id === "annex");
    assert(tower && annex);
    expect(tower).toMatchObject({
      form: "rooms:Relay",
      topology: { selection: { operation: "rooms:upperExit", edges: ["cd"] } },
    });
    expect(verifySite(request, plan, kit.stock)).toBe(true);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    assert(proof);
    proof.accept(0, mesh);
    const bytes = proof.finish(mesh);
    expect(bytes).toBeLessThan(siteOutputBytes);
    const observed = new Map<string, Set<string>>();
    for (const batch of mesh.batches)
      for (const part of batch.parts) {
        if (
          !part.owner ||
          !["link.transfer.bay.0.floor.deck", "link.transfer.bay.0.ceiling.wall"].includes(
            part.part,
          )
        )
          continue;
        const lip = observed.get(part.owner) ?? new Set<string>();
        for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; i++) {
          const j = Number(batch.indices[i]) * 3;
          if (batch.positions[j + 2] === -38)
            lip.add(String(batch.positions[j]) + ":" + String(batch.positions[j + 1]));
        }
        observed.set(part.owner, lip);
      }
    for (const owner of [tower.id, annex.id])
      expect([...(observed.get(owner) ?? [])].sort()).toEqual([
        "6.75:6",
        "6.75:8.625",
        "9.25:6",
        "9.25:8.625",
      ]);
    if (detail === "far") {
      // A lock binds an implementation, not an assertion that its runtime
      // output is sound. Lose the receiving floor in one stream after save.
      const bad = damaged("screen"),
        replacement = await installed(bad.pack);
      expect(replacement.metadata.lock).toBe(kit.metadata.lock);
      await expect(restoreSite(cold, undefined, replacement)).rejects.toThrow();
      expect(bad.edits()).toBeGreaterThan(0);
      const cancelled = new AbortController();
      const reason = Error("retired survey");
      let trials = 0;
      expect(() =>
        stockExtents(
          tower,
          4,
          plan.seed,
          () => {
            if (++trials === 3) cancelled.abort(reason);
            cancelled.signal.throwIfAborted();
          },
          kit.stock,
        ),
      ).toThrow(reason);
      expect(trials).toBe(3);
      const check = offered.assessments?.find((a) => a.id === "rooms:pairedOpenings");
      assert(check);
      const pair = (...placed: SitePlacement[]) =>
        check
          .project(request, { ...plan, placed })
          ?.check({ choices: new Map(), values: new Map(), usage: new Map() });
      // Test the receiver's own rule without relying on unrelated grid,
      // role, pin, street or exclusion tests to reject a corrupt restore.
      expect(pair(annex, tower)).toBe(true);
      expect(pair({ ...tower, id: "other" }, { ...annex, id: "else" })).toBe(true);
      const no = { kind: "Unresolved", reason: "RejectedAssignment" };
      expect(pair(tower)).toEqual(no);
      expect(pair(annex)).toEqual(no);
      expect(pair(tower, annex, { ...annex, id: "clone" })).toEqual(no);
      expect(pair(tower, { ...annex, turn: 2 })).toEqual(no);
      expect(pair(tower, { ...annex, y: annex.y + 2 ** -30 })).toEqual(no);
      expect(pair({ ...tower, y: tower.y + 0.001 }, { ...annex, y: annex.y + 0.001 })).toEqual(no);
      expect(pair({ ...tower, turn: 1 }, { ...annex, turn: 1, at: [3, 14] })).toBe(true);
    }
    const moves =
      detail === "near"
        ? await walkRooms(plan, mesh, tower, [50 / 512, 46 / 512], {
            owner: annex.id,
            part: "cell.landing.floor.deck",
            passage: "link.transfer.bay.0.floor.deck",
          })
        : 0;
    if (detail === "near") expect(moves).toBeGreaterThan(1200);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") console.info({ detail, bytes, moves });
  }
}, 40000);

type Corruption = "grade" | "shift" | "screen" | "pillar" | "overhead";
function damaged(fault: Corruption) {
  const row = offered.recipes.find((r) => r.form === "rooms:Annex");
  assert(row);
  const seen: string[] = [];
  let edits = 0;
  const faulty: typeof row = {
    ...row,
    build(frame, ...args) {
      const emit = frame.mesh.face.bind(frame.mesh);
      if (!frame.fine)
        frame.mesh.face = (...face) => {
          if (face[1] === "link.transfer.base" && fault === "pillar") {
            edits++;
            return;
          }
          if (face[1] === "link.transfer.bay.0.floor.deck" && fault !== "pillar") {
            edits++;
            if (fault === "overhead")
              emit(
                face[0],
                "cell.absent.soffit",
                face[2],
                face[3],
                face[4].map(([x, y, z]) => [x, y + 1.2, z]),
                undefined,
                undefined,
                undefined,
                face[8],
                true,
              );
            if (fault === "screen") face[9] = false;
            if (fault === "grade" || fault === "shift")
              face[4] = face[4].map(([x, y, z]) =>
                fault === "grade" ? [x, y + 2 ** -21, z] : [x, y, z - 2 ** -21],
              );
          }
          emit(...face);
        };
      try {
        row.build(frame, ...args);
      } finally {
        frame.mesh.face = emit;
      }
    },
    verify(item, mesh) {
      const ok = row.verify(item, mesh);
      seen.push(mesh.detail + ":" + String(ok));
      return ok;
    },
  };
  return {
    seen,
    edits: () => edits,
    faulty,
    pack: { ...offered, recipes: offered.recipes.map((r) => (r === row ? faulty : r)) },
  };
}

it.each(["pillar", "overhead", "grade", "shift", "screen"] as const)(
  "refuses %s on the actual far transfer while keeping the near one intact",
  (fault) => {
    const bad = damaged(fault);
    const item = {
      id: "side",
      form: bad.faulty.form,
      width: 3,
      depth: 3,
      floors: 1,
      support: "land",
      entrance: false,
      style: { period: 0.93, richness: 0.22, hue: 21 },
    } as const;
    expect(stockExtents(item, 4, 29, undefined, siteStockRegistry([bad.faulty]))).toBeUndefined();
    expect(bad.edits()).toBeGreaterThan(0);
    expect(bad.seen).toEqual(["near:true", "far:false"]);
  },
);

it.each(["orphan", "misaligned", "closed", "reversed"] as const)(
  "rejects an incomplete paired passage before publishing (%s)",
  async (kind) => {
    const { journal, result } = await publish(kind);
    expect(result).toMatchObject({
      kind: "Unresolved",
      reason: kind === "reversed" ? "RejectedAssignment" : "SearchExhausted",
    });
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 1)).toHaveLength(0);
    expect(journal.commandReceipts(undefined, 1)).toHaveLength(0);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1") console.info({ kind, result });
  },
  35000,
);

const shared = linkedRooms(lower, upper, 1, "opposed-upper/v1");
const withRock = (rock: typeof offered, pack = shared) =>
  installPinnedSiteProviders(
    sampledRoomsCompanions.filter(([ns]) => ns !== "habitat" && ns !== "hollow"),
    [pack, rootedSitePack, rock],
  );
it("joins a real Nature boundary in a cold World and walks from the street to the sheltered end and back", async () => {
  const rock = await raisedGallerySitePack(0.09 + lower + upper);
  const { kit, root, journal, result } = await publish(
    undefined,
    await withRock(rock),
    "hollow:RockLedge",
  );
  expect(result, JSON.stringify(result).slice(0, 600)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  await expect(restoreSite(cold, undefined, await installed())).rejects.toThrow();
  const altered = await withRock(await raisedGallerySitePack(0.09 + lower + upper + 1 / 512));
  expect(altered.metadata.lock).not.toBe(kit.metadata.lock);
  await expect(restoreSite(cold, undefined, altered)).rejects.toThrow();
  // Reinstall both suppliers, not just a second reader of a retained mesh.
  const fresh = await withRock(
    await raisedGallerySitePack(0.09 + lower + upper),
    linkedRooms(lower, upper, 1, "opposed-upper/v1"),
  );
  expect(fresh.metadata.lock).toBe(kit.metadata.lock);
  const damaged = badLedge(rock, "screen");
  const replacement = await withRock(damaged.pack);
  expect(replacement.metadata.lock).toBe(kit.metadata.lock);
  await expect(restoreSite(cold, undefined, replacement)).rejects.toThrow();
  expect(damaged.edits()).toBeGreaterThan(0);
  for (const detail of ["far", "near"] as const) {
    const { request, plan, readback } = await restoreSite(cold, undefined, fresh, undefined, {
      detail,
      maxBytes: siteOutputBytes,
      signal,
    });
    const tower = plan.placed.find((p) => p.id === "tower"),
      annex = plan.placed.find((p) => p.id === "annex");
    assert(tower && annex);
    expect(annex.form).toBe("hollow:RockLedge");
    expect(tower.topology?.selection?.edges).toEqual(["cd"]);
    expect(verifySite(request, plan, fresh.stock)).toBe(true);
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, fresh.stock);
    const proof = readback?.open(request, plan, root.catalog, detail, signal);
    assert(proof);
    proof.accept(0, mesh);
    const bytes = proof.finish(mesh);
    expect(bytes).toBeLessThan(siteOutputBytes);
    const contact = new Map<string, Set<number>>();
    for (const b of mesh.batches)
      for (const run of b.parts) {
        if (run.part !== "rock.walk.lip" && run.part !== "link.transfer.bay.0.floor.deck") continue;
        const lip = contact.get(run.part) ?? new Set<number>();
        for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i++) {
          const j = 3 * Number(b.indices[i]);
          if (b.positions[j + 2] === -38 && b.positions[j + 1] === 6)
            lip.add(Number(b.positions[j]));
        }
        contact.set(run.part, lip);
      }
    // Different tessellations of the same 2.5 m interface. The shelf's
    // five supported cells exactly cover the measured lip on both tiers.
    expect(contact.get("rock.walk.lip")).toEqual(new Set([6.75, 7.25, 7.75, 8.25, 8.75, 9.25]));
    expect(contact.get("link.transfer.bay.0.floor.deck")).toEqual(new Set([6.75, 9.25]));
    const trace: Vec3[] | undefined =
      detail === "near" && process.env.SCENURGY_WRITE_ROCK_SECTION === "1" ? [] : undefined;
    const moves =
      detail === "near"
        ? await walkRooms(plan, mesh, tower, [50 / 512, 46 / 512], {
            owner: annex.id,
            part: "rock.walk.end",
            passage: "rock.walk.lip",
            tileCentre: true,
            ...(trace && { trace }),
          })
        : 0;
    if (detail === "near") expect(moves).toBeGreaterThan(1200);
    if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
      console.info({ detail, bytes, moves, lock: kit.metadata.lock });
    if (trace)
      await (await import("./rock-section")).writeRockSection(mesh, trace, tower.id, annex.id);
  }
}, 35000);

function badLedge(rock: typeof offered, fault: "screen" | "ceiling" | "shift") {
  const row = rock.recipes.find((r) => r.type === "hollow:RockLedge");
  assert(row);
  let edits = 0;
  const seen: string[] = [];
  const faulty: typeof row = {
    ...row,
    build(frame, ...args) {
      const emit = frame.mesh.face.bind(frame.mesh);
      if (!frame.fine)
        frame.mesh.face = (...face) => {
          if (fault === "ceiling" && face[1] === "rock.soffit") {
            edits++;
            return;
          }
          if (face[1] === "rock.walk.lip") {
            if (fault === "screen") {
              face[9] = false;
              edits++;
            }
            if (fault === "shift") {
              face[4] = face[4].map(([x, y, z]) => [x, y + 2 ** -21, z]);
              edits++;
            }
          }
          emit(...face);
        };
      try {
        row.build(frame, ...args);
      } finally {
        frame.mesh.face = emit;
      }
    },
    verify(item, mesh, port) {
      const ok = row.verify(item, mesh, port);
      seen.push(mesh.detail + ":" + String(ok));
      return ok;
    },
  };
  return {
    faulty,
    seen,
    edits: () => edits,
    pack: { ...rock, recipes: rock.recipes.map((r) => (r === row ? faulty : r)) },
  };
}
const shelf = {
  id: "shelf",
  form: "hollow:RockLedge",
  width: 3,
  depth: 3,
  floors: 1,
  support: "land",
  entrance: false,
  style: { period: 0.2, richness: 0.3, hue: 250 },
} as const;
it("requires actual Nature cover and solid unshifted lips on each projected tier", async () => {
  const rock = await raisedGallerySitePack(0.09 + lower + upper);
  for (const fault of ["screen", "shift", "ceiling"] as const) {
    const bad = badLedge(rock, fault);
    expect(stockExtents(shelf, 4, 33, undefined, siteStockRegistry([bad.faulty]))).toBeUndefined();
    expect(bad.edits()).toBeGreaterThan(0);
    expect(bad.seen).toEqual(["near:true", "far:false"]);
  }
});
it("binds sealed Nature descriptors to their measured source and keeps finite envelope limits", async () => {
  for (const [sill, inside] of [
    [2, 4],
    [7, 12],
  ] as const) {
    const pack = await raisedGallerySitePack(sill, inside);
    const row = pack.recipes.find((r) => r.form === shelf.form);
    assert(row?.raisedSocket);
    const port = row.raisedSocket;
    expect(stockExtents(shelf, 4, 33, undefined, siteStockRegistry([row]))).toBeDefined();
    expect(
      stockExtents(
        shelf,
        4,
        33,
        undefined,
        siteStockRegistry([{ ...row, raisedSocket: { ...port, x: 0.5 } }]),
      ),
    ).toBeUndefined();
    expect(() => siteStockRegistry([{ ...row, raisedSocket: { ...port, width: 2.51 } }])).toThrow(
      "Invalid raised aperture",
    );
    expect(() => siteStockRegistry([{ ...row, entrance: true }])).toThrow(
      "Invalid raised aperture",
    );
  }
  await expect(raisedGallerySitePack(3, 13)).rejects.toThrow("Unsupported");
  await expect(raisedGallerySitePack(1.9)).rejects.toThrow("Unsupported");
});
it("never matches a Nature receiver to a legacy room or a closed host", async () => {
  const rock = await raisedGallerySitePack(0.09 + lower + upper);
  for (const [input, pack] of [
    [undefined, offered],
    ["closed", shared],
  ] as const) {
    const { journal, result } = await publish(
      input,
      await withRock(rock, pack),
      "hollow:RockLedge",
    );
    expect(result).toMatchObject({ kind: "Unresolved" });
    expect(journal.head().revision).toBe(0);
    expect(journal.commandReceipts(undefined, 1)).toHaveLength(0);
  }
}, 35000);
