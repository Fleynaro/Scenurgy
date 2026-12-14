import { assert, expect, it, vi } from "vitest";
import {
  author,
  canonicalJson,
  parseDurableId,
  type GenerationDraft,
  type Vec3,
} from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  sitePathLiftM,
  siteRangeBehavior,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, WorldView } from "@scenurgy/world";
import { exportGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { fittedHomeCatalog } from "../../../apps/client/composition/site/fitted-home.edition";
import { poweredCoolingCatalog } from "../../../apps/client/composition/site/powered-cooling.edition";
import {
  authoringTools,
  playerCapabilities,
} from "../../../apps/client/player/capabilities/registry";
import { rebindPlayerPreset } from "../../../apps/client/player/preset-files";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { continueSaved } from "../spatial/signed-companion-continue";
import input from "../../../apps/client/player/examples/powered-kitchen.json?raw";

const stop = new AbortController().signal;
const mode = "technology:availableIn";
const powered = "props:PoweredCooling";
type Intent = Pick<GenerationDraft, "entities" | "shapes" | "constraints">;

/** Independently measure only the indexed faces of the named part; its
 * neighboring trim or a provider's bounding-box metadata cannot be its seat. */
function bounds(mesh: SiteGeometry, owner: string, part: string) {
  const low: [number, number, number] = [Infinity, Infinity, Infinity],
    high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let faces = 0;
  for (const batch of mesh.batches) {
    for (const range of batch.parts) {
      if (range.owner !== owner || range.part !== part) continue;
      expect(siteRangeBehavior(batch, range)).toEqual({ solid: true, opaque: true });
      faces += range.faceCount;
      for (let i = range.firstFace * 3; i < (range.firstFace + range.faceCount) * 3; i++) {
        const k = Number(batch.indices[i]) * 3;
        for (const axis of [0, 1, 2] as const) {
          const x = Number(batch.positions[k + axis]);
          low[axis] = Math.min(low[axis], x);
          high[axis] = Math.max(high[axis], x);
        }
      }
    }
  }
  expect(faces, owner + "/" + part).toBeGreaterThan(1);
  return { low, high };
}

const middle = (a: number, b: number) => (a + b) / 2;

function revised(change: (intent: Intent) => Intent): string {
  const file = JSON.parse(input) as { readonly intent: Intent };
  return canonicalJson({ ...file, intent: change(file.intent) });
}

async function rejected(bytes: string) {
  const { capability, request } = await rebindPlayerPreset(bytes);
  const reviewed = await capability.review(request, request.command);
  const head = await capability.genesis(reviewed);
  const world = new WorldJournal(head);
  const starting = world.snapshot();
  const result = await (await installedWorldGeneration()).handle(world, reviewed.command, stop);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Unresolved" });
  expect(world.head()).toBe(starting.head);
  expect(world.read()).toBe(starting.view);
  expect(world.batches(undefined, 1)).toEqual([]);
  expect(world.commandReceipts(undefined, 1)).toEqual([]);
  return result;
}

it("imports regional cooling, independently recovers its permitted floor, and picks real cabinet contact", async () => {
  const { capability, request } = await rebindPlayerPreset(input);
  expect(playerCapabilities).not.toContain(capability);
  expect(authoringTools(capability)).toBeUndefined();
  const reviewed = await capability.review(request, request.command);
  const { metadata, authority } = await capability.admission(reviewed);
  expect(metadata.lock).toBe(poweredCoolingCatalog);
  expect(JSON.parse(await exportGenerationPreset(reviewed.command, metadata, authority))).toEqual(
    JSON.parse(input),
  );
  const root = await capability.genesis(reviewed),
    writer = new WorldJournal(root);
  const host = await installedWorldGeneration();
  const result = await host.handle(writer, reviewed.command, stop);
  assert(result.kind === "Committed", canonicalJson(result));
  expect(result.outcome.hash).toBe(reviewed.hash);
  const saved = writer.captureRootCheckpoint();
  expect(saved.batches).toHaveLength(1);
  const { capability: reader, journal: cold } = await continueSaved(saved);
  expect(reader).toBe(capability);
  expect(cold.head().parent?.revision).toBe(1);
  const kit = await siteForLock(root.catalog);
  expect(kit.metadata.packPin("props")?.version).toMatch(/^1\.1\.0-/u);
  const owners = result.outcome.bindings;
  assert(owners.cold && owners.home && owners["street-seat"]);
  expect(new Set([owners.cold, owners.home, owners["street-seat"]]).size).toBe(3);
  expect(cold.read().entity(owners.cold)).toMatchObject({
    types: ["props:Refrigerator"],
    status: "live",
  });

  const census = cold.snapshot();
  let nearFridge: ReturnType<typeof bounds> | undefined;
  for (const detail of ["near", "far"] as const) {
    const { plan, request, readback, edges } = await restoreSite(cold, undefined, kit, undefined, {
      detail,
      maxBytes: 8 * 1024 * 1024,
      signal: stop,
    });
    const fridge = plan.placed.find(({ id }) => id === "cold"),
      home = plan.placed.find(({ id }) => id === "home");
    assert(fridge && home && readback);
    expect(fridge).toMatchObject({ form: "props:Refrigerator", bay: { owner: "home" } });
    expect(fridge.y - home.y).toBeCloseTo(sitePathLiftM, 6);
    expect(edges).toContainEqual({ from: owners.home, to: owners.cold, relation: "site:servedBy" });
    const mesh = buildSiteGeometry(plan, detail, 0, plan.size, undefined, kit.stock);
    const frame = readback.open(request, plan, root.catalog, detail, stop);
    frame.accept(0, mesh);
    expect(frame.finish(mesh)).toBeGreaterThan(0);
    const shell = bounds(mesh, "cold", "cabinet.insulation"),
      floor = bounds(mesh, "home", "cell.core.floor.deck");
    bounds(mesh, "cold", "doors.leaf0.skin");
    expect(shell.low[1]).toBeCloseTo(floor.high[1], 4);
    for (const axis of [0, 2] as const) {
      expect(shell.low[axis]).toBeGreaterThanOrEqual(floor.low[axis]);
      expect(shell.high[axis]).toBeLessThanOrEqual(floor.high[axis]);
    }
    if (detail === "far") {
      expect(shell).toEqual(nearFridge);
      continue;
    }
    nearFridge = shell;
    // Only corrupt the derived placement mask supplied by the query port,
    // not the authenticated command, actual shape, or original journal. A
    // bare indexed shape check would still admit this unchanged placement.
    const terrain = census.view.byType("site:Surface", undefined, 2)[0];
    const binding = terrain && census.view.asset(terrain.id);
    assert(binding?.recipe.construction);
    const add = 19 + 10 * plan.size;
    const broaden = <T extends (typeof request.items)[number]>(item: T) => {
      if (item.id !== "cold") return item;
      assert(item.allowedCells?.length);
      expect(item.allowedCells).not.toContain(add);
      return { ...item, allowedCells: [...item.allowedCells, add].sort((a, b) => a - b) };
    };
    const unaltered = census.view.asset.bind(census.view);
    const read = vi.spyOn(WorldView.prototype, "asset").mockImplementation(function (
      this: WorldView,
      owner,
    ) {
      if (this !== census.view) throw Error("Unexpected read outside the corrupt projection");
      if (owner !== binding.owner) return unaltered(owner);
      return {
        ...binding,
        recipe: {
          ...binding.recipe,
          construction: {
            ...binding.recipe.construction,
            request: { ...request, items: request.items.map(broaden) },
            plan: { ...plan, placed: plan.placed.map(broaden) },
          },
        },
      };
    });
    try {
      await expect(restoreSite(cold, undefined, kit)).rejects.toThrow("RejectedAssignment");
    } finally {
      read.mockRestore();
    }

    const surfaces = await readSiteSurfaces(mesh, plan, stop);
    assert(surfaces);
    const find = (id: string) => {
      const contact = surfaces.contacts.find(({ owner }) => owner === id);
      assert(contact);
      return contact;
    };
    const x = middle(shell.low[0], shell.high[0]),
      z = middle(shell.low[2], shell.high[2]),
      y = shell.high[1];
    expect(surfaces.inspect([x, y + 0.03, z], [0, -1, 0], 0.12)).toMatchObject({
      owner: "cold",
      part: "cabinet.insulation",
    });
    const from: Vec3 = [x, y + 0.03, z],
      to: Vec3 = [x, y - 0.08, z];
    await withNativeContacts(
      {
        frame: parseDurableId("local:cooling", ""),
        covered: { min: [-64, -32, -64], max: [64, 64, 64] },
        profile: { radius: 0.25, height: 1.7, maxDistance: 2, endpointError: 0.0008 },
        bodies: [
          { owner: owners.home, contact: find("home") },
          { owner: owners.cold, contact: find("cold") },
        ],
      },
      ({ ray }) => {
        expect(ray(from, to)).toMatchObject({ kind: "Hit", owner: owners.cold });
        const fx = middle(floor.low[0], floor.high[0]),
          fz = middle(floor.low[2], floor.high[2]);
        const native = ray([fx, floor.high[1] + 0.08, fz], [fx, floor.high[1] - 0.01, fz]);
        assert(native.kind === "Hit");
        expect(native.owner).toBe(owners.home);
        // The installed Havok shape quantizes its native contact position.
        expect(Math.abs(native.position[1] - floor.high[1])).toBeLessThan(0.0015);
      },
    );
  }
  expect(cold.snapshot()).toStrictEqual(census);
  expect(writer.captureRootCheckpoint()).toEqual(saved);
}, 55_000);

it("denies cooling in the same fitted room before electricity even at high richness", async () => {
  const historical = revised((draft) => ({
    ...draft,
    constraints: draft.constraints.map((c) =>
      c.id === "powered"
        ? { ...c, args: [author.shape("zone.supplied"), powered, false] }
        : c.id === "recent"
          ? { ...c, args: [author.shape("zone.supplied"), 0.12] }
          : c,
    ),
  }));
  expect(await rejected(historical)).toMatchObject({ reason: "RejectedAssignment" });
  // Electrical availability, not an attractive material blend, is the
  // missing hard fact. With identical recent styling no assumption is made.
  expect(
    await rejected(
      revised((draft) => ({
        ...draft,
        constraints: draft.constraints.filter((c) => c.op !== mode),
      })),
    ),
  ).toMatchObject({ reason: "IncompleteContext" });
}, 45_000);

it("does not let a positive supply polygon cover a small overlapping cut or provide a floor", async () => {
  // A narrow denial starts entirely inside the station's metre cell and
  // doesn't touch its centre. A centre-only power mask would accept it.
  const overlap = revised((draft) => ({
    ...draft,
    shapes: {
      ...draft.shapes,
      station: { kind: "point", position: [18, 0, 25.2] },
      cut: {
        kind: "region",
        vertices: [
          [16.83, 24.03],
          [16.94, 24.05],
          [16.95, 24.14],
          [16.84, 24.15],
        ],
      },
    },
    constraints: [
      ...draft.constraints,
      author.require("station", "site:at", author.ref("cold"), author.shape("station")),
      author.require("cut", mode, author.shape("cut"), powered, false),
    ],
  }));
  expect(await rejected(overlap)).toMatchObject({ reason: "RejectedAssignment" });
  await rejected(
    revised((draft) => ({
      ...draft,
      constraints: draft.constraints.filter((c) => c.id !== "link1"),
    })),
  );
  const old = await siteForLock(fittedHomeCatalog);
  expect(old.metadata.packPin("props")?.version).toMatch(/^1\.0\.0-/u);
  expect(old.stock.form("props:Refrigerator")).toBeUndefined();
  expect((await bundledSite()).stock.form("props:Refrigerator")).toBeUndefined();
}, 45_000);
