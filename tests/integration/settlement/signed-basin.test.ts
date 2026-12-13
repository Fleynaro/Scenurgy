import { assert, expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { Cell, SiteSketch, SiteSample } from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  buildFrontierBlock,
  frontierSide,
  executeSiteOperation,
  SignedPlanTrace,
  planDistricts,
  regionalVersion,
  suppliesDryFrontage,
} from "@scenurgy/settlement-pack/frontier";
import {
  districtSitePack,
  beddedSitePack,
  regionalSitePack,
  cavernSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { survey } from "./forest-work";
import { walkGalleries } from "./gallery-walk";
import { signedBasin } from "./signed-basin";
import { fingerprint } from "./wet-rim";

const size = 31,
  cellSize = 4.125,
  seed = 9617543,
  slot = -22469;
const extensions = [regionalSitePack, cavernSitePack];
/** @param type - Optional single exterior service demand.
 * @returns One closed lake, one connected channel and a real underground
 * request. Constrain just the water apertures and short dry outlet, not
 * the shape of the banks, cave placement, rock pressure or dwelling plot. */
function brief(type?: string): SiteSketch {
  const samples: SiteSample[] = [];
  for (let z = 0; z < size; z++)
    for (let x = 0; x < size; x++)
      if ((x === 0 || x === size - 1 || z === 0 || z === size - 1) && z !== 17)
        samples.push({ at: [x, z], layer: "water", value: 0 });
  return {
    size,
    cellSize,
    relief: 12.625,
    vegetation: 0.71,
    style: { hue: 81, period: 0.13, richness: 0.44 },
    lakes: 1,
    rivers: 1,
    items: [{ id: "passage", form: "hollow:Subterranean" }],
    links: [],
    samples,
    courses: [
      {
        id: "towpath",
        layer: "road",
        vertices: [
          [0, 14],
          [3, 14],
        ],
      },
    ],
    ...(type && {
      frontages: [
        { id: "ledge", type, count: [1, 1], min: [slot * 8 - 16, 8], end: [slot * 8 + 24, 16] },
      ],
    }),
  };
}

it("reports a missing signed capability without spending retries on a different cave pose", async () => {
  const kit = await installSiteProviders([districtSitePack, beddedSitePack, ...extensions]);
  const root = {
    world: parseDurableId("survey:stand", ""),
    timeline: parseDurableId("survey:principal", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(root),
    trace = new SignedPlanTrace();
  const host = await siteGeneration(
    journal,
    (request, signal, observed) => executeSiteOperation(kit, request, signal, observed, trace),
    { installation: kit },
  );
  const request = brief("hollow:Subterranean");
  const before = journal.snapshot();
  const result = await host.handle(
    canonicalJson(siteDraft(root, request)),
    new AbortController().signal,
  );
  expect(result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  expect(trace.attributes()).toEqual({ "scenurgy.site.signed.missing_signed_provider": 1 });
  // Refused commands can retain an idempotency claim. No new World
  // revision, partial local venue or foreign exterior owner may appear.
  expect(journal.head()).toBe(before.head);
  expect(journal.read()).toBe(before.view);
  const zone = request.frontages?.[0];
  assert(zone);
  const local = kit.stock.rows.filter((r) => kit.metadata.isSubtype(r.type, zone.type));
  expect(local.length).toBeGreaterThan(0);
  for (const row of local) {
    expect(row.groundJoint).toBe("replace-graded-pad/v1");
    expect(suppliesDryFrontage(kit.metadata, zone.type, row)).toBe(false);
  }
  // An ordinary dry owner with this very same scope still commits.
  // Pin the prior rendered frontage, including its approaches and terrain.
  const control = await survey(seed, brief("site:House"), beddedSitePack, extensions);
  const field = planSiteFrontier(control.request, control.plan, kit.stock, kit);
  assert(field.kind === "Planned");
  const house = control.plan.districts?.[0]?.item;
  assert(house?.form === "house");
  const page: Cell = [
    Math.floor(house.at[0] / frontierSide),
    Math.floor(house.at[1] / frontierSide),
  ];
  for (const [tier, digest] of [
    ["near", "6262de1b152cf8f4ff15d07f6a7504886c78dea0f6fc83fe89a533b32ef9c359"],
    ["far", "7bd3ccd8acfb6479786f817ad55c8644bd3077669a2cea01c427a74ac25200f6"],
  ] as const) {
    const packet = buildFrontierBlock(field, page, tier).geometry;
    assert(packet);
    expect(fingerprint(packet)).toBe(digest);
  }
  // Invalid scope precedes role matching, even when stock cannot serve.
  const decisions = new SignedPlanTrace();
  const grant = {
    min: zone.min,
    end: zone.end,
    catalog: "wrong",
    generation: regionalVersion,
    excluded: [],
  };
  expect(planDistricts({ kit, field, decisions, grant }, [zone])).toEqual({
    kind: "Unresolved",
    reason: "Authority",
  });
  expect(decisions.attributes()).toEqual({ "scenurgy.site.signed.scope_denied": 1 });
  // An unresolved type is not proof of structural incompatibility. Nor
  // does an impossible storey request retract the House capability.
  const active = { ...grant, catalog: kit.metadata.lock };
  for (const other of [
    { ...zone, type: "unknown:MissingStock" },
    { ...zone, type: "site:House", floors: [12, 12] as const },
  ]) {
    const trace = new SignedPlanTrace();
    expect(planDistricts({ kit, field, decisions: trace, grant: active }, [other])).toEqual({
      kind: "Unresolved",
      reason: "NoFrontage",
    });
    expect(trace.attributes()).toEqual({ "scenurgy.site.signed.parcel_fit_declined": 1 });
  }
  const capped = new SignedPlanTrace();
  expect(
    planDistricts({ kit, field, decisions: capped, grant: active }, [{ ...zone, count: [1, 49] }]),
  ).toEqual({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(capped.attributes()).toEqual({ "scenurgy.site.signed.work_limit": 1 });
}, 25000);

it("walks a retained gallery and the same World's distant river on one unchanged cold head", async () => {
  const source = await survey(seed, brief(), beddedSitePack, extensions);
  const { cold, request, plan, near, kit } = source;
  const before = cold.captureRootCheckpoint();
  expect(kit.metadata.lock).toBe(
    "4ba90c8ceb142380daf11516df0bf2a1ab7d6d10c6572d2d57058bf6b909fc78",
  );
  expect(fingerprint(near.mesh)).toBe(
    "a91b7a67ccf7ddab2f7b6a2605657f510679e97d0365d0982cdc0627dbdacb24",
  );
  expect(source.contact).toBe("5800a86cee1df22357958e8ba18d096eeaa8b232abf8f1b29f9b2fe6efd11441");
  expect(plan.lakes[0]?.length).toBeGreaterThan(12);
  expect(plan.placed[0]?.form).toBe("hollow:Cavern");
  const caveTicks = await walkGalleries(plan, near.mesh);
  expect(caveTicks).toBeGreaterThan(225);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  assert(field.kind === "Planned");
  const counts = await signedBasin(source, field, [slot, 2]);
  if (process.env.SCENURGY_REPORT_SETTLEMENT === "1")
    console.info("Paired basin", { caveTicks, ...counts });
  expect(cold.captureRootCheckpoint()).toEqual(before);
}, 35000);
