import { expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import {
  buildSiteGeometry,
  solveSite,
  verifySite,
  type Cell,
  type SiteRequest,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  siteFacingOperation,
  siteLayoutCapability,
  siteOrientationPack,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { installation } from "../../../apps/client/composition/installed-packs";
import {
  bundledSite,
  siteForLock,
  stockSite,
} from "../../../apps/client/composition/site-installation";
import { siteAuthoring } from "../../../apps/client/player/capabilities/site.player";
import { createSitePromptField } from "../../../apps/client/player/site-editor/prompt";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { front, pavedFront, route } from "../settlement/site-footpath";

const session = "b4ded52e-ebb0-480a-b1fb-619366470f5a";
const signal = new AbortController().signal;
// An optional pack may be tested against the entire real Standard inventory
// without publishing the deployment. Once bundled, use its ordinary reader.
const extensions = Object.values(
  import.meta.glob<SiteProviderPack | readonly SiteProviderPack[]>(
    "../../../asset-packs/*/site-stock.ts",
    {
      import: "default",
    },
  ),
);
async function linkOptionalOrientation() {
  const packs = (await Promise.all(extensions.map((load) => load()))).flat();
  const programs = await installation.semantics("site:setting");
  return installSiteProviders(
    [
      ...packs.filter(({ namespace }) => namespace !== siteOrientationPack.namespace),
      siteOrientationPack,
    ],
    programs,
  );
}

/** An asymmetric native building must fit at the exact signed-off centre and
 * present its measured frontage on the requested side, while the engine
 * independently finds a goal's supplier, lot, height and connecting road. */
function scenario(facing: "east" | "north", blocked = false) {
  const size = 31;
  const rotate = ([x, z]: Cell): Cell => (facing === "east" ? [x, z] : [z, size - 1 - x]);
  const rotateCorner = ([x, z]: Cell): Cell => (facing === "east" ? [x, z] : [z, size - x]);
  const pin = rotate([8, 10]),
    mouth = rotate([10, 10]);
  const sketch: SiteSketch = {
    size,
    cellSize: 6.2,
    relief: 3.2,
    vegetation: 0.31,
    rivers: 0,
    lakes: 0,
    style: { period: 0.78, richness: 0.46, hue: 186 },
    items: [
      { id: "spire", form: "built:Apartments", pin, floors: 4, facing },
      { id: "new-quarter", form: "built:MultiFamily", floors: 3, zones: ["filling"] },
    ],
    zones: [
      {
        id: "filling",
        vertices: (
          [
            [17, 7],
            [28, 7],
            [28, 24],
            [17, 24],
          ] as const
        ).map(rotateCorner),
      },
    ],
    samples: blocked ? [{ at: mouth, layer: "exclude", value: 1 }] : [],
    links: [{ from: "spire", to: "new-quarter", kind: "connect", distance: 1 }],
  };
  return { pin, mouth, sketch, axis: facing === "east" ? 0 : 1, sign: facing === "east" ? 1 : -1 };
}

async function setup(seed: number, facing: "east" | "north", blocked = false) {
  const standard = await bundledSite(),
    bundled = standard.metadata.packPin("orientation") !== undefined,
    kit = bundled ? standard : await linkOptionalOrientation(),
    authoring = siteAuthoring(() => Promise.resolve(kit));
  const context = allocatePlayerDraft(parseWorldSeed(seed), session);
  const genesis = await authoring.genesis(context),
    journal = new WorldJournal(genesis),
    before = journal.snapshot();
  const sample = scenario(facing, blocked);
  const fields = new Map([["sketch", canonicalJson(sample.sketch)]]);
  const command = await authoring.author(context.seed, session, fields);
  const writer = await installedWorldGeneration({}, bundled ? [] : [siteLayoutCapability(kit)]);
  return { ...sample, kit, bundled, authoring, genesis, journal, before, command, writer };
}

it.each([
  [4158201, "east", 1],
  [609317, "north", 2],
] as const)(
  "preserves a native front and independently routes the unpinned neighbour, seed %i",
  async (seed, facing, turn) => {
    const {
      kit,
      bundled,
      authoring,
      command,
      writer,
      genesis,
      journal,
      pin,
      mouth,
      axis,
      sign,
      sketch,
    } = await setup(seed, facing);
    expect(
      command.ir?.constraints.some(
        (c) => c.expression.kind === "call" && c.expression.op === siteFacingOperation,
      ),
    ).toBe(true);
    const fields = await authoring.editFields?.recover(command);
    expect(fields).toBeDefined();
    expect(JSON.parse(fields?.get("sketch") ?? "{}")).toMatchObject({ items: sketch.items });
    const prompt = createSitePromptField(sketchVocabulary(kit));
    expect(prompt.guide).toContain("facing: north, east, south, west");
    expect(prompt.summary(prompt.encode(sketch))["Required fronts"]).toBe("spire: " + facing);
    const result = await writer.handle(journal, command.command, signal);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const saved = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(saved));
    const retained = bundled
      ? await siteForLock(cold.head().catalog)
      : await linkOptionalOrientation();
    expect(retained.metadata.lock).toBe(genesis.catalog);
    const { request, plan } = await restoreSite(cold, undefined, retained);
    const mounted = plan.placed.find((item) => item.id === "spire"),
      neighbour = plan.placed.find((item) => item.id === "new-quarter");
    if (!mounted || !neighbour) throw Error("Missing rehydrated buildings");
    expect(mounted).toMatchObject({
      at: pin,
      facing: turn,
      turn,
      form: "built:Apartments",
      floors: 4,
    });
    expect(front(mounted)).toEqual(mouth);
    expect(route(plan, mouth, front(neighbour)).length).toBeGreaterThan(4);
    expect(neighbour.facing).toBeUndefined();
    const position = cold.read().asset(parseDurableId("site:spire", ""))?.pose.position;
    if (!position) throw Error("Missing durable building pose");
    expect([position[0], position[2]]).toEqual(pin.map((value) => (value + 0.5) * plan.cellSize));
    for (const detail of ["near", "far"] as const) {
      const geometry = buildSiteGeometry(
        plan,
        detail,
        mounted.at[1],
        mounted.at[1] + 1,
        undefined,
        retained.stock,
      );
      // Read actual transformed approach triangles, not a stored turn or a metadata flag.
      const apron = pavedFront(geometry, mounted.id);
      // The builder streams coordinates centred on the survey, whereas the
      // durable pose uses distances from the survey's minimum corner.
      const worldMetres = (apron[axis] ?? NaN) + (plan.size * plan.cellSize) / 2;
      expect(sign * (worldMetres - (position[axis * 2] ?? NaN))).toBeGreaterThan(6);
    }
    expect(verifySite(request, plan, retained.stock)).toBe(true);
    expect(await writer.handle(cold, command.command, signal)).toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(cold.captureRootCheckpoint()).toEqual(saved);
  },
  20_000,
);

it("does not overwrite conflicting hard orientations or flip a blocked entrance", async () => {
  const { writer, journal, before, command } = await setup(215601, "east", true);
  const draft = JSON.parse(command.command) as GenerationDraft;
  const added = {
    ...draft,
    commandId: "test:facing-conflict",
    constraints: [
      ...draft.constraints,
      author.require("competing.front", siteFacingOperation, author.ref("spire"), "west"),
    ],
  };
  const ask = (d: GenerationDraft) => writer.handle(journal, canonicalJson(d), signal);
  const reject = await ask(added);
  expect(reject, canonicalJson(reject)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  const unable = await ask(draft);
  expect(unable.kind, canonicalJson(unable)).toBe("Unresolved");
  expect(journal.snapshot().head).toBe(before.head);
  expect(journal.snapshot().view).toBe(before.view);
  expect(journal.batches(undefined, 1)).toHaveLength(0);
  // Remove only the direction, not the obstacle or the route: a legal alternative exists.
  const free = {
    ...draft,
    commandId: "test:facing-released",
    constraints: draft.constraints.filter((entry) => entry.op !== siteFacingOperation),
  };
  expect(await ask(free)).toMatchObject({ kind: "Committed" });
}, 20_000);

it("cannot reinterpret a cardinal request under an older catalog or an unsupported direction", async () => {
  const old = siteAuthoring(stockSite),
    seed = parseWorldSeed(412789);
  const { sketch } = scenario("east");
  const dwelling = { id: "spire", form: "house" as const, facing: "south" as const };
  const plain: SiteSketch = {
    ...sketch,
    items: [{ id: "spire", form: "house" }],
    zones: [],
    links: [],
  };
  const fields = (s: SiteSketch) => new Map([["sketch", canonicalJson(s)]]);
  await expect(
    old.author(seed, session, fields({ ...plain, items: [dwelling] })),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/items/0" });
  const original = await old.author(seed, session, fields(plain));
  const { journal, writer, command } = await setup(54120, "north");
  const draft = JSON.parse(command.command) as GenerationDraft;
  const diagonal = {
    ...draft,
    constraints: draft.constraints.map((c) =>
      c.op !== siteFacingOperation
        ? c
        : author.require(c.id, c.op, author.ref("spire"), "northwest"),
    ),
  };
  expect(await writer.handle(journal, canonicalJson(diagonal), signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(journal.batches(undefined, 1)).toHaveLength(0);
  const legacy = JSON.parse(original.command) as GenerationDraft;
  const untrusted = {
    ...legacy,
    constraints: [
      ...legacy.constraints,
      author.require("new.front", siteFacingOperation, author.ref("spire"), "south"),
    ],
  };
  await expect(
    old.review(allocatePlayerDraft(seed, session), canonicalJson(untrusted)),
  ).rejects.toMatchObject({ code: "UnknownVocabulary" });
});

it("rejects a forged turn even when the footprints and roads cannot distinguish it", () => {
  const style = { period: 0.23, richness: 0.71, hue: 53 };
  const request: SiteRequest = {
    size: 9,
    cellSize: 4,
    seed: 831845,
    style,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [
      {
        id: "yard-light",
        form: "lamp",
        style,
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        pin: [4, 4],
        facing: 0,
      },
    ],
  };
  const solution = solveSite(request);
  if (solution.kind !== "Witness") throw Error(canonicalJson(solution));
  expect(solution.plan.placed[0]?.turn).toBe(0);
  const rotated = {
    ...solution.plan,
    placed: solution.plan.placed.map((p) => ({ ...p, turn: 2 as const })),
  };
  expect(verifySite(request, rotated)).toBe(false);
  // This counterfactual is physically valid; the difference is the hard request.
  const withoutFacing = <T extends { readonly facing?: number }>(pieces: readonly T[]) =>
    pieces.map(({ facing, ...p }) => {
      expect(facing).toBe(0);
      return p;
    });
  expect(
    verifySite(
      { ...request, items: withoutFacing(request.items) },
      { ...rotated, placed: withoutFacing(rotated.placed) },
    ),
  ).toBe(true);
  expect(
    solveSite({ ...request, items: request.items.map((p) => ({ ...p, facing: 4 as 0 })) }),
  ).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
});

it("uses the physical front, not the opposite access side of a paired service", async () => {
  const { kit, authoring, genesis, writer, journal } = await setup(781530, "east");
  const pair: SiteSketch = {
    size: 12,
    cellSize: 4,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    style: { period: 0.39, richness: 0.34, hue: 110 },
    items: [
      { id: "counter", form: "table", uses: ["work"], pin: [6, 5], facing: "east" },
      { id: "stool", form: "seat", facing: "west" },
    ],
    samples: [],
    links: [{ from: "counter", to: "stool", kind: "servedBy" }],
  };
  const command = await authoring.author(
    genesis.seed,
    session,
    new Map([["sketch", canonicalJson(pair)]]),
  );
  const result = await writer.handle(journal, command.command, signal);
  expect(result, canonicalJson(result)).toMatchObject({ kind: "Committed" });
  const { plan } = await restoreSite(journal, undefined, kit);
  expect(plan.placed.find((p) => p.id === "counter")).toMatchObject({
    facing: 1,
    turn: 3,
    at: [6, 5],
  });
  expect(plan.placed.find((p) => p.id === "stool")).toMatchObject({
    facing: 3,
    turn: 1,
    at: [7, 5],
  });
  const counter = journal.read().asset(parseDurableId("site:counter", ""))?.pose,
    stool = journal.read().asset(parseDurableId("site:stool", ""))?.pose;
  if (!counter || !stool) throw Error("Missing measured service contact");
  expect(stool.position[0] - counter.position[0]).toBeCloseTo(0.94, 6);
  expect(stool.position[2]).toBeCloseTo(counter.position[2], 6);
  expect(counter.rotation[1]).toBeGreaterThan(0);
  expect(stool.rotation[1]).toBeLessThan(0);
});
