import { canonicalHash, canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { Cell, SitePlan, SiteRequest, SiteSketch } from "@scenurgy/settlement-pack";
import {
  checkDistricts,
  densePageBytes,
  frontierContactBytes,
  frontierDisplayKeyBytes,
  frontierPacketBytes,
  frontierSide,
  planSiteFrontier,
  plotId,
  regionalVersion,
  regionIssue,
  supportsFrontierArms,
  verifyFrontierStock,
  visitPad,
  type StreetPlot,
} from "@scenurgy/settlement-pack/frontier";
import {
  restoreSite,
  siteDraft,
  siteLayoutCapability,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import {
  densePageAuthorSite,
  mixedFrontageSite,
} from "../../../apps/client/composition/site-installation";
import {
  densePageAuthorCatalog,
  mixedFrontageCatalog,
} from "../../../apps/client/composition/site/dense-page.edition";
import { openFrontierReader, planSite } from "../../../apps/client/compute/site";
import { packetHash } from "../../../apps/client/compute/site/packet";
import {
  authoringTools,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { fingerprint } from "../../../apps/client/rendering/site/display-hash";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";

const separate = [
  {
    id: "homes",
    type: "built:Dwelling",
    min: [16, 31],
    end: [24, 41],
    count: [2, 2],
    floors: [1, 1],
  },
  { id: "market", type: "built:Shop", min: [16, 41], end: [24, 57], count: [2, 2], floors: [2, 2] },
] as const;
const box = { min: [16, 31], end: [24, 57] } as const;
const shared = separate.map((r) => ({ ...r, ...box }));
const sketch: SiteSketch = {
  size: 27,
  cellSize: 6,
  relief: 0,
  vegetation: 0.78,
  lakes: 0,
  rivers: 0,
  style: { period: 0.38, richness: 0.57, hue: 54 },
  items: [],
  links: [],
  samples: [],
  courses: [
    {
      id: "local-spine",
      layer: "road",
      vertices: [
        [4, 24],
        [23, 24],
      ],
    },
    {
      id: "parallel-rim",
      layer: "road",
      vertices: [
        [13, 24],
        [13, 26],
      ],
    },
    {
      id: "corridor",
      layer: "road",
      vertices: [
        [16, 24],
        [16, 26],
      ],
    },
  ],
  frontages: separate,
};
const expectedStock = [
  ["homes", "built:Dwelling", 1],
  ["homes", "built:Dwelling", 1],
  ["market", "built:Shop", 2],
  ["market", "built:Shop", 2],
];

/** @param kit - Same installation the actual worker would independently load.
 * @returns One detachable operation and the standard installed capability. */
function delivery(kit: SiteInstallation) {
  const telemetry = new Telemetry("test.mixed.frontage", false),
    span = telemetry.start("test.mixed.frontage.author"),
    trace = telemetry.inject(span);
  // No injected Worker kit: the received catalog must select the ordinary
  // shipped implementation inside the production worker's resolver.
  const wire = transport(telemetry),
    gateway = new InstalledLayoutRegistry([
      siteLayoutCapability(kit, (request, signal, observed) =>
        planSite(wire.pool, request, telemetry, trace, signal, observed, kit.metadata.lock),
      ),
    ]);
  return { telemetry, span, trace, wire, gateway };
}

/** @param request - Exact retained shape and use requirements. @param plan - Verified recipes.
 * @param kit - Separate world or worker authority. @returns Checked signed field, never an invented path. */
function fieldOf(request: SiteRequest, plan: SitePlan, kit: SiteInstallation) {
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error("Missing verified signed field");
  return field;
}

/** @param stream - An actual native construction input.
 * @returns Hash of the complete owned typed bytes, not just its bound. */
function contactHash(stream: Float32Array | Uint16Array | Uint32Array) {
  if (!(stream.buffer instanceof ArrayBuffer) || stream.buffer.byteLength !== stream.byteLength)
    throw Error("Native input does not own its buffer");
  return packetHash(stream.buffer);
}

/** @param run - Actual detached Site operation. @param request - Retained field intent.
 * @param plan - Retained stock and original street. @param kit - Exact receiver.
 * @param signal - Active test delivery.
 * @returns Independent measurements of every transferred owner page and its opaque, solid parts. */
async function measuredPages(
  run: ReturnType<typeof delivery>,
  request: SiteRequest,
  plan: SitePlan,
  kit: SiteInstallation,
  signal: AbortSignal,
) {
  const field = fieldOf(request, plan, kit);
  const plots = plan.districts ?? [];
  const cells = new Map<string, Cell>();
  const occupied = new Set<string>();
  const { wire, telemetry, trace } = run;
  for (const { item, front, port } of plots) {
    const cell: Cell = [
      Math.floor(item.at[0] / frontierSide),
      Math.floor(item.at[1] / frontierSide),
    ];
    cells.set(cell.join(":"), cell);
    expect(item.pin).toBeUndefined();
    expect(field.sample(...front)).toMatchObject({ road: true, bridge: false, water: false, port });
    expect(
      visitPad(item, (x, z) => {
        const key = [x, z].join(":");
        if (occupied.has(key)) return false;
        occupied.add(key);
        return true;
      }),
    ).toBe(true);
  }
  expect(new Set(plots.map(({ port }) => port)).size).toBe(1);
  const read = await openFrontierReader(
    wire.pool,
    request,
    field,
    telemetry,
    trace,
    kit.metadata.lock,
  );
  const signatures = new Map<string, string>();
  let total = 0;
  let largest = 0;
  for (const [key, cell] of [...cells].reverse()) {
    const { geometry } = await read(cell, signal);
    const owners = field.growth?.plots(cell);
    if (!geometry || !owners?.length) throw Error("Missing real indexed stock output");
    expect(owners.length).toBeLessThanOrEqual(2);
    expect(geometry.owners.map(({ id }) => id)).toEqual(owners.map(({ item }) => item.id));
    expect(verifyFrontierStock(field, cell, geometry)).toBe(true);
    expect(supportsFrontierArms(field, cell, geometry)).toBe(true);
    const contacts = frontierContactBytes(
      geometry,
      new Map(owners.map(({ item }) => [item.id, item.y])),
    );
    if (contacts === undefined || contacts === 0) throw Error("Missing independent solid contacts");
    const bytes = frontierPacketBytes(geometry) + contacts + frontierDisplayKeyBytes(geometry);
    expect(bytes).toBeLessThanOrEqual(densePageBytes);
    largest = Math.max(largest, bytes);
    total += geometry.owners.length;
    const surfaces = await readSiteSurfaces(
      geometry,
      { size: frontierSide, cellSize: plan.cellSize, placed: owners.map(({ item }) => item) },
      signal,
    );
    if (!surfaces) throw Error("Missing attributed native mesh input");
    expect(surfaces.contacts.map(({ owner }) => owner).sort()).toEqual(
      [null, ...owners.map(({ item }) => item.id)].sort(),
    );
    signatures.set(
      key,
      await canonicalHash({
        draw: await fingerprint(geometry),
        native: await Promise.all(
          surfaces.contacts.map(async ({ owner, positions, indices }) => [
            owner,
            await contactHash(positions),
            await contactHash(indices),
          ]),
        ),
      }),
    );
  }
  expect(total).toBe(4);
  expect(wire.detached()).toBe(true);
  return { signatures, largest };
}

it("composes independent stock groups in one signed street block without repartitioning the area", async () => {
  const suffix = "76bfeddb-3fbc-4ace-84c1-facf70bb2c85";
  const draft = allocatePlayerDraft(parseWorldSeed(477391), suffix);
  const [old, mixed, legacy, kit] = await Promise.all([
    resolvePlayerCatalog(densePageAuthorCatalog, draft),
    resolvePlayerCatalog(mixedFrontageCatalog, draft),
    densePageAuthorSite(),
    mixedFrontageSite(),
  ]);
  expect(
    authoringTools(site)?.find(({ label }) => label === "Mixed-use signed blocks")?.capability,
  ).toBe(mixed.capability);
  const older = delivery(legacy),
    live = delivery(kit);
  const stop = new AbortController().signal;
  const fields = (frontages: NonNullable<SiteSketch["frontages"]>) =>
    new Map([["sketch", canonicalJson({ ...sketch, frontages })]]);
  try {
    const separated = await old.capability.author(draft.seed, suffix, fields(separate));
    const baseline = new WorldJournal(old.genesis);
    const prior = await older.gateway.handle(baseline, separated.command, stop);
    expect(prior, canonicalJson(prior)).toMatchObject({ kind: "Committed" });
    const checked = await restoreSite(baseline, undefined, legacy);
    const measure = (plan: SitePlan) =>
      plan.districts?.map((row) => [row.zone, row.item.form, row.item.floors]);
    expect(measure(checked.plan)).toEqual(expectedStock);
    const earlier = await measuredPages(older, checked.request, checked.plan, legacy, stop);
    const previous = fieldOf(checked.request, checked.plan, legacy);
    const grant = {
      catalog: legacy.metadata.lock,
      generation: regionalVersion,
      min: [-64, -64] as const,
      end: [64, 64] as const,
      excluded: [],
    };
    expect(regionIssue({ field: previous, kit: legacy, grant }, shared)).toBe("InvalidZones");
    await expect(old.capability.author(draft.seed, suffix, fields(shared))).rejects.toMatchObject({
      path: "/frontages/1",
    });

    // Positive control that does not use a successful rerun of the planner as
    // evidence of feasibility. The before-red's exact old stock can be checked
    // and transferred without moving a single tile, lot, owner, or vertex.
    const rechecked = { ...checked.request, frontages: shared };
    expect(checkDistricts(rechecked, checked.plan, legacy)).toBe(false);
    expect(checkDistricts(rechecked, checked.plan, kit)).toBe(true);
    expect(checkDistricts(rechecked, checked.plan, { ...kit })).toBe(false);
    expect(await measuredPages(live, rechecked, checked.plan, kit, stop)).toEqual(earlier);

    const draftMap = await mixed.capability.author(draft.seed, suffix, fields(shared));
    const typed = await mixed.capability.review(
      draft,
      canonicalJson(siteDraft(mixed.genesis, { ...sketch, frontages: shared })),
    );
    expect(draftMap.hash).toBe(typed.hash);
    const recovered = await mixed.capability.editFields?.recover(draftMap);
    if (!recovered) throw Error("Cannot reopen the actual authoring fields");
    expect((await mixed.capability.author(draft.seed, suffix, recovered)).hash).toBe(draftMap.hash);
    const journal = new WorldJournal(mixed.genesis);
    const result = await live.gateway.handle(journal, typed.command, stop);
    expect(result, canonicalJson(result)).toMatchObject({
      kind: "Committed",
      outcome: { hash: typed.hash },
    });
    const saved = structuredClone(journal.captureRootCheckpoint());
    expect(saved.batches).toHaveLength(1);
    expect(saved.receipts).toHaveLength(1);
    const cold = WorldJournal.recover(mixed.genesis, saved);
    const { request, plan } = await restoreSite(cold, undefined, kit);
    expect(measure(plan)).toEqual(expectedStock);
    expect(request.frontages).toEqual(shared);
    expect(plan.tiles).toEqual(checked.plan.tiles);
    expect(plan.feeders).toBeUndefined();
    expect(plan.avenue).toBeUndefined();
    expect(checkDistricts(request, plan, legacy)).toBe(false);
    const actual = await measuredPages(live, request, plan, kit, stop);
    expect(actual).toEqual(earlier);
    expect(actual.signatures.size).toBe(3);

    const residential = { ...separate[0], ...box, count: [1, 1] as const };
    const alias = { ...residential, id: "duplicate" };
    const overlap = [residential, alias];
    const original = plan.districts?.[0];
    if (!original) throw Error("Missing actual stock for the collision control");
    const duplicate: StreetPlot = {
      ...original,
      zone: "duplicate",
      item: {
        ...original.item,
        id: plotId("duplicate", original.front, original.item.turn),
      },
    };
    expect(
      checkDistricts(
        { ...request, frontages: [residential] },
        { ...plan, districts: [original] },
        kit,
      ),
    ).toBe(true);
    expect(
      checkDistricts({ ...request, frontages: [alias] }, { ...plan, districts: [duplicate] }, kit),
    ).toBe(true);
    expect(
      checkDistricts(
        { ...request, frontages: overlap },
        { ...plan, districts: [original, duplicate] },
        kit,
      ),
    ).toBe(false);

    const partial = shared.map((r, i) => (i ? { ...r, end: [24, 56] as const } : r));
    await expect(
      mixed.capability.author(draft.seed, suffix, fields(partial)),
    ).rejects.toMatchObject({ path: "/frontages/1" });
    expect(
      regionIssue(
        { field: previous, kit, grant: { ...grant, catalog: kit.metadata.lock } },
        partial,
      ),
    ).toBe("InvalidZones");
    expect(checkDistricts({ ...request, frontages: partial }, plan, kit)).toBe(false);
    const saturated = shared.map((r) => ({ ...r, count: [2, 25] as const }));
    expect(
      regionIssue(
        { field: previous, kit, grant: { ...grant, catalog: kit.metadata.lock } },
        saturated,
      ),
    ).toBe("BudgetExceeded");
    expect(journal.captureRootCheckpoint()).toEqual(saved);

    // A real typed request still cannot spend one occupied pad twice or
    // waive a minimum. This block is too narrow for a single graded apron.
    const impossiblyNarrow = shared.map((r) => ({ ...r, end: [18, 57] as const }));
    const impossible = await mixed.capability.author(draft.seed, suffix, fields(impossiblyNarrow));
    const untouched = new WorldJournal(mixed.genesis);
    const empty = untouched.snapshot();
    const aggregate = await installedWorldGeneration();
    const refusal = await aggregate.handle(untouched, impossible.command, stop);
    expect(refusal.kind).toBe("Unresolved");
    expect(refusal).not.toMatchObject({ reason: "Unsupported" });
    // The F11 retry claim is intentionally not a durable receipt. No events,
    // revision, command cursor or visible state may be committed by this refusal.
    expect(untouched.head()).toBe(empty.head);
    expect(untouched.read()).toBe(empty.view);
    expect(untouched.batches(undefined, 2)).toEqual([]);
    expect(untouched.commandReceipts(undefined, 2)).toEqual([]);
  } finally {
    for (const { wire, span } of [older, live]) {
      wire.pool.dispose();
      span.end();
    }
  }
}, 30_000);
