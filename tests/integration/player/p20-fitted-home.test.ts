import { assert, expect, it } from "vitest";
import { canonicalJson, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  sitePathLiftM,
  siteRangeBehavior,
  type Cell,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { restoreSite, siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { fittedHomeCatalog } from "../../../apps/client/composition/site/fitted-home.edition";
import { authoringTools } from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { excursion, front, route } from "../settlement/site-footpath";
import { continueSaved } from "../spatial/signed-companion-continue";

const stop = new AbortController().signal;
const seed = parseWorldSeed(171461);
const nonce = "1d881ac8-134b-4478-b046-bbaa8586c186";
const project: SiteSketch = {
  size: 23,
  cellSize: 2.4,
  style: { period: 0.13, richness: 0.79, hue: 247 },
  relief: 0.1,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
  samples: [],
  items: [
    {
      id: "home",
      form: "built:Housing",
      uses: ["built:use.Habitable"],
      pin: [7, 12],
      floors: 1,
    },
    { id: "desk", form: "furnish:WritingDesk" },
    { id: "coffer", form: "props:TravelChest" },
    { id: "street-seat", form: "street-fixtures:WaitingSeats", pin: [19, 8] },
  ],
  links: [
    { from: "home", to: "street-seat", kind: "connect", distance: 1 },
    { from: "home", to: "desk", kind: "servedBy" },
    { from: "home", to: "coffer", kind: "servedBy" },
  ],
};

async function author(input: SiteSketch) {
  const tool = authoringTools(site)?.find(({ label }) => label === "Fitted dwelling")?.capability;
  assert(tool);
  const context = allocatePlayerDraft(seed, nonce);
  const genesis = await tool.genesis(context);
  expect(genesis.catalog).toBe(fittedHomeCatalog);
  const source = await tool.author(seed, nonce, new Map([["sketch", canonicalJson(input)]]));
  const review = await tool.review(context, source.command);
  expect(review.hash).toBe(source.hash);
  const kit = await siteForLock(genesis.catalog);
  const journal = new WorldJournal(genesis);
  return { tool, review, kit, journal };
}

/** Read the far internal room from actual attributed triangles, not a
 * provider-chosen point or an approximate bounding box of the whole house. */
function floor(mesh: SiteGeometry, owner: string): Vec3 {
  const xs: number[] = [],
    zs: number[] = [],
    ys: number[] = [];
  for (const batch of mesh.batches)
    for (const run of batch.parts) {
      if (run.owner !== owner || run.part !== "cell.bay0.floor.deck") continue;
      expect(siteRangeBehavior(batch, run)).toMatchObject({ solid: true, opaque: true });
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i++) {
        const v = Number(batch.indices[i]) * 3;
        xs.push(Number(batch.positions[v]));
        ys.push(Number(batch.positions[v + 1]));
        zs.push(Number(batch.positions[v + 2]));
      }
    }
  expect(xs.length).toBeGreaterThanOrEqual(6);
  expect(new Set(ys).size).toBe(1);
  const mid = (v: readonly number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  return [mid(xs), mid(ys), mid(zs)];
}

it("walks from independent Streetscape stock through a genuine fitted Building to both interior suppliers after Continue", async () => {
  const { tool, review, kit, journal } = await author(project);
  expect((await bundledSite()).stock.form("built:OpenHouse")).toBeUndefined();
  expect(await (await installedWorldGeneration()).handle(journal, review.command, stop)).toEqual({
    kind: "Unresolved",
    reason: "Unsupported",
  });
  expect(journal.head().revision).toBe(0);
  // The explicit tool opens the same generic Site authority as any ordinary
  // Composer author. No print-only provider or special World writer is used.
  const writer = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const result = await writer.handle(journal, review.command, stop);
  assert(result.kind === "Committed", canonicalJson(result));
  expect(result.outcome.hash).toBe(review.hash);
  const saved = journal.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  const resume = await continueSaved(saved);
  expect(resume.capability).toBe(tool);
  const cold = resume.journal;
  expect(cold.head().parent?.revision).toBe(1);
  expect(cold.head().catalog).toBe(fittedHomeCatalog);
  const owners = result.outcome.bindings;
  const independentlyPublished = [
    ["home", "built:OpenHouse"],
    ["desk", "furnish:WritingDesk"],
    ["coffer", "props:TravelChest"],
    ["street-seat", "street-fixtures:WaitingSeats"],
  ] as const;
  expect(new Set(independentlyPublished.map(([id]) => owners[id])).size).toBe(4);
  for (const [role, type] of independentlyPublished) {
    const id = owners[role];
    assert(id);
    expect(cold.read().entity(id)).toMatchObject({ types: [type], status: "live" });
  }
  const census = cold.snapshot();
  let farGround: Vec3 | undefined;
  for (const detail of ["far", "near"] as const) {
    const { request, plan, readback, edges } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: 8 * 1024 * 1024,
      signal: stop,
    });
    const one = (id: string) => {
      const item = plan.placed.find((r) => r.id === id);
      assert(item);
      return item;
    };
    const home = one("home"),
      seat = one("street-seat");
    expect(home).toMatchObject({ form: "built:OpenHouse", floors: 1 });
    expect(seat.form).toBe("street-fixtures:WaitingSeats");
    for (const [id, type] of [
      ["desk", "furnish:WritingDesk"],
      ["coffer", "props:TravelChest"],
    ] as const) {
      const item = one(id);
      expect(item).toMatchObject({ form: type, bay: { owner: home.id } });
      expect(item.y - home.y).toBeCloseTo(sitePathLiftM, 6);
      expect(edges).toContainEqual({
        from: owners.home,
        to: owners[id],
        relation: "site:servedBy",
      });
    }
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const validation = readback?.open(request, plan, fittedHomeCatalog, detail, stop);
    assert(validation);
    validation.accept(0, mesh);
    expect(validation.finish(mesh)).toBeGreaterThan(0);
    const runs = mesh.batches.flatMap(({ parts }) => parts);
    for (const id of ["home", "desk", "coffer", "street-seat"])
      expect(runs.some(({ owner, faceCount }) => owner === id && faceCount > 0)).toBe(true);
    expect(runs.some(({ owner, part }) => owner === home.id && part === "frontage.walk")).toBe(
      true,
    );
    const destination = floor(mesh, home.id);
    if (detail === "far") {
      farGround = destination;
      continue;
    }
    expect(destination).toEqual(farGround);
    const surfaces = await readSiteSurfaces(mesh, plan, stop);
    assert(surfaces);
    for (const id of ["desk", "coffer", "street-seat"])
      expect(
        surfaces.contacts.some(({ owner, indices }) => owner === id && indices.length > 0),
      ).toBe(true);
    const start = front(seat),
      way = route(plan, start, front(home));
    expect(way.length).toBeGreaterThan(5);
    const inside: Cell = [destination[0], destination[2]];
    const ticks = await excursion(plan, surfaces, stop, start, 0, ({ point, move, pose }) => {
      for (const p of way) move(point(p));
      move(inside);
      expect(pose().support).toBe("site:" + home.id);
      expect(surfaces.inspect(pose().centre, [0, -1, 0], 2)).toMatchObject({
        owner: home.id,
        part: "cell.bay0.floor.deck",
      });
      for (const p of [...way].reverse()) move(point(p));
      move(point(start));
      expect(pose().support).toBe("survey:land");
    });
    expect(ticks).toBeGreaterThan(120);
  }
  expect(cold.snapshot()).toStrictEqual(census);
}, 90_000);

it("never accepts a closed shell as the provider of the same explicitly furnished interior", async () => {
  const { kit, review, journal } = await author({
    ...project,
    items: project.items.map((item) =>
      item.id === "home" ? { ...item, form: "built:Dwelling" } : item,
    ),
  });
  const before = journal.snapshot();
  const writer = await installedWorldGeneration({}, [siteLayoutCapability(kit)]);
  const result = await writer.handle(journal, review.command, stop);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Unresolved" });
  // A retry claim may remain in the host. It is not a Genesis, binding or
  // receipt shortcut; nothing in the original immutable World changed.
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  expect(journal.batches(undefined, 1)).toEqual([]);
  expect(journal.commandReceipts(undefined, 1)).toEqual([]);
}, 45_000);
